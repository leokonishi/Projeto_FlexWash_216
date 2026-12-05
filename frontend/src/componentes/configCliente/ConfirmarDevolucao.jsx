import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, PackageCheck, ThumbsDown } from 'lucide-react';
import Estrelas from '../ui/Estrelas';
import { apiFetch, API_URL } from '../../utils/api';
import { useAtualizacaoAutomatica } from '../../hooks/useAtualizacaoAutomatica';

const tempoRestante = (min) => {
  if (min === null || min === undefined) return '';
  if (min < 60) return `${Math.max(min, 1)} min`;
  const h = Math.floor(min / 60);
  return `${h}h${String(min % 60).padStart(2, '0')}`;
};

// Depois que o carro volta, o cliente tem 24 h para confirmar que recebeu (ou recusar,
// o que avisa a gerência). Quem confirma pode avaliar o serviço com estrelas e comentário.
export default function ConfirmarDevolucao({ atualizarSinal }) {
  const [itens, setItens] = useState([]);
  const [recusando, setRecusando] = useState(null); // id
  const [motivo, setMotivo] = useState('');
  const [notas, setNotas] = useState({}); // id -> { estrelas, comentario }
  const [ocultos, setOcultos] = useState(() => new Set()); // "agora não" na avaliação
  const [enviando, setEnviando] = useState(null);
  const [mensagens, setMensagens] = useState({}); // id -> { tipo, texto }

  const buscar = async () => {
    try {
      const res = await apiFetch(`${API_URL}/api/me/devolucoes`);
      if (res.ok) setItens(await res.json());
    } catch { /* tenta de novo na próxima atualização */ }
  };
  useEffect(() => { buscar(); }, [atualizarSinal]);
  useAtualizacaoAutomatica(buscar, 30000);

  const enviar = async (item, acao, corpo) => {
    setEnviando(item.id);
    try {
      const res = await apiFetch(`${API_URL}/api/me/devolucoes/${item.id}/${acao}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo || {})
      });
      const json = await res.json().catch(() => ({}));
      setMensagens((m) => ({ ...m, [item.id]: { tipo: res.ok ? 'sucesso' : 'erro', texto: json.mensagem || json.erro || (res.ok ? 'Pronto!' : 'Não foi possível enviar.') } }));
      if (res.ok) {
        setRecusando(null);
        setMotivo('');
      }
    } catch {
      setMensagens((m) => ({ ...m, [item.id]: { tipo: 'erro', texto: 'Sem conexão. Tente de novo.' } }));
    } finally {
      setEnviando(null);
      buscar();
    }
  };

  // Mostra o que pede ação e, por um tempo, o retorno do que acabou de ser enviado
  const visiveis = itens.filter((i) => (
    (i.situacao === 'pendente') ||
    (i.situacao === 'avaliar' && !ocultos.has(i.id)) ||
    (mensagens[i.id] && i.situacao !== 'expirada')
  )).sort((a, b) => (a.situacao === 'pendente' ? 0 : 1) - (b.situacao === 'pendente' ? 0 : 1));
  if (visiveis.length === 0) return null;

  return (
    <section className="space-y-3">
      {visiveis.map((item) => {
        const carro = `${item.marca} ${item.modelo}`;
        const msg = mensagens[item.id];
        const nota = notas[item.id] || { estrelas: 0, comentario: '' };
        const ocupado = enviando === item.id;
        return (
          <div key={item.id} className="fw-card overflow-hidden">
            <div className="flex items-start gap-3 p-4 sm:p-5">
              <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${item.situacao === 'recusada' ? 'bg-red-50 text-red-600' : item.situacao === 'pendente' ? 'bg-marca-50 text-marca-600' : 'bg-ouro-50 text-ouro-600'}`}>
                {item.situacao === 'recusada' ? <ThumbsDown size={20} /> : item.situacao === 'pendente' ? <PackageCheck size={21} /> : <CheckCircle2 size={21} />}
              </span>
              <div className="min-w-0 flex-1">
                {item.situacao === 'pendente' && (
                  <>
                    <h2 className="font-bold text-tinta-950">Você recebeu o {carro} de volta?</h2>
                    <p className="mt-0.5 text-sm text-tinta-500">
                      <span className="fw-placa mr-1.5">{item.placa}</span>{item.pacote_nome || 'Serviço avulso'}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-ouro-700">
                      <Clock size={12} /> Faltam {tempoRestante(item.minutos_restantes)} para confirmar
                    </p>

                    {recusando === item.id ? (
                      <div className="mt-3 space-y-2">
                        <label className="fw-label" htmlFor={`motivo-${item.id}`}>O que aconteceu? (opcional)</label>
                        <textarea id={`motivo-${item.id}`} rows={2} maxLength={300} className="fw-input h-auto py-2.5"
                          placeholder="Ex.: o carro ainda não chegou, veio com um risco..." value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                          <button type="button" className="fw-btn-contorno" onClick={() => setRecusando(null)} disabled={ocupado}>Voltar</button>
                          <button type="button" className="fw-btn bg-red-600 text-white hover:bg-red-700" disabled={ocupado}
                            onClick={() => enviar(item, 'recusar', { motivo: motivo.trim() || undefined })}>
                            {ocupado ? 'Enviando...' : 'Avisar a loja'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:flex">
                        <button type="button" className="fw-btn-primario" disabled={ocupado} onClick={() => enviar(item, 'confirmar')}>
                          <CheckCircle2 size={17} /> {ocupado ? 'Enviando...' : 'Sim, recebi'}
                        </button>
                        <button type="button" className="fw-btn-contorno" disabled={ocupado} onClick={() => { setRecusando(item.id); setMotivo(''); }}>
                          Não recebi / tive um problema
                        </button>
                      </div>
                    )}
                  </>
                )}

                {item.situacao === 'avaliar' && (
                  <>
                    <h2 className="font-bold text-tinta-950">Como foi a lavagem do {carro}?</h2>
                    <p className="mt-0.5 text-sm text-tinta-500"><span className="fw-placa mr-1.5">{item.placa}</span>Sua opinião ajuda a equipe a melhorar.</p>
                    <Estrelas valor={nota.estrelas} tamanho={30} className="mt-2 -ml-1"
                      aoEscolher={(n) => setNotas((x) => ({ ...x, [item.id]: { ...nota, estrelas: n } }))} />
                    <textarea rows={2} maxLength={500} className="fw-input mt-2 h-auto py-2.5" aria-label="Comentário"
                      placeholder="Conte como foi (opcional)" value={nota.comentario}
                      onChange={(e) => setNotas((x) => ({ ...x, [item.id]: { ...nota, comentario: e.target.value } }))} />
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                      <button type="button" className="fw-btn-contorno" onClick={() => setOcultos((s) => new Set(s).add(item.id))}>Agora não</button>
                      <button type="button" className="fw-btn-primario" disabled={!nota.estrelas || ocupado}
                        onClick={() => enviar(item, 'avaliar', { estrelas: nota.estrelas, comentario: nota.comentario.trim() || undefined })}>
                        {ocupado ? 'Enviando...' : 'Enviar avaliação'}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-tinta-400">Disponível por mais {tempoRestante(item.minutos_restantes)}.</p>
                  </>
                )}

                {(item.situacao === 'concluida' || item.situacao === 'recusada') && (
                  <>
                    <h2 className="font-bold text-tinta-950">{carro} <span className="fw-placa ml-1">{item.placa}</span></h2>
                    {item.estrelas && <Estrelas valor={item.estrelas} className="mt-1" />}
                  </>
                )}

                {msg && (
                  <p className={`mt-3 ${msg.tipo === 'sucesso' ? 'fw-alerta-sucesso' : 'fw-alerta-erro'}`}>{msg.texto}</p>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
