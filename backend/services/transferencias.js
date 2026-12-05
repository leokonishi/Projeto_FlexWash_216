// Transferência de veículo para outro cliente (venda entre clientes do FlexWash).
// O dono passa a ser o novo cliente; as lavagens antigas continuam ligadas ao veículo
// (e ao dono da época, em execucoes.cliente_id). Cada troca fica em veiculos_transferencias.
const { ErroNegocio } = require('./erros');

const STATUS_ABERTOS = ['Agendado', 'Aguardando', 'Em Andamento'];
const LIMITE_OBSERVACAO = 255;

function validarId(valor, nome) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ErroNegocio(`${nome} inválido.`);
  return id;
}

function validarObservacao(valor) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') throw new ErroNegocio('Observação inválida.');
  const texto = valor.trim().replace(/\s+/g, ' ');
  if (texto.length > LIMITE_OBSERVACAO) throw new ErroNegocio(`A observação pode ter no máximo ${LIMITE_OBSERVACAO} caracteres.`);
  return texto || null;
}

// conn: conexão já dentro de uma transação
async function transferirVeiculo(conn, { veiculoId, clienteDestinoId, observacao, funcionarioId }) {
  const idVeiculo = validarId(veiculoId, 'Veículo');
  if (clienteDestinoId === undefined || clienteDestinoId === null || clienteDestinoId === '') {
    throw new ErroNegocio('Escolha o novo dono do veículo.');
  }
  const idDestino = validarId(clienteDestinoId, 'Cliente');
  const obs = validarObservacao(observacao);

  const [[veiculo]] = await conn.execute(
    'SELECT id, cliente_id, marca, modelo, placa FROM veiculos WHERE id = ? FOR UPDATE',
    [idVeiculo]
  );
  if (!veiculo) throw new ErroNegocio('Veículo não encontrado.', 404);
  if (String(veiculo.placa).startsWith('#')) {
    throw new ErroNegocio('Os dados deste veículo foram apagados (LGPD). Cadastre o carro de novo no novo dono.', 409);
  }
  if (Number(veiculo.cliente_id) === idDestino) {
    throw new ErroNegocio('O veículo já é deste cliente.', 409);
  }

  const [[destino]] = await conn.execute('SELECT id, nome, ativo FROM clientes WHERE id = ?', [idDestino]);
  if (!destino) throw new ErroNegocio('Cliente não encontrado.', 404);
  if (!Number(destino.ativo)) throw new ErroNegocio(`${destino.nome} está inativo. Reative o cadastro antes de transferir.`, 409);

  const [[origem]] = await conn.execute('SELECT id, nome FROM clientes WHERE id = ?', [veiculo.cliente_id]);

  // Serviço aberto está no nome do dono atual (agendamento, pátio, cupom): conclua antes
  const [[abertos]] = await conn.execute(
    `SELECT COUNT(*) AS total FROM execucoes WHERE veiculo_id = ? AND status IN (${STATUS_ABERTOS.map(() => '?').join(', ')})`,
    [idVeiculo, ...STATUS_ABERTOS]
  );
  if (Number(abertos.total) > 0) {
    throw new ErroNegocio(`O ${veiculo.modelo} (${veiculo.placa}) tem serviço agendado ou no pátio. Finalize ou cancele antes de transferir.`, 409);
  }

  await conn.execute(
    `INSERT INTO veiculos_transferencias (veiculo_id, cliente_origem_id, cliente_destino_id, funcionario_id, observacao)
     VALUES (?, ?, ?, ?, ?)`,
    [idVeiculo, veiculo.cliente_id, idDestino, funcionarioId || null, obs]
  );
  await conn.execute('UPDATE veiculos SET cliente_id = ? WHERE id = ?', [idDestino, idVeiculo]);

  return {
    veiculo: { id: veiculo.id, marca: veiculo.marca, modelo: veiculo.modelo, placa: veiculo.placa },
    origem: { id: veiculo.cliente_id, nome: origem?.nome || 'Cliente' },
    destino: { id: destino.id, nome: destino.nome },
  };
}

module.exports = { transferirVeiculo, validarId, validarObservacao };
