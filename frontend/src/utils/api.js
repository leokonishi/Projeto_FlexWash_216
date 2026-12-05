import { lerToken, obterPerfil, obterSessao, encerrarSessao, rotaDeLogin } from './sessao';

// Endereço do backend. Em produção vem de VITE_API_URL (definida no Static Site do Render ANTES do
// build); no computador cai no localhost. A barra final é removida para não gerar "//api".
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080').trim().replace(/\/+$/, '');

// Substituto do fetch para chamadas à NOSSA API:
//  - anexa o token (Authorization: Bearer) automaticamente;
//  - se o backend responder 401 (token ausente/expirado), encerra a sessão e volta ao login.
// URLs externas (ex.: Tabela FIPE) passam direto, sem enviar o token a terceiros.
export async function apiFetch(url, opcoes = {}) {
  if (!String(url).startsWith(API_URL)) return fetch(url, opcoes);

  const headers = new Headers(opcoes.headers || {});
  const token = lerToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const resposta = await fetch(url, { ...opcoes, headers });

  if (resposta.status === 401) {
    // Mostra na tela de login o motivo (ex.: "Seu acesso foi encerrado")
    try {
      const { mensagem } = await resposta.clone().json();
      if (mensagem) sessionStorage.setItem('aviso_login', mensagem);
    } catch { /* sem corpo JSON */ }
    const destino = rotaDeLogin(obterPerfil());
    encerrarSessao();
    window.location.assign(destino);
  }

  // Funcionário com senha provisória: o backend só libera a troca de senha
  if (resposta.status === 403 && window.location.pathname !== '/gestao/trocar-senha') {
    try {
      const { codigo } = await resposta.clone().json();
      if (codigo === 'TROCAR_SENHA') {
        if (obterSessao()?.trocar_senha) {
          window.location.assign('/gestao/trocar-senha');
        } else {
          // A senha foi resetada pelo administrador com a pessoa já logada: entra de novo
          sessionStorage.setItem('aviso_login', 'Sua senha foi resetada pelo administrador. Entre com a senha provisória que ele passou.');
          encerrarSessao();
          window.location.assign('/gestao/login');
        }
      }
    } catch { /* sem corpo JSON */ }
  }

  return resposta;
}
