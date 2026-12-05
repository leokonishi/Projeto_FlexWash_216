import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, MessageSquareText, Phone, Star } from 'lucide-react';
import CabecalhoPagina, { Secao } from '../componentes/ui/CabecalhoPagina';
import Estrelas from '../componentes/ui/Estrelas';
import { apiFetch, API_URL } from '../utils/api';
import { obterPerfil } from '../utils/sessao';
import { hojeLocal } from '../utils/datas';
import { useAlertasDevolucao } from '../hooks/useAlertasDevolucao';

const dataHoraBR = (texto) => {
  if (!texto) return '';
  const [dia, hora] = texto.split(' ');
  return `${dia.split('-').reverse().join('/')}${hora ? ` às ${hora}` : ''}`;
};

// Hoje menos N dias, no fuso do navegador
function diasAtras(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const PERIODOS = [
  { id: '7', nome: '7 dias', dias: 7 },
  { id: '30', nome: '30 dias', dias: 30 },
  { id: '90', nome: '90 dias', dias: 90 },
  { id: '365', nome: '12 meses', dias: 365 },
];

// Avaliações dos clientes (1 a 5 estrelas + comentário), vistas pela equipe toda.
// O administrador também vê aqui os alertas de devolução recusada.
export default function Avaliacoes({ abrirAlerta, aoMudarAlertas }) {
  const ehAdmin = obterPerfil() === 'administrador';
  const [periodo, setPeriodo] = useState('30');
  const [filtroEstrelas, setFiltroEstrelas] = useState('');
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [alertas, buscarAlertas] = useAlertasDevolucao(ehAdmin, true);

  useEffect(() => {
    const dias = PERIODOS.find((p) => p.id === periodo)?.dias || 30;
    const params = new URLSearchParams({ inicio: diasAtras(dias - 1), fim: hojeLocal() });
    if (filtroEstrelas) params.set('estrelas', filtroEstrelas);
    setCarregando(true);
    apiFetch(`${API_URL}/api/devolucoes/avaliacoes?${params}`)
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (r.ok) setDados(json);
        else abrirAlerta('Atenção', json.erro || 'Não foi possível carregar as avaliações.', () => {}, 'erro');
      })
      .catch(() => abrirAlerta('Erro', 'Falha ao conectar com o servidor.', () => {}, 'erro'))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- busca de novo quando o filtro muda
  }, [periodo, filtroEstrelas]);

  useEffect(() => {
    buscarAlertas();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carrega ao abrir
  }, []);

  const resolver = (alerta) => {
    abrirAlerta(
      'Marcar como resolvido',
      `Já falou com ${alerta.cliente_nome} sobre o ${alerta.marca} ${alerta.modelo} (${alerta.placa})? O alerta sai do topo do painel.`,
      async () => {
        const res = await apiFetch(`${API_URL}/api/devolucoes/alertas/${alerta.execucao_id}/resolver`, { method: 'POST' });
        const json = await res.json().catch(() => ({}));
        if (res.ok) abrirAlerta('Sucesso', json.mensagem, () => {}, 'sucesso');
        else abrirAlerta('Atenção', json.erro || 'Não foi possível resolver o alerta.', () => {}, 'erro');
        await buscarAlertas();
        aoMudarAlertas?.();
      },
      'aviso'
    );
  };

  const abertos = alertas.filter((a) => !a.resolvido_em);
  const resolvidos = alertas.filter((a) => a.resolvido_em);
  const maiorBarra = Math.max(1, ...(dados?.distribuicao || [0]));

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Avaliações"
        subtitulo="O que os clientes acharam depois de confirmar que receberam o carro de volta."
      >
        <div className="flex rounded-xl bg-tinta-100 p-1">
          {PERIODOS.map((p) => (
            <button key={p.id} onClick={() => setPeriodo(p.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${periodo === p.id ? 'bg-white text-tinta-900 shadow-sm' : 'text-tinta-500 hover:text-tinta-800'}`}>
              {p.nome}
            </button>
          ))}
        </div>
      </CabecalhoPagina>

      {ehAdmin && (
        <Secao
          titulo={abertos.length ? `Devoluções recusadas (${abertos.length})` : 'Devoluções recusadas'}
          subtitulo="O cliente disse que não recebeu o carro ou que algo deu errado na devolução."
          icone={AlertTriangle}
          semPadding
        >
          {alertas.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-tinta-500">Nenhuma devolução recusada nos últimos 30 dias.</p>
          ) : (
            <ul className="divide-y divide-tinta-100">
              {[...abertos, ...resolvidos].map((a) => (
                <li key={a.execucao_id} className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center ${a.resolvido_em ? 'opacity-60' : ''}`}>
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${a.resolvido_em ? 'bg-verde-50 text-verde-600' : 'bg-red-50 text-red-600'}`}>
                    {a.resolvido_em ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-tinta-900">
                      <span className="fw-placa mr-2 text-xs">{a.placa}</span>{a.marca} {a.modelo} · {a.cliente_nome}
                    </p>
                    <p className="mt-0.5 text-sm text-tinta-600">{a.motivo ? `"${a.motivo}"` : 'Sem motivo informado.'}</p>
                    <p className="mt-0.5 text-xs text-tinta-500">
                      Recusado em {dataHoraBR(a.recusado_em)}{a.tipo_logistica === 'leva_tras' ? ' · Leva e traz' : ''}
                      {a.resolvido_em && ` · resolvido em ${dataHoraBR(a.resolvido_em)}${a.resolvido_por ? ` por ${a.resolvido_por}` : ''}`}
                    </p>
                  </div>
                  {!a.resolvido_em && (
                    <span className="flex shrink-0 gap-2">
                      {a.cliente_telefone && (
                        <a href={`tel:${String(a.cliente_telefone).replace(/\D/g, '')}`} className="fw-btn-contorno h-9 px-3 text-sm"><Phone size={15} /> Ligar</a>
                      )}
                      <button onClick={() => resolver(a)} className="fw-btn-primario h-9 px-3 text-sm"><CheckCircle2 size={15} /> Resolvido</button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Secao>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,18rem)_1fr]">
        <section className="fw-card p-5">
          <p className="fw-rotulo-secao">Nota média</p>
          {carregando && !dados ? <div className="mt-3 h-20 animate-pulse rounded-xl bg-tinta-100" /> : (
            <>
              <p className="mt-1 font-display text-4xl font-extrabold text-tinta-950">
                {dados?.media ? dados.media.toFixed(1).replace('.', ',') : '–'}
                <span className="ml-1 text-base font-semibold text-tinta-400">/ 5</span>
              </p>
              <Estrelas valor={dados?.media || 0} tamanho={18} className="mt-1" />
              <p className="mt-1 text-sm text-tinta-500">{dados?.total || 0} {dados?.total === 1 ? 'avaliação' : 'avaliações'} no período</p>
              <div className="mt-4 space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const qtd = dados?.distribuicao?.[n - 1] || 0;
                  const ativo = filtroEstrelas === String(n);
                  return (
                    <button key={n} onClick={() => setFiltroEstrelas(ativo ? '' : String(n))}
                      className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-xs ${ativo ? 'bg-marca-50 ring-1 ring-marca-200' : 'hover:bg-tinta-50'}`}
                      title={ativo ? 'Mostrar todas' : `Só ${n} ${n === 1 ? 'estrela' : 'estrelas'}`}>
                      <span className="flex w-6 items-center gap-0.5 font-semibold text-tinta-700">{n}<Star size={11} className="fill-ouro-400 text-ouro-400" /></span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-tinta-100">
                        <span className="block h-full rounded-full bg-ouro-400" style={{ width: `${(qtd / maiorBarra) * 100}%` }} />
                      </span>
                      <span className="w-6 text-right text-tinta-500">{qtd}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <Secao titulo={filtroEstrelas ? `Avaliações com ${filtroEstrelas} ${filtroEstrelas === '1' ? 'estrela' : 'estrelas'}` : 'Avaliações'} icone={MessageSquareText} semPadding
          acoes={filtroEstrelas && <button onClick={() => setFiltroEstrelas('')} className="text-sm font-semibold text-marca-700 hover:underline">Ver todas</button>}>
          {carregando ? (
            <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-tinta-100" />)}</div>
          ) : !dados?.avaliacoes?.length ? (
            <p className="px-5 py-12 text-center text-sm text-tinta-500">Nenhuma avaliação neste período.</p>
          ) : (
            <ul className="divide-y divide-tinta-100">
              {dados.avaliacoes.map((a) => (
                <li key={a.execucao_id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Estrelas valor={a.estrelas} />
                    <span className="text-xs text-tinta-400">{dataHoraBR(a.avaliado_em)}</span>
                  </div>
                  {a.comentario
                    ? <p className="mt-1.5 text-[15px] text-tinta-800">"{a.comentario}"</p>
                    : <p className="mt-1.5 text-sm italic text-tinta-400">Sem comentário.</p>}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tinta-500">
                    <span className="font-semibold text-tinta-700">{a.cliente_nome}</span>
                    <span className="fw-placa">{a.placa}</span>
                    <span>{a.marca} {a.modelo} · {a.pacote_nome || 'Serviço avulso'}</span>
                    {a.responsaveis && <span>· Lavado por {a.responsaveis}</span>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      </div>
    </div>
  );
}
