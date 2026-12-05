import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Droplets, User } from 'lucide-react';
import ModalPasso from './ui/ModalPasso';
import Estrelas from './ui/Estrelas';
import BadgeStatus from './ui/BadgeStatus';
import { apiFetch, API_URL } from '../utils/api';

const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Histórico completo do carro: donos (cadastro + transferências) e todas as lavagens,
// de todos os donos. Valores em dinheiro só chegam para o administrador.
export default function ModalHistoricoVeiculo({ veiculoId, aoFechar }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    apiFetch(`${API_URL}/api/veiculos/${veiculoId}/historico`)
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (r.ok) setDados(json);
        else setErro(json.erro || 'Não foi possível carregar o histórico.');
      })
      .catch(() => setErro('Falha ao conectar com o servidor.'));
  }, [veiculoId]);

  const v = dados?.veiculo;
  return (
    <ModalPasso
      titulo={v ? `${v.marca} ${v.modelo}` : 'Histórico do veículo'}
      subtitulo={v ? `Placa ${v.placa} · ${v.cor} · Porte ${v.porte} · cadastrado em ${dataBR(v.cadastrado_em)}` : undefined}
      aoFechar={aoFechar}
      largura="sm:max-w-2xl"
      rodape={<div className="flex justify-end"><button className="fw-btn-contorno" onClick={aoFechar}>Fechar</button></div>}
    >
      {erro ? <p className="fw-alerta-erro">{erro}</p> : !dados ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-tinta-100" />)}</div>
      ) : (
        <div className="space-y-6">
          <div>
            <p className="fw-rotulo-secao mb-2">Donos</p>
            <ol className="space-y-2">
              {dados.donos.map((d, i) => {
                const atual = d.ate === null;
                return (
                  <li key={`${d.cliente_id}-${i}`} className={`flex items-center gap-3 rounded-xl border p-3 ${atual ? 'border-marca-200 bg-marca-50/60' : 'border-tinta-200'}`}>
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full ${atual ? 'bg-marca-600 text-white' : 'bg-tinta-100 text-tinta-500'}`}><User size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-tinta-900">{d.nome} {atual && <span className="ml-1 rounded-full bg-marca-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Atual</span>}</p>
                      <p className="text-xs text-tinta-500">{atual ? `Desde ${dataBR(d.desde)}` : `De ${dataBR(d.desde)} até ${dataBR(d.ate)}`}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {dados.transferencias.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-tinta-500">
                {dados.transferencias.map((t) => (
                  <li key={t.id} className="flex items-start gap-1.5">
                    <ArrowRightLeft size={12} className="mt-0.5 shrink-0" />
                    <span>
                      {dataBR(t.quando)} {t.quando.slice(11)}: de {t.origem_nome || 'cliente excluído'} para {t.destino_nome || 'cliente excluído'}
                      {t.feito_por && ` · por ${t.feito_por}`}
                      {t.observacao && ` · "${t.observacao}"`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="fw-rotulo-secao mb-2">Lavagens ({dados.servicos.length})</p>
            {dados.servicos.length === 0 ? (
              <p className="rounded-xl bg-tinta-50 px-4 py-6 text-center text-sm text-tinta-500">Este carro ainda não tem lavagens.</p>
            ) : (
              <ul className="divide-y divide-tinta-100 rounded-xl border border-tinta-200">
                {dados.servicos.map((s) => (
                  <li key={s.id} className="flex gap-3 p-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tinta-100 text-tinta-500"><Droplets size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 font-semibold text-tinta-900">
                          {s.pacote_nome || 'Serviço avulso'}
                          {s.servicos_extras && <span className="font-normal text-verde-700"> + {s.servicos_extras}</span>}
                        </p>
                        {s.status === 'Finalizado' ? (
                          s.valor_total !== undefined && <span className="shrink-0 text-sm font-semibold text-tinta-900">{moeda(s.valor_total)}</span>
                        ) : <BadgeStatus status={s.status} />}
                      </div>
                      <p className="text-xs text-tinta-500">
                        {dataBR(s.dia)} · {s.cliente_nome}{s.responsaveis ? ` · ${s.responsaveis}` : ''}
                      </p>
                      {s.devolucao === 'recusada' && <p className="mt-1 text-xs font-semibold text-red-600">Cliente recusou a devolução</p>}
                      {s.estrelas && (
                        <div className="mt-1 flex items-start gap-2 text-xs text-tinta-600">
                          <Estrelas valor={s.estrelas} tamanho={12} className="mt-0.5 shrink-0" />
                          {s.comentario && <span className="italic">"{s.comentario}"</span>}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </ModalPasso>
  );
}
