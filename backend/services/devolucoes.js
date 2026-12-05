// Confirmação da devolução do carro e avaliação do cliente (sprint 9).
//
// Quando o carro volta para o cliente começa um prazo de 24 h:
//  - balcão: a devolução conta a partir do "Finalizado" (execucoes.finalizado_em);
//  - leva e traz: a partir do "entregue" do motorista (agendamentos.logistica_atualizado_em).
// Dentro do prazo o cliente confirma ou recusa. Recusa vira alerta no painel do
// administrador (com a placa). Quem confirmou pode, no mesmo prazo, avaliar com 1 a 5
// estrelas e um comentário, que a equipe vê na aba "Avaliações".
// Todas as contas de prazo são feitas no banco (NOW()), para não depender do fuso do servidor.
const { ErroNegocio } = require('./erros');

const PRAZO_HORAS = 24;
const LIMITE_MOTIVO = 300;
const LIMITE_COMENTARIO = 500;

// Momento em que o carro foi devolvido (NULL = ainda não voltou para o cliente).
// Precisa dos aliases e (execucoes) e a (LEFT JOIN agendamentos).
const SQL_DEVOLVIDO_EM = `(CASE
    WHEN e.status <> 'Finalizado' THEN NULL
    WHEN a.tipo_logistica = 'leva_tras' THEN IF(a.logistica_status = 'entregue', a.logistica_atualizado_em, NULL)
    ELSE e.finalizado_em
  END)`;

// Minutos que faltam para acabar o prazo (negativo = venceu; NULL = não devolvido)
const SQL_MINUTOS_RESTANTES = `TIMESTAMPDIFF(MINUTE, NOW(), ${SQL_DEVOLVIDO_EM} + INTERVAL ${PRAZO_HORAS} HOUR)`;

function textoOpcional(valor, limite, campo) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') throw new ErroNegocio(`${campo} inválido.`);
  const texto = valor.trim().replace(/\s+/g, ' ');
  if (texto.length > limite) throw new ErroNegocio(`${campo} pode ter no máximo ${limite} caracteres.`);
  return texto || null;
}

function validarEstrelas(valor) {
  const estrelas = Number(valor);
  if (!Number.isInteger(estrelas) || estrelas < 1 || estrelas > 5) {
    throw new ErroNegocio('Escolha de 1 a 5 estrelas.');
  }
  return estrelas;
}

const validarMotivo = (valor) => textoOpcional(valor, LIMITE_MOTIVO, 'O motivo');
const validarComentario = (valor) => textoOpcional(valor, LIMITE_COMENTARIO, 'O comentário');

function validarIdExecucao(valor) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ErroNegocio('Serviço inválido.');
  return id;
}

// Situação de um serviço do cliente para a confirmação:
//  'aguardando_devolucao' | 'pendente' | 'avaliar' | 'concluida' | 'recusada' | 'expirada'
function situacao({ devolvido, minutosRestantes, resposta, avaliado }) {
  if (resposta === 'recusada') return 'recusada';
  if (resposta === 'confirmada') {
    if (avaliado) return 'concluida';
    return minutosRestantes > 0 ? 'avaliar' : 'concluida';
  }
  if (!devolvido) return 'aguardando_devolucao';
  return minutosRestantes > 0 ? 'pendente' : 'expirada';
}

// Busca o serviço do cliente com tudo o que as regras precisam, travando a linha.
async function buscarParaResponder(conn, execucaoId, clienteId) {
  const [[linha]] = await conn.execute(
    `SELECT e.id, e.cliente_id, e.status, v.placa, v.marca, v.modelo,
            (${SQL_DEVOLVIDO_EM}) IS NOT NULL AS devolvido,
            ${SQL_MINUTOS_RESTANTES} AS minutos_restantes,
            d.resposta, d.estrelas
       FROM execucoes e
       JOIN veiculos v ON v.id = e.veiculo_id
       LEFT JOIN agendamentos a ON a.id = e.agendamento_id
       LEFT JOIN devolucoes d ON d.execucao_id = e.id
      WHERE e.id = ? AND e.cliente_id = ?
      FOR UPDATE`,
    [execucaoId, clienteId]
  );
  if (!linha) throw new ErroNegocio('Serviço não encontrado na sua conta.', 404);
  return {
    ...linha,
    situacao: situacao({
      devolvido: Boolean(Number(linha.devolvido)),
      minutosRestantes: linha.minutos_restantes === null ? null : Number(linha.minutos_restantes),
      resposta: linha.resposta,
      avaliado: linha.estrelas !== null && linha.estrelas !== undefined,
    }),
  };
}

// Confirma ou recusa. Só dentro das 24 h e uma vez por serviço.
async function responder(conn, { execucaoId, clienteId, resposta, motivo }) {
  const servico = await buscarParaResponder(conn, execucaoId, clienteId);
  if (servico.situacao === 'aguardando_devolucao') {
    throw new ErroNegocio('Este carro ainda não foi devolvido.', 409);
  }
  if (servico.situacao === 'expirada') {
    throw new ErroNegocio(`O prazo de ${PRAZO_HORAS} horas para confirmar a devolução já acabou. Fale com a loja.`, 409);
  }
  if (servico.situacao !== 'pendente') {
    throw new ErroNegocio('Você já respondeu sobre a devolução deste carro.', 409);
  }
  await conn.execute(
    'INSERT INTO devolucoes (execucao_id, cliente_id, resposta, motivo) VALUES (?, ?, ?, ?)',
    [execucaoId, clienteId, resposta, resposta === 'recusada' ? motivo : null]
  );
  return servico;
}

// Avaliação: só de quem confirmou, dentro das 24 h, uma vez.
async function avaliar(conn, { execucaoId, clienteId, estrelas, comentario }) {
  const servico = await buscarParaResponder(conn, execucaoId, clienteId);
  if (servico.situacao === 'pendente') {
    throw new ErroNegocio('Confirme a devolução do carro antes de avaliar.', 409);
  }
  if (servico.situacao !== 'avaliar') {
    if (servico.resposta === 'confirmada' && servico.estrelas !== null && servico.estrelas !== undefined) {
      throw new ErroNegocio('Você já avaliou este serviço. Obrigado!', 409);
    }
    throw new ErroNegocio(`A avaliação fica aberta por ${PRAZO_HORAS} horas depois da devolução, para quem confirmou o recebimento.`, 409);
  }
  await conn.execute(
    'UPDATE devolucoes SET estrelas = ?, comentario = ?, avaliado_em = NOW() WHERE execucao_id = ?',
    [estrelas, comentario, execucaoId]
  );
  return servico;
}

module.exports = {
  PRAZO_HORAS,
  SQL_DEVOLVIDO_EM,
  SQL_MINUTOS_RESTANTES,
  situacao,
  validarEstrelas,
  validarMotivo,
  validarComentario,
  validarIdExecucao,
  responder,
  avaliar,
};
