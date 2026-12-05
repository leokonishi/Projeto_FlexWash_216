import { useState } from 'react';
import { apiFetch, API_URL } from '../utils/api';

// Alertas de devolução recusada (só administrador). Também usado no topo do painel.
export function useAlertasDevolucao(ativo, todos = false) {
  const [alertas, setAlertas] = useState([]);
  const buscar = async () => {
    if (!ativo) return;
    try {
      const res = await apiFetch(`${API_URL}/api/devolucoes/alertas${todos ? '?todos=1' : ''}`);
      if (res.ok) setAlertas(await res.json());
    } catch { /* sem conexão: tenta de novo na próxima */ }
  };
  return [alertas, buscar];
}
