import React, { useState, useRef, lazy, Suspense } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LayoutGrid, Users, History, Package, Truck, UserCog, LogOut, Ticket, Wallet, CalendarDays, CheckCircle2, X, KeyRound, Car, Star } from 'lucide-react';

// Importação dos Componentes Filhos (Padrão de Arquitetura Limpa)
import DashboardInicio from '../componentes/DashboardInicio';
import GestaoClientes from './GestaoClientes';
import GestaoFuncionarios from './GestaoFuncionarios';
import GestaoServicos from './GestaoServicos';
import GestaoPromocoes from './GestaoPromocoes';
// Carregada só quando a aba é aberta: o mapa 3D (MapLibre) é pesado
const GestaoLevaTras = lazy(() => import('./GestaoLevaTras'));
import Historico from './Historico';
import Comissoes from './Comissoes';
import GestaoAgenda from './GestaoAgenda';
import GestaoVeiculos from './GestaoVeiculos';
import Avaliacoes from './Avaliacoes';
import { useAlertasDevolucao } from '../hooks/useAlertasDevolucao';
import AlertasDevolucao from '../componentes/AlertasDevolucao';
import ModalConfirmacao from '../componentes/ModalConfirmacao';
import ModalMinhaSenha from '../componentes/ModalMinhaSenha';
import Logo from '../componentes/ui/Logo';
import PaginaErro from './PaginaErro';
import { obterPerfil, obterSessao, encerrarSessao } from '../utils/sessao';

// Abas do painel. `admin`: só aparece para o administrador.
const ABAS = [
  { id: 'inicio', nome: 'Pátio', icone: LayoutGrid },
  { id: 'clientes', nome: 'Clientes', icone: Users },
  { id: 'veiculos', nome: 'Veículos', icone: Car },
  { id: 'historico', nome: 'Histórico', icone: History },
  { id: 'comissoes', nome: 'Comissões', icone: Wallet },
  { id: 'avaliacoes', nome: 'Avaliações', icone: Star },
  { id: 'servicos', nome: 'Serviços', nomeLongo: 'Serviços e valores', icone: Package, admin: true },
  { id: 'agenda', nome: 'Agenda', icone: CalendarDays, admin: true },
  { id: 'promocoes', nome: 'Promoções', nomeLongo: 'Fidelidade e promoções', icone: Ticket, admin: true },
  { id: 'levatras', nome: 'Leva e Traz', icone: Truck, admin: true },
  { id: 'funcionarios', nome: 'Equipe', nomeLongo: 'Funcionários', icone: UserCog, admin: true },
];

export default function PaginaAdmin() {
  const navigate = useNavigate();
  // A aba fica no endereço (/gestao?aba=clientes): dá para recarregar ou mandar o link.
  // Aba que não existe -> erro 404; aba só de administrador aberta por funcionário -> erro 403.
  const [parametros, setParametros] = useSearchParams();
  const abaAtiva = parametros.get('aba') || 'inicio';
  const setAbaAtiva = (id) => setParametros(id === 'inicio' ? {} : { aba: id }, { replace: true });
  const perfilUsuario = obterPerfil() || 'funcionario'; // lido do token, não do localStorage editável
  const ehAdmin = perfilUsuario === 'administrador';
  // Quem entrou (sessões antigas, sem nome no token, mostram o e-mail)
  const sessao = obterSessao();
  const nomeUsuario = sessao?.nome || sessao?.email || 'Equipe Flex';
  const iniciais = (sessao?.nome || sessao?.email || 'F').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  const abasVisiveis = ABAS.filter(a => !a.admin || ehAdmin);
  // Devoluções recusadas pelo cliente: faixa de alerta no topo (só administrador)
  const [alertasDevolucao, buscarAlertasDevolucao] = useAlertasDevolucao(ehAdmin);

  // --- CONTROLE GLOBAL DO MODAL DE ALERTA ---
  // Fecha antes de executar a ação: assim a ação pode abrir outro alerta (erro, 2ª confirmação) sem ele sumir.
  const [alerta, setAlerta] = useState({ isOpen: false, titulo: '', mensagem: '', onConfirm: null, tipo: 'aviso' });

  // tipo: 'aviso' e 'perigo' pedem confirmação; 'info' e 'erro' só informam (botão OK);
  // 'sucesso' vira um aviso no canto que some sozinho, sem travar o trabalho.
  const [toast, setToast] = useState(null);
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  const timerToast = useRef(null);
  const mostrarToast = (mensagem) => {
    clearTimeout(timerToast.current);
    setToast({ mensagem, id: Date.now() });
    timerToast.current = setTimeout(() => setToast(null), 3200);
  };

  const abrirAlerta = (titulo, mensagem, onConfirm, tipo = 'aviso') => {
    if (tipo === 'sucesso') {
      mostrarToast(mensagem);
      return;
    }
    const soAviso = tipo === 'info' || tipo === 'erro';
    setAlerta({
      isOpen: true, titulo, mensagem, soAviso,
      tipo: tipo === 'erro' ? 'perigo' : tipo === 'info' ? 'aviso' : tipo,
      onConfirm: () => { fecharAlerta(); onConfirm?.(); }
    });
  };
  const fecharAlerta = () => setAlerta(prev => ({ ...prev, isOpen: false }));
  // ------------------------------------------

  const handleLogout = () => {
    encerrarSessao();
    navigate('/gestao/login');
  };

  const botaoAba = (aba, compacto) => {
    const ativo = abaAtiva === aba.id;
    const Icone = aba.icone;
    if (compacto) {
      return (
        <button
          key={aba.id}
          onClick={() => setAbaAtiva(aba.id)}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
            ativo ? 'bg-tinta-950 text-white' : 'bg-white text-tinta-600 ring-1 ring-tinta-200'
          }`}
        >
          <Icone size={15} /> {aba.nome}
        </button>
      );
    }
    return (
      <button
        key={aba.id}
        onClick={() => setAbaAtiva(aba.id)}
        className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
          ativo ? 'bg-marca-50 font-semibold text-marca-700' : 'text-tinta-600 hover:bg-tinta-100 hover:text-tinta-900'
        }`}
      >
        <Icone size={18} className={ativo ? 'text-marca-600' : 'text-tinta-400 group-hover:text-tinta-600'} />
        {aba.nomeLongo || aba.nome}
      </button>
    );
  };

  const abaDoEndereco = ABAS.find(a => a.id === abaAtiva);
  if (!abaDoEndereco) return <PaginaErro codigo={404} />;
  if (abaDoEndereco.admin && !ehAdmin) return <PaginaErro codigo={403} area="admin" />;

  return (
    <div className="fw-app flex min-h-[100dvh]">
      {/* Menu lateral (computador) */}
      {/* O fundo branco ocupa a altura toda da página; o conteúdo do menu fica preso no topo */}
      <div className="hidden w-64 shrink-0 border-r border-tinta-200/70 bg-white lg:block">
      <aside className="sticky top-0 flex h-[100dvh] flex-col px-4 py-5">
        <div className="px-2"><Logo tamanho="sm" /></div>

        <nav className="mt-8 flex-1 space-y-1">
          <p className="fw-rotulo-secao mb-2 px-3">Operação</p>
          {abasVisiveis.filter(a => !a.admin).map(a => botaoAba(a, false))}
          {ehAdmin && (
            <>
              <p className="fw-rotulo-secao mb-2 mt-6 px-3">Painel de controle</p>
              {abasVisiveis.filter(a => a.admin).map(a => botaoAba(a, false))}
            </>
          )}
        </nav>

        <div className="flex items-center gap-3 rounded-2xl bg-tinta-50 p-3 ring-1 ring-tinta-200/70">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-tinta-950 text-xs font-bold text-ouro-300">
            {iniciais}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-tinta-900" title={nomeUsuario}>{nomeUsuario}</p>
            <p className="truncate text-xs text-tinta-500">{ehAdmin ? 'Administrador' : 'Operador de pátio'}</p>
          </div>
          <button onClick={() => setTrocandoSenha(true)} className="grid size-8 place-items-center rounded-lg text-tinta-400 hover:bg-white hover:text-tinta-900" aria-label="Trocar minha senha" title="Trocar minha senha">
            <KeyRound size={17} />
          </button>
          <button onClick={handleLogout} className="grid size-8 place-items-center rounded-lg text-tinta-400 hover:bg-white hover:text-tinta-900" aria-label="Sair" title="Sair">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topo (celular e tablet) */}
        <header className="sticky top-0 z-40 border-b border-tinta-200/70 bg-white/90 backdrop-blur-md lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Logo tamanho="sm" />
            <div className="flex items-center gap-2">
              <span className="max-w-40 truncate rounded-full bg-tinta-100 px-2.5 py-1 text-xs font-semibold text-tinta-600" title={ehAdmin ? 'Administrador' : 'Operador de pátio'}>
                {sessao?.nome ? sessao.nome.split(' ')[0] : ehAdmin ? 'Administrador' : 'Operador'}
              </span>
              <button onClick={() => setTrocandoSenha(true)} className="fw-btn-fantasma h-9 px-2" aria-label="Trocar minha senha"><KeyRound size={18} /></button>
              <button onClick={handleLogout} className="fw-btn-fantasma h-9 px-2" aria-label="Sair"><LogOut size={18} /></button>
            </div>
          </div>
          {/* A faixa rola para o lado: o degradê à direita mostra que há mais abas */}
          <div className="relative">
            <nav className="flex gap-2 overflow-x-auto px-4 pb-3 pr-10 [scrollbar-width:none]">
              {abasVisiveis.map(a => botaoAba(a, true))}
            </nav>
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-white to-transparent" />
          </div>
        </header>

        {/* Conteúdo */}
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          {ehAdmin && abaAtiva !== 'avaliacoes' && (
            <AlertasDevolucao alertas={alertasDevolucao} buscar={buscarAlertasDevolucao} aoAbrir={() => setAbaAtiva('avaliacoes')} />
          )}

          {abaAtiva === 'inicio' && <DashboardInicio perfilUsuario={perfilUsuario} abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'clientes' && <GestaoClientes abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'veiculos' && <GestaoVeiculos abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'historico' && <Historico abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'avaliacoes' && <Avaliacoes abrirAlerta={abrirAlerta} aoMudarAlertas={buscarAlertasDevolucao} />}

          {abaAtiva === 'comissoes' && <Comissoes abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'funcionarios' && ehAdmin && <GestaoFuncionarios abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'servicos' && ehAdmin && <GestaoServicos abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'agenda' && ehAdmin && <GestaoAgenda abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'promocoes' && ehAdmin && <GestaoPromocoes abrirAlerta={abrirAlerta} />}

          {abaAtiva === 'levatras' && ehAdmin && (
            <Suspense fallback={<div className="p-8 text-center text-tinta-500">Carregando o mapa...</div>}>
              <GestaoLevaTras />
            </Suspense>
          )}
        </main>
      </div>

      {/* MODAL GLOBAL REUTILIZÁVEL */}
      <ModalConfirmacao
        isOpen={alerta.isOpen}
        titulo={alerta.titulo}
        mensagem={alerta.mensagem}
        onConfirm={alerta.onConfirm}
        onCancel={fecharAlerta}
        tipo={alerta.tipo}
        soAviso={alerta.soAviso}
        textoConfirmar={alerta.soAviso ? 'OK' : 'Confirmar'}
      />

      <ModalMinhaSenha aberto={trocandoSenha} fechar={() => setTrocandoSenha(false)} aoTrocar={mostrarToast} />

      {/* Aviso de sucesso: some sozinho */}
      {toast && (
        <div key={toast.id} role="status" aria-live="polite"
          className="fixed inset-x-4 bottom-4 z-[320] mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-tinta-950 px-4 py-3 text-sm font-medium text-white shadow-elevada animate-subir sm:bottom-6 sm:left-auto sm:right-6 sm:mx-0">
          <CheckCircle2 size={18} className="shrink-0 text-verde-400" />
          <span className="min-w-0 flex-1">{toast.mensagem}</span>
          <button onClick={() => setToast(null)} className="-mr-1 grid size-7 place-items-center rounded-full text-tinta-400 hover:bg-white/10 hover:text-white" aria-label="Fechar aviso">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
