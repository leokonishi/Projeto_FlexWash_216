import React, { useEffect } from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { useAtualizacaoAutomatica } from '../hooks/useAtualizacaoAutomatica';

// Faixa no topo do painel do administrador: carros cuja devolução o cliente recusou.
// Fica até o administrador marcar como resolvido na aba Avaliações.
export default function AlertasDevolucao({ alertas, buscar, aoAbrir }) {
  useEffect(() => {
    buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carrega ao abrir o painel
  }, []);
  useAtualizacaoAutomatica(buscar, 30000);

  const abertos = alertas.filter((a) => !a.resolvido_em);
  if (abertos.length === 0) return null;
  const placas = abertos.slice(0, 3).map((a) => a.placa).join(', ') + (abertos.length > 3 ? ` e mais ${abertos.length - 3}` : '');

  return (
    <button
      type="button"
      onClick={aoAbrir}
      role="alert"
      className="mb-5 flex w-full items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-left text-red-800 transition-colors hover:bg-red-100"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red-600 text-white"><AlertTriangle size={18} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          {abertos.length === 1 ? 'Cliente recusou a devolução' : `${abertos.length} clientes recusaram a devolução`}: placa {placas}
        </span>
        <span className="block truncate text-sm text-red-700">
          {abertos.length === 1
            ? `${abertos[0].cliente_nome} · ${abertos[0].marca} ${abertos[0].modelo}${abertos[0].motivo ? ` · "${abertos[0].motivo}"` : ''}`
            : 'Veja os detalhes e marque como resolvido depois de falar com o cliente.'}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0" />
    </button>
  );
}
