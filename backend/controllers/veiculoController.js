const db = require('../bd');
const { estornarCuponsSeVazio } = require('../services/promocoes');
const { ErroNegocio } = require('../services/erros');
const { transferirVeiculo, validarId } = require('../services/transferencias');

const normalizarPlaca = (placa) => String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Dono atual de uma placa (para avisar a equipe quando a placa já existe)
async function donoDaPlaca(placa) {
    const [[dono]] = await db.execute(
        `SELECT v.id AS veiculo_id, v.marca, v.modelo, v.placa, c.id AS cliente_id, c.nome AS cliente_nome, c.ativo AS cliente_ativo
           FROM veiculos v JOIN clientes c ON c.id = v.cliente_id
          WHERE v.placa = ?`,
        [normalizarPlaca(placa)]
    );
    return dono || null;
}

exports.adicionarVeiculo = async (req, res) => {
    const { cliente_id } = req.params;
    const { marca, modelo, placa, cor, porte } = req.body;
  
    if (!marca || !modelo || !placa || !cor || !porte) {
        return res.status(400).json({ erro: 'Todos os campos do veículo são obrigatórios.' });
    }
  
    try {
        const query = 'INSERT INTO veiculos (cliente_id, marca, modelo, placa, cor, porte) VALUES (?, ?, ?, ?, ?, ?)';
        const [resultado] = await db.execute(query, [cliente_id, marca, modelo, normalizarPlaca(placa), cor, porte]);
   
        res.status(201).json({ mensagem: 'Veículo atrelado com sucesso!', veiculoId: resultado.insertId });
    } catch (erro) {
        if (erro.code === 'ER_DUP_ENTRY') {
            // Mostra para a equipe de quem é o carro: se foi vendido, dá para transferir
            const dono = await donoDaPlaca(placa).catch(() => null);
            if (dono) {
                const mesmoCliente = String(dono.cliente_id) === String(cliente_id);
                return res.status(409).json({
                    erro: mesmoCliente
                        ? `Esta placa já está na frota deste cliente (${dono.marca} ${dono.modelo}).`
                        : `Esta placa já está cadastrada no ${dono.marca} ${dono.modelo} de ${dono.cliente_nome}.`,
                    dono: mesmoCliente ? undefined : dono
                });
            }
            return res.status(409).json({ erro: 'Esta placa já está cadastrada no sistema.' });
        }
        console.error('Erro ao cadastrar veículo:', erro);
        res.status(500).json({ erro: 'Erro ao cadastrar veículo.' });
    }
};

exports.listarVeiculosDoCliente = async (req, res) => {
    const { cliente_id } = req.params;
    try {
        const query = 'SELECT * FROM veiculos WHERE cliente_id = ? ORDER BY created_at DESC';
        const [veiculos] = await db.execute(query, [cliente_id]);
        res.status(200).json(veiculos);
    } catch (erro) {
        res.status(500).json({ erro: 'Erro ao buscar a frota.' });
    }
};

const PORTES = ['Pequeno', 'Médio', 'Grande'];
const STATUS_ATIVOS = ['Agendado', 'Aguardando', 'Em Andamento'];

// EDITAR VEÍCULO (PUT /api/veiculos/:veiculo_id) - equipe
exports.atualizarVeiculo = async (req, res) => {
    const { veiculo_id } = req.params;
    const texto = (v) => (typeof v === 'string' ? v.trim() : '');
    const marca = texto(req.body.marca);
    const modelo = texto(req.body.modelo);
    const placa = texto(req.body.placa).toUpperCase();
    const cor = texto(req.body.cor);
    const porte = texto(req.body.porte);

    if (!marca || !modelo || !placa || !cor || !porte) {
        return res.status(400).json({ erro: 'Todos os campos do veículo são obrigatórios.' });
    }
    if (!PORTES.includes(porte)) {
        return res.status(400).json({ erro: 'Porte inválido. Use Pequeno, Médio ou Grande.' });
    }

    try {
        const [resultado] = await db.execute(
            'UPDATE veiculos SET marca = ?, modelo = ?, placa = ?, cor = ?, porte = ? WHERE id = ?',
            [marca, modelo, placa, cor, porte, veiculo_id]
        );
        if (resultado.affectedRows === 0) {
            return res.status(404).json({ erro: 'Veículo não encontrado.' });
        }
        res.status(200).json({ mensagem: 'Veículo atualizado com sucesso.' });
    } catch (erro) {
        if (erro.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ erro: 'Esta placa já está cadastrada em outro veículo.' });
        }
        console.error('Erro ao atualizar veículo:', erro);
        res.status(500).json({ erro: 'Erro ao atualizar o veículo.' });
    }
};

// EXCLUIR VEÍCULO (DELETE /api/veiculos/:veiculo_id)
// - Com serviço agendado ou no pátio: bloqueia.
// - Com histórico: só o administrador apaga, e só com ?incluirHistorico=1 (2ª confirmação no painel).
exports.removerVeiculo = async (req, res) => {
    const { veiculo_id } = req.params;
    const incluirHistorico = req.query.incluirHistorico === '1' || req.query.incluirHistorico === 'true';
    const ehAdmin = req.usuarioLogado?.perfil === 'administrador';
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [[veiculo]] = await conn.execute('SELECT id, modelo, placa FROM veiculos WHERE id = ? FOR UPDATE', [veiculo_id]);
        if (!veiculo) {
            await conn.rollback();
            return res.status(404).json({ erro: 'Veículo não encontrado.' });
        }

        const [[ativos]] = await conn.execute(
            `SELECT COUNT(*) AS total FROM execucoes WHERE veiculo_id = ? AND status IN (${STATUS_ATIVOS.map(() => '?').join(', ')})`,
            [veiculo_id, ...STATUS_ATIVOS]
        );
        if (Number(ativos.total) > 0) {
            await conn.rollback();
            return res.status(409).json({ erro: `O ${veiculo.modelo} (${veiculo.placa}) tem serviço agendado ou no pátio. Finalize ou cancele antes de remover.` });
        }

        const [[historico]] = await conn.execute('SELECT COUNT(*) AS total FROM execucoes WHERE veiculo_id = ?', [veiculo_id]);
        const totalHistorico = Number(historico.total);
        if (totalHistorico > 0) {
            if (!ehAdmin) {
                await conn.rollback();
                return res.status(409).json({ erro: 'Este veículo tem lavagens no histórico. Só o administrador pode removê-lo.' });
            }
            if (!incluirHistorico) {
                await conn.rollback();
                return res.status(409).json({
                    precisaConfirmarHistorico: true,
                    historico: totalHistorico,
                    erro: `Este veículo tem ${totalHistorico} lavagem(ns) no histórico.`
                });
            }
            const [agendamentos] = await conn.execute(
                'SELECT DISTINCT agendamento_id FROM execucoes WHERE veiculo_id = ? AND agendamento_id IS NOT NULL',
                [veiculo_id]
            );
            await conn.execute('DELETE FROM execucoes WHERE veiculo_id = ?', [veiculo_id]);
            for (const { agendamento_id } of agendamentos) await estornarCuponsSeVazio(conn, agendamento_id);
        }

        await conn.execute('DELETE FROM veiculos WHERE id = ?', [veiculo_id]);
        await conn.commit();
        res.status(200).json({ mensagem: 'Veículo removido com sucesso.' });
    } catch (erro) {
        await conn.rollback().catch(() => {});
        if (erro.code === 'ER_ROW_IS_REFERENCED_2' || erro.code === 'ER_ROW_IS_REFERENCED') {
            return res.status(409).json({ erro: 'Este veículo ainda tem registros ligados a ele e não pode ser removido.' });
        }
        console.error('Erro ao remover veículo:', erro);
        res.status(500).json({ erro: 'Erro ao remover veículo.' });
    } finally {
        conn.release();
    }
};

// TODOS OS VEÍCULOS COM O DONO (GET /api/veiculos?busca=) - equipe
// busca: placa, modelo, marca ou nome do dono
exports.listarTodos = async (req, res) => {
    const busca = typeof req.query.busca === 'string' ? req.query.busca.trim().slice(0, 60) : '';
    const condicoes = ["v.placa NOT LIKE '#%'"]; // placas apagadas (LGPD) não aparecem
    const valores = [];
    if (busca) {
        condicoes.push('(v.placa LIKE ? OR v.modelo LIKE ? OR v.marca LIKE ? OR c.nome LIKE ?)');
        valores.push(`%${normalizarPlaca(busca) || busca}%`, `%${busca}%`, `%${busca}%`, `%${busca}%`);
    }
    try {
        const [veiculos] = await db.execute(
            `SELECT v.id, v.marca, v.modelo, v.placa, v.cor, v.porte,
                    DATE_FORMAT(v.created_at, '%Y-%m-%d') AS cadastrado_em,
                    c.id AS cliente_id, c.nome AS cliente_nome, c.telefone AS cliente_telefone, c.ativo AS cliente_ativo,
                    (SELECT COUNT(*) FROM execucoes e WHERE e.veiculo_id = v.id AND e.status = 'Finalizado') AS lavagens,
                    (SELECT COUNT(*) FROM veiculos_transferencias t WHERE t.veiculo_id = v.id) AS transferencias
               FROM veiculos v
               JOIN clientes c ON c.id = v.cliente_id
              WHERE ${condicoes.join(' AND ')}
              ORDER BY v.placa ASC
              LIMIT 300`,
            valores
        );
        res.status(200).json(veiculos);
    } catch (erro) {
        console.error('Erro ao listar veículos:', erro);
        res.status(500).json({ erro: 'Erro ao buscar os veículos.' });
    }
};

// HISTÓRICO COMPLETO DO VEÍCULO (GET /api/veiculos/:veiculo_id/historico) - equipe
// Donos (cadastro + transferências) e todas as lavagens, de todos os donos.
exports.historicoDoVeiculo = async (req, res) => {
    try {
        const veiculoId = validarId(req.params.veiculo_id, 'Veículo');
        const [[veiculo]] = await db.execute(
            `SELECT v.id, v.marca, v.modelo, v.placa, v.cor, v.porte,
                    DATE_FORMAT(v.created_at, '%Y-%m-%d') AS cadastrado_em,
                    c.id AS cliente_id, c.nome AS cliente_nome
               FROM veiculos v JOIN clientes c ON c.id = v.cliente_id WHERE v.id = ?`,
            [veiculoId]
        );
        if (!veiculo) return res.status(404).json({ erro: 'Veículo não encontrado.' });

        const [transferencias] = await db.execute(
            `SELECT t.id, DATE_FORMAT(t.criado_em - INTERVAL 3 HOUR, '%Y-%m-%d %H:%i') AS quando, t.observacao,
                    t.cliente_origem_id, o.nome AS origem_nome,
                    t.cliente_destino_id, d.nome AS destino_nome,
                    f.nome AS feito_por
               FROM veiculos_transferencias t
               LEFT JOIN clientes o ON o.id = t.cliente_origem_id
               LEFT JOIN clientes d ON d.id = t.cliente_destino_id
               LEFT JOIN funcionarios f ON f.id = t.funcionario_id
              WHERE t.veiculo_id = ?
              ORDER BY t.criado_em ASC, t.id ASC`,
            [veiculoId]
        );

        const [servicos] = await db.execute(
            `SELECT e.id, e.status, e.valor_total,
                    DATE_FORMAT(COALESCE(e.finalizado_em - INTERVAL 3 HOUR, e.data_agendamento, e.criado_em - INTERVAL 3 HOUR), '%Y-%m-%d') AS dia,
                    c.id AS cliente_id, c.nome AS cliente_nome, p.nome AS pacote_nome,
                    (SELECT GROUP_CONCAT(ex.nome SEPARATOR ', ') FROM execucao_extras eex JOIN servicos_extras ex ON eex.extra_id = ex.id WHERE eex.execucao_id = e.id) AS servicos_extras,
                    (SELECT GROUP_CONCAT(f.nome SEPARATOR ', ') FROM execucao_funcionarios ef JOIN funcionarios f ON ef.funcionario_id = f.id WHERE ef.execucao_id = e.id) AS responsaveis,
                    dv.resposta AS devolucao, dv.estrelas, dv.comentario
               FROM execucoes e
               JOIN clientes c ON c.id = e.cliente_id
               LEFT JOIN pacotes p ON p.id = e.pacote_id
               LEFT JOIN devolucoes dv ON dv.execucao_id = e.id
              WHERE e.veiculo_id = ? AND e.status <> 'Cancelado'
              ORDER BY dia DESC, e.id DESC`,
            [veiculoId]
        );

        // Donos, do primeiro ao atual. Sem transferência, o dono de sempre é o atual.
        const donos = [];
        if (transferencias.length === 0) {
            donos.push({ cliente_id: veiculo.cliente_id, nome: veiculo.cliente_nome, desde: veiculo.cadastrado_em, ate: null });
        } else {
            const primeira = transferencias[0];
            donos.push({ cliente_id: primeira.cliente_origem_id, nome: primeira.origem_nome || 'Cliente excluído', desde: veiculo.cadastrado_em, ate: primeira.quando.slice(0, 10) });
            transferencias.forEach((t, i) => {
                const proxima = transferencias[i + 1];
                donos.push({ cliente_id: t.cliente_destino_id, nome: t.destino_nome || 'Cliente excluído', desde: t.quando.slice(0, 10), ate: proxima ? proxima.quando.slice(0, 10) : null });
            });
        }

        const ehAdmin = req.usuarioLogado?.perfil === 'administrador';
        res.status(200).json({
            veiculo,
            donos,
            transferencias,
            // Valores em dinheiro só para o administrador (igual ao Histórico)
            servicos: ehAdmin ? servicos : servicos.map(({ valor_total, ...resto }) => resto)
        });
    } catch (erro) {
        if (erro instanceof ErroNegocio) return res.status(erro.status).json({ erro: erro.message });
        console.error('Erro ao buscar o histórico do veículo:', erro);
        res.status(500).json({ erro: 'Erro ao buscar o histórico do veículo.' });
    }
};

// TRANSFERIR PARA OUTRO CLIENTE (POST /api/veiculos/:veiculo_id/transferir) - equipe
// Corpo: { cliente_id, observacao? }. As lavagens antigas continuam no veículo.
exports.transferir = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const resultado = await transferirVeiculo(conn, {
            veiculoId: req.params.veiculo_id,
            clienteDestinoId: req.body?.cliente_id,
            observacao: req.body?.observacao,
            funcionarioId: req.usuarioLogado?.id
        });
        await conn.commit();
        const quem = req.usuarioLogado || {};
        console.log(`[auditoria] Veículo #${resultado.veiculo.id} (${resultado.veiculo.placa}) transferido de ${resultado.origem.nome} (id ${resultado.origem.id}) para ${resultado.destino.nome} (id ${resultado.destino.id}) por ${quem.nome || quem.email} (id ${quem.id}).`);
        res.status(200).json({
            mensagem: `${resultado.veiculo.marca} ${resultado.veiculo.modelo} (${resultado.veiculo.placa}) agora é de ${resultado.destino.nome}. O histórico de lavagens foi mantido.`,
            ...resultado
        });
    } catch (erro) {
        await conn.rollback().catch(() => {});
        if (erro instanceof ErroNegocio) return res.status(erro.status).json({ erro: erro.message });
        console.error('Erro ao transferir veículo:', erro);
        res.status(500).json({ erro: 'Erro ao transferir o veículo.' });
    } finally {
        conn.release();
    }
};
