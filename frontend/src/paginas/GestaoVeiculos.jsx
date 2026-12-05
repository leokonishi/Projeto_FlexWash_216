import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Car, History, Search, User } from 'lucide-react';
import CabecalhoPagina, { Secao } from '../componentes/ui/CabecalhoPagina';
import ModalTransferirVeiculo from '../componentes/ModalTransferirVeiculo';
import ModalHistoricoVeiculo from '../componentes/ModalHistoricoVeiculo';
import { apiFetch, API_URL } from '../utils/api';

// Todos os veículos cadastrados com o dono de cada um. A equipe transfere o carro
// para outro cliente (venda) e consulta o histórico completo, de todos os donos.
export default function GestaoVeiculos({ abrirAlerta }) {
  const [veiculos, setVeiculos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [buscaDigitada, setBuscaDigitada] = useState('');
  const [busca, setBusca] = useState('');
  const [transferindo, setTransferindo] = useState(null);
  const [vendoHistorico, setVendoHistorico] = useState(null);

  // Espera a pessoa parar de digitar antes de buscar
  useEffect(() => {
    const t = setTimeout(() => setBusca(buscaDigitada.trim()), 350);
    return () => clearTimeout(t);
  }, [buscaDigitada]);

  const buscarVeiculos = async () => {
    setCarregando(true);
    try {
      const res = await apiFetch(`${API_URL}/api/veiculos${busca ? `?busca=${encodeURIComponent(busca)}` : ''}`);
      const json = await res.json().catch(() => []);
      if (res.ok) setVeiculos(json);
      else abrirAlerta('Atenção', json.erro || 'Não foi possível carregar os veículos.', () => {}, 'erro');
    } catch {
      abrirAlerta('Erro', 'Falha ao conectar com o servidor.', () => {}, 'erro');
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    buscarVeiculos();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- busca de novo quando o termo muda
  }, [busca]);

  const botoes = (v) => (
    <span className="flex shrink-0 items-center gap-1">
      <button onClick={() => setVendoHistorico(v.id)} className="fw-btn-fantasma h-9 px-2.5 text-sm" title="Donos e lavagens deste carro">
        <History size={16} /><span className="hidden sm:inline">Histórico</span>
      </button>
      <button onClick={() => setTransferindo(v)} className="fw-btn-contorno h-9 px-3 text-sm" title="Carro vendido para outro cliente">
        <ArrowRightLeft size={15} /> Transferir
      </button>
    </span>
  );

  return (
    <div>
      <CabecalhoPagina
        titulo="Veículos"
        subtitulo="Todos os carros cadastrados e a quem pertencem. Se um cliente vendeu o carro para outro cliente, transfira: as lavagens antigas continuam no histórico do veículo."
      />

      <Secao
        titulo={carregando ? 'Veículos' : `${veiculos.length} ${veiculos.length === 1 ? 'veículo' : 'veículos'}${veiculos.length >= 300 ? ' (refine a busca)' : ''}`}
        icone={Car}
        semPadding
        acoes={
          <div className="relative w-full sm:w-80">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-400" />
            <input className="fw-input pl-10" placeholder="Placa, modelo ou dono" value={buscaDigitada} onChange={(e) => setBuscaDigitada(e.target.value)} aria-label="Buscar veículo" />
          </div>
        }
      >
        {carregando ? (
          <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-tinta-100" />)}</div>
        ) : veiculos.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-tinta-500">{busca ? 'Nenhum veículo encontrado com essa busca.' : 'Nenhum veículo cadastrado ainda.'}</p>
        ) : (
          <>
            {/* Celular */}
            <ul className="divide-y divide-tinta-100 md:hidden">
              {veiculos.map((v) => (
                <li key={v.id} className="px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tinta-100 text-tinta-500"><Car size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-tinta-900">{v.marca} {v.modelo}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tinta-500">
                        <span className="fw-placa">{v.placa}</span> {v.cor} · {v.porte}
                      </div>
                      <p className="mt-1.5 flex items-center gap-1.5 text-sm text-tinta-700">
                        <User size={14} className="text-tinta-400" /> <span className="truncate">{v.cliente_nome}</span>
                        {!Number(v.cliente_ativo) && <span className="rounded-full bg-tinta-100 px-2 py-0.5 text-[10px] font-semibold text-tinta-500">inativo</span>}
                      </p>
                      <p className="text-xs text-tinta-400">
                        {v.lavagens} {Number(v.lavagens) === 1 ? 'lavagem' : 'lavagens'}
                        {Number(v.transferencias) > 0 && ` · ${v.transferencias} ${Number(v.transferencias) === 1 ? 'transferência' : 'transferências'}`}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end">{botoes(v)}</div>
                </li>
              ))}
            </ul>

            {/* Computador */}
            <div className="hidden overflow-x-auto md:block">
              <table className="fw-tabela">
                <thead>
                  <tr><th>Veículo</th><th>Dono</th><th>Lavagens</th><th /></tr>
                </thead>
                <tbody>
                  {veiculos.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <p className="whitespace-nowrap font-semibold text-tinta-900">{v.marca} {v.modelo}</p>
                        <div className="mt-1 flex items-center gap-2 text-xs text-tinta-500"><span className="fw-placa">{v.placa}</span> {v.cor} · {v.porte}</div>
                      </td>
                      <td>
                        <p className="font-medium text-tinta-900">
                          {v.cliente_nome}
                          {!Number(v.cliente_ativo) && <span className="ml-2 rounded-full bg-tinta-100 px-2 py-0.5 text-[10px] font-semibold text-tinta-500">inativo</span>}
                        </p>
                        {v.cliente_telefone && <p className="text-xs text-tinta-500">{v.cliente_telefone}</p>}
                      </td>
                      <td className="whitespace-nowrap text-sm">
                        {v.lavagens}
                        {Number(v.transferencias) > 0 && (
                          <p className="text-[11px] text-tinta-400">{v.transferencias} {Number(v.transferencias) === 1 ? 'transferência' : 'transferências'}</p>
                        )}
                      </td>
                      <td className="text-right">{botoes(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Secao>

      {transferindo && (
        <ModalTransferirVeiculo
          veiculo={transferindo}
          abrirAlerta={abrirAlerta}
          aoFechar={() => setTransferindo(null)}
          aoTransferir={buscarVeiculos}
        />
      )}
      {vendoHistorico && <ModalHistoricoVeiculo veiculoId={vendoHistorico} aoFechar={() => setVendoHistorico(null)} />}
    </div>
  );
}
