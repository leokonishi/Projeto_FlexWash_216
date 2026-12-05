import React, { useState, useEffect } from 'react';
import { apiFetch, API_URL } from '../utils/api';
import { Search, UserPlus, Users, Trash2, Check, Loader2, Wrench, Edit2, UserCog, RotateCcw, KeyRound } from 'lucide-react';
import CabecalhoPagina, { Secao } from '../componentes/ui/CabecalhoPagina';
import { aplicarMascaraCPF, aplicarMascaraTelefone, aplicarMascaraEmail, validarContato, senhaValida, REGRA_SENHA } from '../utils/mascaras';

const MASCARAS = { cpf: aplicarMascaraCPF, telefone: aplicarMascaraTelefone, email: aplicarMascaraEmail };

// Os textos são gravados no banco como estão: não mudar a grafia sem migrar os dados
const FUNCOES_DISPONIVEIS = [
  'Lavagem Geral',
  'Polimento / Estetica',
  'Higienizacao Interna',
  'Lavagem de Motor',
  'Motorista (Leva e Traz)',
  'Atendimento / Patio'
];

// Só para exibir com acento (o valor salvo continua o de cima)
const ROTULO_FUNCAO = {
  'Polimento / Estetica': 'Polimento / Estética',
  'Higienizacao Interna': 'Higienização Interna',
  'Atendimento / Patio': 'Atendimento / Pátio'
};
const rotuloFuncao = (f) => ROTULO_FUNCAO[f] || f;

export default function GestaoFuncionarios({ abrirAlerta }) {
  // Avisos no modal do painel. Sucesso vira aviso que some sozinho; o resto é uma mensagem com um botão OK
  const avisar = (titulo, mensagem, tipo = titulo === 'Sucesso' ? 'sucesso' : 'info') => {
    abrirAlerta?.(titulo, mensagem, () => {}, tipo === 'perigo' ? 'erro' : tipo);
  };

  // Mesma porta padrão do backend/server.js (8080) usada nas demais telas

  const [funcionarios, setFuncionarios] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [verInativos, setVerInativos] = useState(false); // aba "Inativos": quem saiu, mas tem histórico
  const [enviando, setEnviando] = useState(false);

  const [filtroNomeCpf, setFiltroNomeCpf] = useState('');
  const [filtroFuncao, setFiltroFuncao] = useState('');

  const FORM_VAZIO = { cpf: '', nome: '', email: '', telefone: '', funcoes: [], senha: '' };
  const [formulario, setFormulario] = useState(FORM_VAZIO);
  const [editandoId, setEditandoId] = useState(null); // null = cadastro novo
  const editando = editandoId !== null;

  const iniciarEdicao = (func) => {
    const listaFuncoes = Array.isArray(func.funcoes)
      ? func.funcoes
      : String(func.funcoes || '').split(',').map((f) => f.trim()).filter(Boolean);
    setEditandoId(func.id);
    setFormulario({
      cpf: aplicarMascaraCPF(func.cpf || ''),
      nome: func.nome || '',
      email: func.email || '',
      telefone: aplicarMascaraTelefone(func.telefone || ''),
      funcoes: listaFuncoes,
      senha: ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelarEdicao = () => {
    setEditandoId(null);
    setFormulario(FORM_VAZIO);
  };

  useEffect(() => {
    async function buscarFuncionarios() {
      setCarregando(true);
      try {
        const resposta = await apiFetch(`${API_URL}/api/funcionarios${verInativos ? '?inativos=1' : ''}`);

        const contentType = resposta.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          throw new Error('Resposta invalida do servidor');
        }

        const json = await resposta.json();
        if (!resposta.ok) throw new Error(json.mensagem || 'Erro ao buscar funcionarios');
        
        setFuncionarios(json.dados || []);
      } catch (erro) {
        console.error('Erro ao buscar funcionarios no backend:', erro.message);
        setFuncionarios([]);
      } finally {
        setCarregando(false);
      }
    }
    buscarFuncionarios();
  }, [verInativos]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    const mascara = MASCARAS[name];
    setFormulario((prev) => ({ ...prev, [name]: mascara ? mascara(value) : value }));
  };

  const toggleFuncao = (funcaoNome) => {
    setFormulario((prev) => {
      const jaPossui = prev.funcoes.includes(funcaoNome);
      if (jaPossui) {
        return { ...prev, funcoes: prev.funcoes.filter((f) => f !== funcaoNome) };
      } else {
        return { ...prev, funcoes: [...prev.funcoes, funcaoNome] };
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (formulario.funcoes.length === 0) {
      avisar('Atenção', 'Selecione pelo menos uma função para o funcionário.');
      return;
    }

    // CPF de quem já existia só é conferido se for alterado
    const original = editando ? funcionarios.find((f) => f.id === editandoId) : null;
    const cpfMudou = !original || aplicarMascaraCPF(original.cpf || '') !== formulario.cpf;
    const erroContato = validarContato(formulario, { telefoneObrigatorio: true, emailObrigatorio: true, validarCpf: cpfMudou });
    if (erroContato) {
      avisar('Atenção', erroContato);
      return;
    }

    if ((!editando || formulario.senha) && !senhaValida(formulario.senha)) {
      avisar('Atenção', `Senha fraca. ${REGRA_SENHA}`);
      return;
    }

    setEnviando(true);

    try {
      const resposta = await apiFetch(editando ? `${API_URL}/api/funcionarios/${editandoId}` : `${API_URL}/api/funcionarios`, {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formulario)
      });

      const contentType = resposta.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error(
          `Erro ${resposta.status}: O servidor nao respondeu em JSON. Verifique se o backend esta rodando e foi reiniciado.`
        );
      }

      const json = await resposta.json();
      if (!resposta.ok) throw new Error(json.mensagem || 'Erro ao salvar funcionario');

      if (editando) {
        setFuncionarios((prev) => prev.map((f) => (f.id === editandoId ? { ...f, ...json.dados } : f)));
        avisar('Sucesso', 'Funcionário atualizado com sucesso!');
      } else {
        setFuncionarios((prev) => [...prev, json.dados]);
        avisar('Sucesso', 'Funcionário cadastrado com sucesso!');
      }
      setEditandoId(null);
      setFormulario(FORM_VAZIO);
    } catch (erro) {
      avisar('Erro', erro.message, 'perigo');
    } finally {
      setEnviando(false);
    }
  };

  const excluirNoServidor = async (id) => {
    try {
      const resposta = await apiFetch(`${API_URL}/api/funcionarios/${id}`, {
        method: 'DELETE'
      });

      const json = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(json.mensagem || 'Erro ao excluir no servidor');

      setFuncionarios((prev) => prev.filter((item) => item.id !== id));
      if (editandoId === id) cancelarEdicao();
      avisar('Sucesso', json.mensagem || 'Funcionário removido.');
    } catch (erro) {
      avisar('Não foi possível remover', erro.message, 'perigo');
    }
  };

  const reativarNoServidor = async (id) => {
    try {
      const resposta = await apiFetch(`${API_URL}/api/funcionarios/${id}/reativar`, { method: 'POST' });
      const json = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(json.mensagem || 'Erro ao reativar.');
      setFuncionarios((prev) => prev.filter((item) => item.id !== id));
      avisar('Sucesso', json.mensagem || 'Funcionário reativado.');
    } catch (erro) {
      avisar('Não foi possível reativar', erro.message, 'perigo');
    }
  };

  // Resetar senha: o backend gera uma senha provisória, mostrada só agora para o administrador
  // passar ao funcionário. No próximo login ele é obrigado a criar uma senha própria.
  const resetarNoServidor = async (id, nome) => {
    try {
      const resposta = await apiFetch(`${API_URL}/api/funcionarios/${id}/resetar-senha`, { method: 'POST' });
      const json = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(json.mensagem || 'Erro ao resetar a senha.');
      setFuncionarios((prev) => prev.map((f) => (f.id === id ? { ...f, senha_provisoria: true } : f)));
      const provisoria = json.senha_provisoria;
      navigator.clipboard?.writeText(provisoria).catch(() => {});
      abrirAlerta?.(
        'Senha provisória gerada',
        <>
          Passe esta senha para {nome}. Ela aparece só agora (já foi copiada):
          <span className="my-3 block select-all rounded-xl bg-tinta-100 px-3 py-2.5 font-mono text-lg font-bold tracking-wider text-tinta-950">{provisoria}</span>
          No próximo login, {nome.split(' ')[0]} vai ter que criar uma senha própria. A senha antiga já não funciona.
        </>,
        () => {},
        'info'
      );
    } catch (erro) {
      avisar('Não foi possível resetar a senha', erro.message, 'perigo');
    }
  };

  const handleResetarSenha = (id, nome) => {
    abrirAlerta?.('Resetar senha', `Gerar uma senha provisória para ${nome}? A senha atual dele para de funcionar na hora e, no próximo login, ele cria uma senha nova.`, () => resetarNoServidor(id, nome), 'aviso');
  };

  const handleReativar = (id, nome) => {
    abrirAlerta?.('Reativar funcionário', `${nome} volta para a equipe e pode entrar no sistema de novo, com a mesma senha.`, () => reativarNoServidor(id), 'aviso');
  };

  const handleExcluir = (id, nome) => {
    abrirAlerta?.('Remover funcionário', `Deseja remover ${nome}? Ele perde o acesso ao sistema na hora. Se já trabalhou em algum serviço, o cadastro fica inativo (o nome continua no histórico e nas comissões, e dá para reativar na aba "Inativos"). Se nunca trabalhou, o cadastro é apagado.`, () => excluirNoServidor(id), 'perigo');
  };

  const funcionariosFiltrados = funcionarios.filter((f) => {
    const listaFuncoesTexto = Array.isArray(f.funcoes) ? f.funcoes.join(' ') : String(f.funcoes || '');
    const buscaNomeCpf =
      f.nome.toLowerCase().includes(filtroNomeCpf.toLowerCase()) ||
      f.cpf.includes(filtroNomeCpf);
    const buscaFuncao = listaFuncoesTexto.toLowerCase().includes(filtroFuncao.toLowerCase());
    return buscaNomeCpf && buscaFuncao;
  });

  const campo = (name, rotulo, props = {}) => (
    <div>
      <label htmlFor={`gf-${name}`} className="fw-label">{rotulo}</label>
      <input id={`gf-${name}`} name={name} className="fw-input" value={formulario[name]} onChange={handleInputChange} required {...props} />
    </div>
  );


  // Funções do funcionário: coluna própria; no celular, embaixo do nome
  const chipsFuncoes = (lista) => lista.map((fn, idx) => (
    <span key={idx} className="rounded-md bg-tinta-100 px-2 py-0.5 text-xs font-medium text-tinta-700">{rotuloFuncao(fn)}</span>
  ));
  return (
    <div className="mx-auto max-w-7xl">
      <CabecalhoPagina
        titulo="Funcionários"
        subtitulo="Cadastre a equipe e as funções de cada um. As comissões são calculadas por serviço executado."
      />

      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Secao
          titulo={editando ? 'Editar funcionário' : 'Novo funcionário'}
          icone={editando ? UserCog : UserPlus}
          className="self-start"
          acoes={editando && <button type="button" onClick={cancelarEdicao} className="text-sm font-semibold text-tinta-500 hover:text-tinta-800">Cancelar</button>}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {campo('nome', 'Nome completo', { type: 'text', placeholder: 'Ex: Marcos Souza' })}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              {campo('cpf', 'CPF', { type: 'text', placeholder: '000.000.000-00', inputMode: 'numeric' })}
              {campo('telefone', 'Telefone', { type: 'text', placeholder: '(11) 99999-9999', inputMode: 'tel' })}
            </div>
            {campo('email', 'E-mail', { type: 'email', placeholder: 'marcos@flexwash.com' })}

            <div>
              <span className="fw-label">Funções <span className="font-normal text-tinta-400">(uma ou mais)</span></span>
              <div className="flex flex-wrap gap-2">
                {FUNCOES_DISPONIVEIS.map((funcao) => {
                  const selecionado = formulario.funcoes.includes(funcao);
                  return (
                    <button
                      type="button"
                      key={funcao}
                      onClick={() => toggleFuncao(funcao)}
                      aria-pressed={selecionado}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                        selecionado ? 'border-marca-500 bg-marca-50 text-marca-800' : 'border-tinta-200 bg-white text-tinta-600 hover:border-marca-300'
                      }`}
                    >
                      {selecionado && <Check size={14} className="text-marca-600" />}
                      {rotuloFuncao(funcao)}
                    </button>
                  );
                })}
              </div>
            </div>

            {editando
              ? campo('senha', 'Nova senha provisória (opcional)', { type: 'password', placeholder: 'Deixe em branco para manter a atual', autoComplete: 'new-password', required: false, minLength: 8 })
              : campo('senha', 'Senha provisória', { type: 'password', placeholder: REGRA_SENHA, autoComplete: 'new-password', minLength: 8 })}
            <p className="-mt-2 text-xs text-tinta-500">
              {editando && !formulario.senha
                ? 'Ou use o botão de chave na lista para gerar uma senha provisória.'
                : 'No primeiro login, o funcionário é obrigado a trocar por uma senha só dele.'}
            </p>

            <button type="submit" className="fw-btn-primario w-full" disabled={enviando}>
              {enviando ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />}
              {enviando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Cadastrar funcionário'}
            </button>
          </form>
        </Secao>

        <Secao
          titulo={verInativos ? 'Funcionários inativos' : 'Equipe'}
          icone={Users}
          acoes={
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg bg-tinta-100 p-0.5 text-xs font-semibold" role="group" aria-label="Mostrar funcionários">
                {[['Ativos', false], ['Inativos', true]].map(([rotulo, valor]) => (
                  <button key={rotulo} type="button" onClick={() => { setVerInativos(valor); cancelarEdicao(); }} aria-pressed={verInativos === valor}
                    className={`rounded-md px-2.5 py-1 transition-colors ${verInativos === valor ? 'bg-white text-tinta-900 shadow-sm' : 'text-tinta-500 hover:text-tinta-800'}`}>
                    {rotulo}
                  </button>
                ))}
              </div>
              {!carregando && <span className="rounded-full bg-marca-50 px-2.5 py-1 text-xs font-bold text-marca-700">{funcionariosFiltrados.length}</span>}
            </div>
          }
          semPadding
        >
          <div className="grid gap-3 border-b border-tinta-100 p-4 sm:grid-cols-2 sm:px-5">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-400" />
              <input className="fw-input pl-10" type="text" placeholder="Buscar por nome ou CPF" value={filtroNomeCpf} onChange={(e) => setFiltroNomeCpf(e.target.value)} aria-label="Buscar por nome ou CPF" />
            </div>
            <div className="relative">
              <Wrench size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-400" />
              <input className="fw-input pl-10" type="text" placeholder="Filtrar por função" value={filtroFuncao} onChange={(e) => setFiltroFuncao(e.target.value)} aria-label="Filtrar por função" />
            </div>
          </div>

          {carregando ? (
            <div className="space-y-3 p-5">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-xl bg-tinta-100" />)}</div>
          ) : funcionariosFiltrados.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-tinta-500">{verInativos ? 'Nenhum funcionário inativo.' : 'Nenhum funcionário encontrado.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="fw-tabela">
                <thead>
                  <tr>
                    <th>Funcionário</th>
                    <th className="hidden sm:table-cell">Contato</th>
                    <th className="hidden sm:table-cell">Funções</th>
                    <th className={verInativos ? 'hidden' : 'hidden 2xl:table-cell'}>Comissão</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {funcionariosFiltrados.map((func) => {
                    const listaFuncoes = Array.isArray(func.funcoes)
                      ? func.funcoes
                      : String(func.funcoes || '').split(',').map((f) => f.trim()).filter(Boolean);

                    return (
                      <tr key={func.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-tinta-950 text-xs font-bold text-ouro-300 sm:grid xl:hidden 2xl:grid">
                              {func.nome.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="min-w-28 font-semibold text-tinta-900">{func.nome}</p>
                              <p className="whitespace-nowrap text-xs text-tinta-500">{func.cpf}</p><p className="whitespace-nowrap text-xs text-tinta-500 sm:hidden">{func.telefone}</p>
                              <div className="mt-1.5 flex flex-wrap gap-1 sm:hidden">{chipsFuncoes(listaFuncoes)}</div>
                              {!verInativos && func.senha_provisoria && (
                                <p className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-ouro-50 px-1.5 py-0.5 text-[11px] font-semibold text-ouro-700" title="Ainda não trocou a senha provisória">
                                  <KeyRound size={11} /> Senha provisória
                                </p>
                              )}
                              {verInativos && func.inativado_em && (
                                <p className="whitespace-nowrap text-xs font-medium text-ouro-600">Inativo desde {new Date(func.inativado_em).toLocaleDateString('pt-BR')}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="hidden sm:table-cell">
                          <p className="whitespace-nowrap font-medium text-tinta-800">{func.telefone}</p>
                          <p className="text-xs text-tinta-500">{func.email}</p>
                        </td>
                        <td className="hidden sm:table-cell">
                          <div className="flex max-w-xs flex-wrap gap-1">{chipsFuncoes(listaFuncoes)}</div>
                        </td>
                        <td className={verInativos ? 'hidden' : 'hidden 2xl:table-cell'}>
                          <span className="whitespace-nowrap rounded-full bg-ouro-50 px-2.5 py-1 text-xs font-semibold text-ouro-700 ring-1 ring-inset ring-ouro-200">Por serviço</span>
                        </td>
                        <td className="text-right">
                          {verInativos ? (
                            <button type="button" onClick={() => handleReativar(func.id, func.nome)} className="fw-btn-contorno whitespace-nowrap px-3 py-1.5 text-xs" aria-label={`Reativar ${func.nome}`}>
                              <RotateCcw size={14} /> Reativar
                            </button>
                          ) : (
                          <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => iniciarEdicao(func)} className="grid size-9 place-items-center rounded-lg text-tinta-400 hover:bg-tinta-100 hover:text-tinta-800" title="Editar" aria-label={`Editar ${func.nome}`}>
                            <Edit2 size={16} />
                          </button>
                          <button type="button" onClick={() => handleResetarSenha(func.id, func.nome)} className="grid size-9 place-items-center rounded-lg text-tinta-400 hover:bg-tinta-100 hover:text-tinta-800" title="Resetar senha" aria-label={`Resetar a senha de ${func.nome}`}>
                            <KeyRound size={16} />
                          </button>
                          <button type="button" className="fw-btn-perigo" onClick={() => handleExcluir(func.id, func.nome)} title="Remover" aria-label={`Remover ${func.nome}`}>
                            <Trash2 size={16} />
                          </button>
                          </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Secao>
      </div>
    </div>
  );
}
