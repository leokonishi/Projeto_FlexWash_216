import React, { useState } from 'react';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, ArrowRight, KeyRound, ShieldCheck, Lock } from 'lucide-react';
import LayoutAcesso from '../../componentes/ui/LayoutAcesso';
import { REGRA_SENHA, senhaValida } from '../../utils/mascaras';
import { API_URL, apiFetch } from '../../utils/api';
import { obterSessao, encerrarSessao } from '../../utils/sessao';

// Primeiro login do funcionário (ou depois de o administrador resetar a senha):
// ele só entra no painel depois de trocar a senha provisória por uma senha só dele.
export default function TrocarSenhaObrigatoria() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const sessao = obterSessao();
  // A senha provisória digitada no login vem por aqui (só na memória, nunca salva).
  // Se a página for recarregada, pedimos de novo.
  const senhaDoLogin = state?.senhaAtual || '';

  const [atual, setAtual] = useState(senhaDoLogin);
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (!sessao || sessao.perfil === 'cliente') return <Navigate to="/gestao/login" replace />;
  if (!sessao.trocar_senha) return <Navigate to="/gestao" replace />;

  const sair = () => {
    encerrarSessao();
    navigate('/gestao/login', { replace: true });
  };

  const salvar = async (e) => {
    e.preventDefault();
    setErro('');
    if (!senhaValida(nova)) return setErro(`Senha fraca. ${REGRA_SENHA}`);
    if (nova !== confirmacao) return setErro('As duas senhas novas não são iguais.');
    setEnviando(true);
    try {
      const res = await apiFetch(`${API_URL}/api/funcionario/senha`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senha_atual: atual, nova_senha: nova }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.mensagem || 'Não foi possível trocar a senha.');
      if (json.token) localStorage.setItem('token_flexwash', json.token);
      navigate('/gestao', { replace: true });
    } catch (err) {
      setErro(err.message === 'Failed to fetch' ? 'Não foi possível conectar ao servidor.' : err.message);
      // Senha provisória errada: mostra o campo para digitar de novo
      if (senhaDoLogin && /senha atual/i.test(err.message)) setAtual('');
    } finally {
      setEnviando(false);
    }
  };

  const campoSenha = (id, rotulo, valor, setValor, autoComplete) => (
    <div>
      <label htmlFor={id} className="fw-label">{rotulo}</label>
      <div className="relative">
        <input id={id} type={mostrar ? 'text' : 'password'} required autoComplete={autoComplete} className="fw-input pr-11"
          value={valor} onChange={(e) => setValor(e.target.value)} />
        <button type="button" onClick={() => setMostrar((v) => !v)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-tinta-400 hover:text-tinta-700"
          aria-label={mostrar ? 'Esconder senha' : 'Mostrar senha'}>
          {mostrar ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );

  const primeiroNome = String(sessao.nome || '').split(' ')[0];

  return (
    <LayoutAcesso
      titulo={`Olá${primeiroNome ? `, ${primeiroNome}` : ''}! Crie sua senha`}
      subtitulo="Você entrou com uma senha provisória. Para continuar, crie uma senha só sua: nem o administrador vai saber qual é."
      selo="Primeiro acesso"
      chamada={<>Sua senha, <span className="bg-linear-to-r from-marca-300 to-verde-300 bg-clip-text text-transparent">só sua.</span></>}
      destaques={[
        { icone: KeyRound, texto: 'A senha provisória vale só para este primeiro acesso' },
        { icone: Lock, texto: 'Mínimo de 8 caracteres, com letras e números' },
        { icone: ShieldCheck, texto: 'Nem o administrador fica sabendo a sua senha' },
      ]}
    >
      <form onSubmit={salvar} className="space-y-4">
        {erro && <div className="fw-alerta-erro" role="alert">{erro}</div>}
        {!senhaDoLogin || !atual
          ? campoSenha('senha-provisoria', 'Senha provisória', atual, setAtual, 'current-password')
          : null}
        {campoSenha('nova-senha', 'Nova senha', nova, setNova, 'new-password')}
        <p className="-mt-2 text-xs text-tinta-500">{REGRA_SENHA}</p>
        {campoSenha('confirmar-senha', 'Repita a nova senha', confirmacao, setConfirmacao, 'new-password')}
        <button type="submit" disabled={enviando} className="fw-btn-primario mt-2 h-12 w-full text-[15px]">
          {enviando ? <Loader2 size={18} className="animate-spin" /> : <>Salvar e entrar <ArrowRight size={18} /></>}
        </button>
        <button type="button" onClick={sair} className="w-full text-sm font-semibold text-tinta-500 hover:text-tinta-800">
          Sair
        </button>
      </form>
    </LayoutAcesso>
  );
}
