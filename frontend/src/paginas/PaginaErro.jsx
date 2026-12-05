import { useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Compass, Home, LogIn, ShieldAlert, Lock, UserRound } from 'lucide-react';
import Logo from '../componentes/ui/Logo';
import { obterSessao, encerrarSessao } from '../utils/sessao';

// Telas de erro do site.
//  - codigo 404: link quebrado / endereço que não existe.
//  - codigo 403: a pessoa está logada, mas tentou abrir uma área que não é do perfil dela.
//      area 'gestao' -> cliente tentando abrir o painel da equipe (/gestao)
//      area 'cliente' -> alguém da equipe tentando abrir a área do cliente (/cliente)
//      area 'admin'   -> funcionário tentando abrir uma tela só do administrador
// Sem login não cai aqui: a RotaProtegida manda para a tela de login.

const NOME_PERFIL = { cliente: 'cliente', funcionario: 'operador de pátio', administrador: 'administrador' };

// Para onde o botão "início" leva, conforme quem está logado
function inicioDoPerfil(sessao) {
  if (!sessao) return { para: '/cliente/login', rotulo: 'Ir para o login' };
  if (sessao.perfil === 'cliente') return { para: '/cliente', rotulo: 'Ir para a minha área' };
  return { para: '/gestao', rotulo: 'Voltar ao painel' };
}

function textos(codigo, area) {
  if (codigo === 404) {
    return {
      icone: Compass,
      selo: 'Erro 404',
      titulo: 'Página não encontrada',
      mensagem: 'O link que você abriu não existe ou mudou de endereço. Confira se foi digitado certinho ou volte para o início.',
    };
  }
  if (area === 'admin') {
    return {
      icone: Lock,
      selo: 'Erro 403 · Acesso restrito',
      titulo: 'Só o administrador acessa esta tela',
      mensagem: 'Seu usuário não tem permissão para abrir esta parte do painel. Se precisar dela, fale com o administrador do FlexWash.',
    };
  }
  if (area === 'cliente') {
    return {
      icone: ShieldAlert,
      selo: 'Erro 403 · Acesso restrito',
      titulo: 'Esta área é dos clientes',
      mensagem: 'Você entrou com uma conta da equipe. Para ver a área do cliente, saia e entre com a conta de um cliente.',
    };
  }
  return {
    icone: ShieldAlert,
    selo: 'Erro 403 · Acesso restrito',
    titulo: 'Esta área é só para a equipe',
    mensagem: 'O painel de gestão é usado pela equipe do lava-rápido. Pela sua conta de cliente você acompanha seus carros e agendamentos.',
  };
}

export default function PaginaErro({ codigo = 404, area = 'gestao' }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const sessao = obterSessao();
  const inicio = inicioDoPerfil(sessao);
  const { icone: Icone, selo, titulo, mensagem } = textos(codigo, area);

  useEffect(() => {
    const anterior = document.title;
    document.title = `${codigo === 404 ? 'Página não encontrada' : 'Acesso restrito'} · FlexWash`;
    return () => { document.title = anterior; };
  }, [codigo]);

  // "Entrar com outra conta": encerra a sessão atual e abre o login da área pedida
  const loginDaArea = area === 'cliente' ? '/cliente/login' : '/gestao/login';
  const trocarConta = () => {
    encerrarSessao();
    navigate(loginDaArea, { replace: true });
  };

  // Só mostra "Voltar" quando há uma página anterior dentro do site
  const temAnterior = typeof window !== 'undefined' && window.history.state?.idx > 0;

  return (
    <div className="fw-app relative flex min-h-[100dvh] flex-col overflow-hidden bg-tinta-950 text-white">
      {/* Fundo: mesmas manchas de luz e pontilhado do painel da marca */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-marca-600/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-verde-500/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:22px_22px]" />

      <header className="relative px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8 sm:pt-7">
        <Link to={inicio.para} aria-label="FlexWash, ir para o início" className="inline-flex rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-marca-400/40">
          <Logo claro tamanho="md" />
        </Link>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-lg text-center">
          {/* Número grande do erro com o ícone sobreposto */}
          <div className="relative mx-auto w-fit select-none" aria-hidden="true">
            <p className="font-display text-[7rem] font-extrabold leading-none tracking-tighter text-transparent bg-linear-to-b from-white/25 to-white/0 bg-clip-text sm:text-[10rem]">
              {codigo}
            </p>
            <span className={`absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/3 place-items-center rounded-2xl shadow-elevada ring-1 ring-white/15 sm:size-20 ${
              codigo === 404 ? 'bg-linear-to-br from-marca-500 to-verde-500' : 'bg-linear-to-br from-ouro-300 to-ouro-500 text-tinta-950'
            }`}>
              <Icone className="size-8 sm:size-10" strokeWidth={2.2} />
            </span>
          </div>

          <div className="fw-card mt-2 p-6 text-left text-tinta-900 sm:mt-4 sm:p-8">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
              codigo === 404 ? 'bg-marca-50 text-marca-700' : 'bg-ouro-50 text-ouro-700 ring-1 ring-ouro-200'
            }`}>
              {selo}
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold leading-tight text-tinta-950 sm:text-[28px]">{titulo}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-tinta-500">{mensagem}</p>

            {codigo === 404 && (
              <p className="mt-4 truncate rounded-xl bg-tinta-50 px-3 py-2 font-mono text-xs text-tinta-500 ring-1 ring-tinta-200/70" title={pathname}>
                {pathname}
              </p>
            )}

            {codigo === 403 && sessao && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-tinta-50 px-3 py-2 text-sm text-tinta-600 ring-1 ring-tinta-200/70">
                <UserRound size={16} className="mt-0.5 shrink-0 text-tinta-400" />
                <span className="min-w-0 break-words">
                  Conectado como <strong className="font-semibold text-tinta-900">{sessao.nome || sessao.email}</strong>
                  {' '}({NOME_PERFIL[sessao.perfil] || sessao.perfil})
                </span>
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button type="button" onClick={() => navigate(inicio.para, { replace: true })} className="fw-btn-primario w-full sm:flex-1">
                <Home size={17} /> {inicio.rotulo}
              </button>
              {codigo === 403 && area !== 'admin' ? (
                <button type="button" onClick={trocarConta} className="fw-btn-contorno w-full sm:flex-1">
                  <LogIn size={17} /> {area === 'cliente' ? 'Entrar como cliente' : 'Entrar como equipe'}
                </button>
              ) : temAnterior ? (
                <button type="button" onClick={() => navigate(-1)} className="fw-btn-contorno w-full sm:flex-1">
                  <ArrowLeft size={17} /> Voltar
                </button>
              ) : null}
            </div>
          </div>

          {codigo === 404 && (
            <p className="mt-6 text-sm text-tinta-400">
              Procurando outra coisa?{' '}
              <Link to="/cliente" className="font-semibold text-marca-300 hover:text-marca-200">Área do cliente</Link>
              {' · '}
              <Link to="/gestao" className="font-semibold text-marca-300 hover:text-marca-200">Área da equipe</Link>
            </p>
          )}
        </div>
      </main>

      <footer className="relative pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-xs text-tinta-500">
        © {new Date().getFullYear()} FlexWash · Gestão automotiva
      </footer>
    </div>
  );
}
