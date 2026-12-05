// Confirmação da devolução e avaliações (regras em services/devolucoes.js).
//  Cliente  (/api/me/...):        o id vem do token; só mexe nos próprios serviços.
//  Equipe   (/api/devolucoes/...): avaliações para funcionário e administrador;
//                                  alertas de devolução recusada só para o administrador
//                                  (controle de acesso no server.js).
const express = require('express');
const router = express.Router();
const db = require('../bd');
const { ErroNegocio } = require('../services/erros');
const { validarPeriodo } = require('../services/comissoes');
const dev = require('../services/devolucoes');

function responderErro(res, erro, mensagemPadrao) {
  if (erro instanceof ErroNegocio) return res.status(erro.status).json({ erro: erro.message });
  if (erro?.code === 'ER_DUP_ENTRY') return res.status(409).json({ erro: 'Você já respondeu sobre a devolução deste carro.' });
  console.error(mensagemPadrao, erro);
  return res.status(500).json({ erro: mensagemPadrao });
}

async function emTransacao(fn) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const resultado = await fn(conn);
    await conn.commit();
    return resultado;
  } catch (erro) {
    await conn.rollback().catch(() => {});
    throw erro;
  } finally {
    conn.release();
  }
}

const primeiroNome = (nome) => String(nome || '').trim().split(' ')[0];

// ---------------------------------------------------------------------
// CLIENTE
// ---------------------------------------------------------------------

// Carros devolvidos nas últimas 24 h: o que falta confirmar, avaliar ou o que já foi respondido
router.get('/me/devolucoes', async (req, res) => {
  try {
    const [linhas] = await db.execute(
      `SELECT e.id, v.marca, v.modelo, v.placa, p.nome AS pacote_nome, a.tipo_logistica,
              ${dev.SQL_MINUTOS_RESTANTES} AS minutos_restantes,
              d.resposta, d.estrelas, d.comentario
         FROM execucoes e
         JOIN veiculos v ON v.id = e.veiculo_id
         LEFT JOIN pacotes p ON p.id = e.pacote_id
         LEFT JOIN agendamentos a ON a.id = e.agendamento_id
         LEFT JOIN devolucoes d ON d.execucao_id = e.id
        WHERE e.cliente_id = ? AND e.status = 'Finalizado'
          AND ${dev.SQL_DEVOLVIDO_EM} > NOW() - INTERVAL ${dev.PRAZO_HORAS} HOUR
        ORDER BY e.id DESC`,
      [req.usuarioLogado.id]
    );
    res.status(200).json(linhas.map((l) => {
      const minutos = l.minutos_restantes === null ? null : Number(l.minutos_restantes);
      return {
        ...l,
        minutos_restantes: minutos,
        situacao: dev.situacao({ devolvido: true, minutosRestantes: minutos, resposta: l.resposta, avaliado: l.estrelas !== null }),
      };
    }));
  } catch (erro) {
    responderErro(res, erro, 'Erro ao buscar as devoluções.');
  }
});

router.post('/me/devolucoes/:id/confirmar', async (req, res) => {
  try {
    const execucaoId = dev.validarIdExecucao(req.params.id);
    await emTransacao((conn) => dev.responder(conn, { execucaoId, clienteId: req.usuarioLogado.id, resposta: 'confirmada' }));
    res.status(200).json({ mensagem: 'Devolução confirmada. Obrigado!', podeAvaliar: true });
  } catch (erro) {
    responderErro(res, erro, 'Erro ao confirmar a devolução.');
  }
});

router.post('/me/devolucoes/:id/recusar', async (req, res) => {
  try {
    const execucaoId = dev.validarIdExecucao(req.params.id);
    const motivo = dev.validarMotivo(req.body?.motivo);
    const servico = await emTransacao((conn) => dev.responder(conn, { execucaoId, clienteId: req.usuarioLogado.id, resposta: 'recusada', motivo }));
    console.log(`[devolucao] Cliente ${req.usuarioLogado.id} recusou a devolução do serviço #${execucaoId} (placa ${servico.placa}).`);
    res.status(200).json({ mensagem: 'Recebemos o seu aviso. A gerência já foi alertada e vai entrar em contato.' });
  } catch (erro) {
    responderErro(res, erro, 'Erro ao registrar a recusa.');
  }
});

router.post('/me/devolucoes/:id/avaliar', async (req, res) => {
  try {
    const execucaoId = dev.validarIdExecucao(req.params.id);
    const estrelas = dev.validarEstrelas(req.body?.estrelas);
    const comentario = dev.validarComentario(req.body?.comentario);
    await emTransacao((conn) => dev.avaliar(conn, { execucaoId, clienteId: req.usuarioLogado.id, estrelas, comentario }));
    res.status(200).json({ mensagem: 'Obrigado pela avaliação!' });
  } catch (erro) {
    responderErro(res, erro, 'Erro ao salvar a avaliação.');
  }
});

// ---------------------------------------------------------------------
// EQUIPE: avaliações (funcionário e administrador)
// ---------------------------------------------------------------------
// ?inicio=AAAA-MM-DD&fim=AAAA-MM-DD (dia da avaliação, padrão: mês atual) e ?estrelas=1..5
router.get('/devolucoes/avaliacoes', async (req, res) => {
  try {
    const { inicio, fim } = validarPeriodo(req.query.inicio, req.query.fim);
    const condicoes = ['d.estrelas IS NOT NULL', 'DATE(d.avaliado_em - INTERVAL 3 HOUR) BETWEEN ? AND ?'];
    const valores = [inicio, fim];
    if (req.query.estrelas) {
      condicoes.push('d.estrelas = ?');
      valores.push(dev.validarEstrelas(req.query.estrelas));
    }
    const [linhas] = await db.execute(
      `SELECT d.execucao_id, d.estrelas, d.comentario,
              DATE_FORMAT(d.avaliado_em - INTERVAL 3 HOUR, '%Y-%m-%d %H:%i') AS avaliado_em,
              c.nome AS cliente_nome, v.marca, v.modelo, v.placa, p.nome AS pacote_nome,
              (SELECT GROUP_CONCAT(f.nome SEPARATOR ', ') FROM execucao_funcionarios ef
                 JOIN funcionarios f ON f.id = ef.funcionario_id WHERE ef.execucao_id = e.id) AS responsaveis
         FROM devolucoes d
         JOIN execucoes e ON e.id = d.execucao_id
         JOIN clientes c ON c.id = d.cliente_id
         JOIN veiculos v ON v.id = e.veiculo_id
         LEFT JOIN pacotes p ON p.id = e.pacote_id
        WHERE ${condicoes.join(' AND ')}
        ORDER BY d.avaliado_em DESC
        LIMIT 500`,
      valores
    );
    const avaliacoes = linhas.map((l) => ({ ...l, estrelas: Number(l.estrelas), cliente_nome: primeiroNome(l.cliente_nome) }));
    const distribuicao = [1, 2, 3, 4, 5].map((n) => avaliacoes.filter((a) => a.estrelas === n).length);
    const media = avaliacoes.length ? avaliacoes.reduce((s, a) => s + a.estrelas, 0) / avaliacoes.length : null;
    res.status(200).json({ inicio, fim, total: avaliacoes.length, media, distribuicao, avaliacoes });
  } catch (erro) {
    responderErro(res, erro, 'Erro ao buscar as avaliações.');
  }
});

// ---------------------------------------------------------------------
// ADMINISTRADOR: alertas de devolução recusada
// ---------------------------------------------------------------------
// ?todos=1 inclui os já resolvidos dos últimos 30 dias
router.get('/devolucoes/alertas', async (req, res) => {
  const todos = req.query.todos === '1';
  try {
    const [linhas] = await db.execute(
      `SELECT d.execucao_id, d.motivo,
              DATE_FORMAT(d.respondido_em - INTERVAL 3 HOUR, '%Y-%m-%d %H:%i') AS recusado_em,
              DATE_FORMAT(d.alerta_resolvido_em - INTERVAL 3 HOUR, '%Y-%m-%d %H:%i') AS resolvido_em,
              d.alerta_observacao, (SELECT f.nome FROM funcionarios f WHERE f.id = d.alerta_resolvido_por) AS resolvido_por,
              c.id AS cliente_id, c.nome AS cliente_nome, c.telefone AS cliente_telefone,
              v.marca, v.modelo, v.placa, a.tipo_logistica
         FROM devolucoes d
         JOIN execucoes e ON e.id = d.execucao_id
         JOIN clientes c ON c.id = d.cliente_id
         JOIN veiculos v ON v.id = e.veiculo_id
         LEFT JOIN agendamentos a ON a.id = e.agendamento_id
        WHERE d.resposta = 'recusada'
          AND (d.alerta_resolvido_em IS NULL ${todos ? 'OR d.alerta_resolvido_em > NOW() - INTERVAL 30 DAY' : ''})
        ORDER BY d.alerta_resolvido_em IS NULL DESC, d.respondido_em DESC
        LIMIT 200`
    );
    res.status(200).json(linhas);
  } catch (erro) {
    responderErro(res, erro, 'Erro ao buscar os alertas de devolução.');
  }
});

router.post('/devolucoes/alertas/:id/resolver', async (req, res) => {
  try {
    const execucaoId = dev.validarIdExecucao(req.params.id);
    const observacao = dev.validarMotivo(req.body?.observacao);
    const [resultado] = await db.execute(
      `UPDATE devolucoes SET alerta_resolvido_em = NOW(), alerta_resolvido_por = ?, alerta_observacao = ?
        WHERE execucao_id = ? AND resposta = 'recusada' AND alerta_resolvido_em IS NULL`,
      [req.usuarioLogado.id, observacao, execucaoId]
    );
    if (resultado.affectedRows === 0) return res.status(404).json({ erro: 'Alerta não encontrado ou já resolvido. Atualize a tela.' });
    res.status(200).json({ mensagem: 'Alerta marcado como resolvido.' });
  } catch (erro) {
    responderErro(res, erro, 'Erro ao resolver o alerta.');
  }
});

module.exports = router;
