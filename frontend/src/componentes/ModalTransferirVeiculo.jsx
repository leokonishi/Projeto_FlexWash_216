import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Search, User } from 'lucide-react';
import ModalPasso, { Marcador } from './ui/ModalPasso';
import { apiFetch, API_URL } from '../utils/api';

const soDigitos = (texto) => String(texto || '').replace(/\D/g, '');
const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Transfere um veículo para outro cliente cadastrado (carro vendido entre clientes).
// O histórico de lavagens continua no veículo. `destinoInicial`: cliente já escolhido
// (ex.: a placa foi digitada na frota de outro cliente).
export default function ModalTransferirVeiculo({ veiculo, destinoInicial = null, aoFechar, aoTransferir, abrirAlerta }) {
  const [clientes, setClientes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [destino, setDestino] = useState(destinoInicial);
  const [observacao, setObservacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    apiFetch(`${API_URL}/api/clientes`)
      .then((r) => (r.ok ? r.json() : []))
      .then((lista) => setClientes(Array.isArray(lista) ? lista : []))
      .catch(() => setClientes([]))
      .finally(() => setCarregando(false));
  }, []);

  const opcoes = useMemo(() => {
    const termo = semAcento(busca.trim());
    const digitos = soDigitos(busca);
    return clientes
      .filter((c) => String(c.id) !== String(veiculo.cliente_id) && !c.dados_apagados)
      .filter((c) => {
        if (!termo) return true;
        return semAcento(c.nome).includes(termo)
          || (digitos.length >= 3 && (soDigitos(c.cpf).includes(digitos) || soDigitos(c.telefone).includes(digitos)))
          || String(c.placas || '').toLowerCase().includes(termo.replace(/[^a-z0-9]/g, ''));
      })
      .slice(0, 30);
  }, [clientes, busca, veiculo.cliente_id]);

  const transferir = async () => {
    if (!destino || salvando) return;
    setSalvando(true);
    setErro('');
    try {
      const res = await apiFetch(`${API_URL}/api/veiculos/${veiculo.id}/transferir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cliente_id: destino.id, observacao: observacao.trim() || undefined })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        aoTransferir?.(json);
        abrirAlerta?.('Sucesso', json.mensagem || 'Veículo transferido.', () => {}, 'sucesso');
        aoFechar();
      } else {
        setErro(json.erro || 'Não foi possível transferir o veículo.');
      }
    } catch {
      setErro('Falha ao conectar com o servidor.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ModalPasso
      titulo="Transferir veículo"
      subtitulo={`${veiculo.marca} ${veiculo.modelo} · ${veiculo.placa}. Hoje é de ${veiculo.cliente_nome}. As lavagens antigas continuam no histórico do carro.`}
      aoFechar={aoFechar}
      rodape={
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="fw-btn-contorno" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="fw-btn-primario" disabled={!destino || salvando} onClick={transferir}>
            <ArrowRightLeft size={16} /> {salvando ? 'Transferindo...' : 'Transferir'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {erro && <p className="fw-alerta-erro">{erro}</p>}

        {destino && destinoInicial ? (
          <div className="rounded-xl border border-marca-200 bg-marca-50 p-3.5 text-sm text-tinta-800">
            Novo dono: <strong>{destino.nome}</strong>
          </div>
        ) : (
          <div>
            <label className="fw-label" htmlFor="busca-novo-dono">Novo dono</label>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-400" />
              <input
                id="busca-novo-dono"
                className="fw-input pl-10"
                placeholder="Nome, CPF, telefone ou placa"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
              {carregando ? (
                [0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-tinta-100" />)
              ) : opcoes.length === 0 ? (
                <p className="rounded-xl bg-tinta-50 px-4 py-5 text-center text-sm text-tinta-500">
                  Nenhum cliente encontrado. O novo dono precisa estar cadastrado no FlexWash.
                </p>
              ) : (
                opcoes.map((c) => (
                  <button key={c.id} type="button" className="fw-opcao" data-ativo={destino?.id === c.id} onClick={() => setDestino(c)}>
                    <Marcador ativo={destino?.id === c.id} redondo />
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tinta-100 text-tinta-500"><User size={15} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-tinta-900">{c.nome}</span>
                      <span className="block truncate text-xs text-tinta-500">
                        {[c.telefone, c.cpf].filter(Boolean).join(' · ') || 'Sem contato'}
                        {Number(c.frota) > 0 && ` · ${c.frota} ${Number(c.frota) === 1 ? 'veículo' : 'veículos'}`}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div>
          <label className="fw-label" htmlFor="obs-transferencia">Observação (opcional)</label>
          <input
            id="obs-transferencia"
            className="fw-input"
            maxLength={255}
            placeholder="Ex.: vendido em 03/12, documento conferido"
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
        </div>
      </div>
    </ModalPasso>
  );
}
