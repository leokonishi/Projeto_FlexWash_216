// Senha provisória da equipe: o administrador cadastra (ou reseta) o funcionário com uma senha
// provisória e, no primeiro login, o sistema obriga a trocar por uma senha só dele.
// Quem marca isso é a coluna funcionarios.senha_provisoria (1 = precisa trocar).
const crypto = require('crypto');
const validar = require('./validacao');

// Sem letras e números que se confundem (l/1, O/0) para o funcionário digitar sem erro
const LETRAS = 'abcdefghjkmnpqrstuvwxyz';
const NUMEROS = '23456789';

const sortear = (texto) => texto[crypto.randomInt(texto.length)];

// Ex.: "kmtr-8472-px": 10 caracteres úteis, sempre com letra e número (atende validar.senha)
function gerar() {
  const letras = (n) => Array.from({ length: n }, () => sortear(LETRAS)).join('');
  const numeros = Array.from({ length: 4 }, () => sortear(NUMEROS)).join('');
  return `${letras(4)}-${numeros}-${letras(2)}`;
}

// Funcionário precisa trocar a senha? (o administrador nunca fica travado)
// Também vale para senhas antigas fora da regra atual, como a antiga senha padrão "123".
function precisaTrocar(usuario, senhaDigitada) {
  if (String(usuario?.perfil || '').toLowerCase() !== 'funcionario') return false;
  if (Number(usuario.senha_provisoria) === 1) return true;
  try {
    validar.senha(senhaDigitada);
    return false;
  } catch {
    return true;
  }
}

module.exports = { gerar, precisaTrocar };
