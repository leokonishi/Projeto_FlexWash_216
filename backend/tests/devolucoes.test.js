// Confirmação da devolução (24 h), avaliação e transferência de veículo, com banco falso.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { barra } = require('./apoio');
const dev = require('../services/devolucoes');
const { transferirVeiculo } = require('../services/transferencias');
const { ErroNegocio } = require('../services/erros');

// Conexão falsa: responde pelo SQL e guarda o que foi executado
function conexao(respostas) {
  const executados = [];
  return {
    executados,
    execute: async (sql, params = []) => {
      executados.push({ sql, params });
      for (const [padrao, resposta] of respostas) if (padrao.test(sql)) return typeof resposta === 'function' ? resposta(params) : resposta;
      return [[]];
    },
  };
}

async function rejeita(promessa, { status = 400, mensagem } = {}) {
  await assert.rejects(promessa, (erro) => {
    assert.ok(erro instanceof ErroNegocio, `esperava ErroNegocio, veio: ${erro}`);
    assert.equal(erro.status, status);
    if (mensagem) assert.match(erro.message, mensagem);
    return true;
  });
}

describe('Situação da devolução', () => {
  test('carro ainda não devolvido', () => {
    assert.equal(dev.situacao({ devolvido: false, minutosRestantes: null, resposta: null, avaliado: false }), 'aguardando_devolucao');
  });
  test('dentro das 24 h sem resposta: pendente', () => {
    assert.equal(dev.situacao({ devolvido: true, minutosRestantes: 90, resposta: null, avaliado: false }), 'pendente');
  });
  test('passou das 24 h sem resposta: expirada', () => {
    assert.equal(dev.situacao({ devolvido: true, minutosRestantes: -1, resposta: null, avaliado: false }), 'expirada');
  });
  test('confirmou dentro do prazo e não avaliou: pode avaliar', () => {
    assert.equal(dev.situacao({ devolvido: true, minutosRestantes: 30, resposta: 'confirmada', avaliado: false }), 'avaliar');
  });
  test('confirmou mas o prazo acabou: não avalia mais', () => {
    assert.equal(dev.situacao({ devolvido: true, minutosRestantes: -5, resposta: 'confirmada', avaliado: false }), 'concluida');
  });
  test('recusou', () => {
    assert.equal(dev.situacao({ devolvido: true, minutosRestantes: 30, resposta: 'recusada', avaliado: false }), 'recusada');
  });
});

describe('Validações da avaliação', () => {
  test('estrelas de 1 a 5', () => {
    assert.equal(dev.validarEstrelas('5'), 5);
    assert.equal(dev.validarEstrelas(1), 1);
    barra(() => dev.validarEstrelas(0));
    barra(() => dev.validarEstrelas(6));
    barra(() => dev.validarEstrelas(3.5));
    barra(() => dev.validarEstrelas(undefined));
  });
  test('comentário opcional, limpo e com limite', () => {
    assert.equal(dev.validarComentario(undefined), null);
    assert.equal(dev.validarComentario('   '), null);
    assert.equal(dev.validarComentario('  muito   bom '), 'muito bom');
    barra(() => dev.validarComentario('x'.repeat(501)), { mensagem: /500/ });
    barra(() => dev.validarComentario(123));
  });
});

const servico = (extra) => [[{ id: 7, cliente_id: 2, status: 'Finalizado', placa: 'ABC1D23', devolvido: 1, minutos_restantes: 120, resposta: null, estrelas: null, ...extra }]];

describe('Responder a devolução', () => {
  test('confirma dentro do prazo', async () => {
    const conn = conexao([[/FROM execucoes e/, servico()]]);
    await dev.responder(conn, { execucaoId: 7, clienteId: 2, resposta: 'confirmada' });
    const insert = conn.executados.find((x) => /INSERT INTO devolucoes/.test(x.sql));
    assert.deepEqual(insert.params, [7, 2, 'confirmada', null]);
  });
  test('recusa grava o motivo (vira alerta do administrador)', async () => {
    const conn = conexao([[/FROM execucoes e/, servico()]]);
    await dev.responder(conn, { execucaoId: 7, clienteId: 2, resposta: 'recusada', motivo: 'Riscado' });
    const insert = conn.executados.find((x) => /INSERT INTO devolucoes/.test(x.sql));
    assert.deepEqual(insert.params, [7, 2, 'recusada', 'Riscado']);
  });
  test('depois de 24 h não aceita', async () => {
    const conn = conexao([[/FROM execucoes e/, servico({ minutos_restantes: -10 })]]);
    await rejeita(dev.responder(conn, { execucaoId: 7, clienteId: 2, resposta: 'confirmada' }), { status: 409, mensagem: /24 horas/ });
  });
  test('carro ainda não devolvido não aceita', async () => {
    const conn = conexao([[/FROM execucoes e/, servico({ devolvido: 0, minutos_restantes: null })]]);
    await rejeita(dev.responder(conn, { execucaoId: 7, clienteId: 2, resposta: 'confirmada' }), { status: 409 });
  });
  test('só responde uma vez', async () => {
    const conn = conexao([[/FROM execucoes e/, servico({ resposta: 'confirmada' })]]);
    await rejeita(dev.responder(conn, { execucaoId: 7, clienteId: 2, resposta: 'recusada' }), { status: 409 });
  });
  test('serviço de outro cliente: não encontrado', async () => {
    const conn = conexao([[/FROM execucoes e/, [[]]]]);
    await rejeita(dev.responder(conn, { execucaoId: 7, clienteId: 99, resposta: 'confirmada' }), { status: 404 });
  });
});

describe('Avaliar', () => {
  test('quem confirmou avalia dentro do prazo', async () => {
    const conn = conexao([[/FROM execucoes e/, servico({ resposta: 'confirmada' })]]);
    await dev.avaliar(conn, { execucaoId: 7, clienteId: 2, estrelas: 4, comentario: 'Bom' });
    const update = conn.executados.find((x) => /UPDATE devolucoes SET estrelas/.test(x.sql));
    assert.deepEqual(update.params, [4, 'Bom', 7]);
  });
  test('sem confirmar não avalia', async () => {
    const conn = conexao([[/FROM execucoes e/, servico()]]);
    await rejeita(dev.avaliar(conn, { execucaoId: 7, clienteId: 2, estrelas: 5, comentario: null }), { status: 409, mensagem: /Confirme/ });
  });
  test('quem recusou não avalia', async () => {
    const conn = conexao([[/FROM execucoes e/, servico({ resposta: 'recusada' })]]);
    await rejeita(dev.avaliar(conn, { execucaoId: 7, clienteId: 2, estrelas: 5, comentario: null }), { status: 409 });
  });
  test('não avalia duas vezes', async () => {
    const conn = conexao([[/FROM execucoes e/, servico({ resposta: 'confirmada', estrelas: 5 })]]);
    await rejeita(dev.avaliar(conn, { execucaoId: 7, clienteId: 2, estrelas: 5, comentario: null }), { status: 409, mensagem: /já avaliou/ });
  });
});

describe('Transferir veículo', () => {
  const base = (extra = {}) => [
    [/FROM veiculos WHERE id = \? FOR UPDATE/, [[{ id: 5, cliente_id: 1, marca: 'Honda', modelo: 'Civic', placa: 'ABC1D23', ...extra.veiculo }]]],
    [/FROM clientes WHERE id = \?/, (params) => [[params[0] === 1 ? { id: 1, nome: 'Ana', ativo: 1 } : params[0] === 3 ? { id: 3, nome: 'Bruno', ativo: extra.destinoAtivo ?? 1 } : undefined].filter(Boolean)]],
    [/COUNT\(\*\) AS total FROM execucoes/, [[{ total: extra.abertos ?? 0 }]]],
  ];

  test('troca o dono e registra a transferência, sem mexer nas lavagens', async () => {
    const conn = conexao(base());
    const r = await transferirVeiculo(conn, { veiculoId: 5, clienteDestinoId: 3, observacao: ' vendeu ', funcionarioId: 9 });
    assert.equal(r.destino.nome, 'Bruno');
    assert.equal(r.origem.nome, 'Ana');
    const insert = conn.executados.find((x) => /INSERT INTO veiculos_transferencias/.test(x.sql));
    assert.deepEqual(insert.params, [5, 1, 3, 9, 'vendeu']);
    const update = conn.executados.find((x) => /UPDATE veiculos SET cliente_id/.test(x.sql));
    assert.deepEqual(update.params, [3, 5]);
    assert.ok(!conn.executados.some((x) => /UPDATE execucoes/.test(x.sql)), 'não pode alterar o histórico');
  });
  test('bloqueia com serviço aberto', async () => {
    await rejeita(transferirVeiculo(conexao(base({ abertos: 1 })), { veiculoId: 5, clienteDestinoId: 3 }), { status: 409, mensagem: /agendado ou no pátio/ });
  });
  test('bloqueia para o mesmo dono', async () => {
    await rejeita(transferirVeiculo(conexao(base()), { veiculoId: 5, clienteDestinoId: 1 }), { status: 409 });
  });
  test('bloqueia cliente inativo', async () => {
    await rejeita(transferirVeiculo(conexao(base({ destinoAtivo: 0 })), { veiculoId: 5, clienteDestinoId: 3 }), { status: 409, mensagem: /inativo/ });
  });
  test('exige o novo dono', async () => {
    await rejeita(transferirVeiculo(conexao(base()), { veiculoId: 5 }), { status: 400 });
  });
  test('cliente inexistente', async () => {
    await rejeita(transferirVeiculo(conexao(base()), { veiculoId: 5, clienteDestinoId: 42 }), { status: 404 });
  });
});
