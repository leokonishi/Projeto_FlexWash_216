// Senha provisória da equipe: geração, quem precisa trocar e o bloqueio das rotas até a troca.
const { test, describe, before, after } = require('node:test');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-de-teste-com-mais-de-32-caracteres!!';
const assert = require('node:assert/strict');
const path = require('path');
const express = require('express');
const jwt = require('jsonwebtoken');

// Banco falso: a "linha" do funcionário 5 muda conforme o teste
let linhaFuncionario = { perfil: 'funcionario', senha_provisoria: 1 };
const bancoFalso = {
  execute: async (sql) => (/FROM funcionarios/.test(sql) ? [[linhaFuncionario]] : [[]]),
  query: async () => [[]],
};
require.cache[path.resolve(__dirname, '../bd.js')] = { id: 'bd', filename: 'bd', loaded: true, exports: bancoFalso };

const validar = require('../services/validacao');
const senhaProvisoria = require('../services/senhaProvisoria');
const verificarToken = require('../middleware/auth');
const { esquecerUsuario } = verificarToken;

describe('Senha provisória: geração e regra', () => {
  test('a senha gerada atende a regra de senha e muda a cada vez', () => {
    const vistas = new Set();
    for (let i = 0; i < 50; i++) {
      const s = senhaProvisoria.gerar();
      assert.doesNotThrow(() => validar.senha(s));
      vistas.add(s);
    }
    assert.ok(vistas.size > 45);
  });

  test('funcionário com senha provisória ou senha fraca (ex.: "123") precisa trocar', () => {
    assert.equal(senhaProvisoria.precisaTrocar({ perfil: 'funcionario', senha_provisoria: 1 }, 'senhaForte1'), true);
    assert.equal(senhaProvisoria.precisaTrocar({ perfil: 'funcionario', senha_provisoria: 0 }, '123'), true);
    assert.equal(senhaProvisoria.precisaTrocar({ perfil: 'funcionario', senha_provisoria: 0 }, 'senhaForte1'), false);
  });

  test('o administrador nunca fica travado', () => {
    assert.equal(senhaProvisoria.precisaTrocar({ perfil: 'administrador', senha_provisoria: 1 }, '123'), false);
  });
});

describe('Senha provisória: rotas bloqueadas até a troca', () => {
  let servidor;
  let base;
  before(async () => {
    const app = express();
    app.use('/api', verificarToken);
    app.put('/api/funcionario/senha', (req, res) => res.json({ ok: true }));
    app.get('/api/execucoes', (req, res) => res.json({ ok: true }));
    await new Promise((ok) => { servidor = app.listen(0, ok); });
    base = `http://127.0.0.1:${servidor.address().port}/api`;
  });
  after(() => servidor?.close());

  const chamar = (metodo, rota, perfil = 'funcionario') => fetch(`${base}${rota}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${jwt.sign({ id: 5, perfil }, process.env.JWT_SECRET)}` },
  });

  test('com senha provisória só a troca de senha passa', async () => {
    linhaFuncionario = { perfil: 'funcionario', senha_provisoria: 1 };
    esquecerUsuario('funcionario', 5);
    const bloqueada = await chamar('GET', '/execucoes');
    assert.equal(bloqueada.status, 403);
    assert.equal((await bloqueada.json()).codigo, 'TROCAR_SENHA');
    assert.equal((await chamar('PUT', '/funcionario/senha')).status, 200);
  });

  test('depois da troca o resto do sistema libera', async () => {
    linhaFuncionario = { perfil: 'funcionario', senha_provisoria: 0 };
    esquecerUsuario('funcionario', 5);
    assert.equal((await chamar('GET', '/execucoes')).status, 200);
  });

  test('administrador com a marca não é bloqueado', async () => {
    linhaFuncionario = { perfil: 'administrador', senha_provisoria: 1 };
    esquecerUsuario('administrador', 5);
    assert.equal((await chamar('GET', '/execucoes', 'administrador')).status, 200);
  });
});
