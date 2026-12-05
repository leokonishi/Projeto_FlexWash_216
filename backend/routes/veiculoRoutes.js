const express = require('express');
const router = express.Router();
const veiculoController = require('../controllers/veiculoController');

router.get('/clientes/:cliente_id/veiculos', veiculoController.listarVeiculosDoCliente);
router.post('/clientes/:cliente_id/veiculos', veiculoController.adicionarVeiculo);
router.get('/veiculos', veiculoController.listarTodos);
router.get('/veiculos/:veiculo_id/historico', veiculoController.historicoDoVeiculo);
router.post('/veiculos/:veiculo_id/transferir', veiculoController.transferir);
router.put('/veiculos/:veiculo_id', veiculoController.atualizarVeiculo);
router.delete('/veiculos/:veiculo_id', veiculoController.removerVeiculo);

module.exports = router;