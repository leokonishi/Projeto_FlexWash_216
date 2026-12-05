import { Navigate } from 'react-router-dom';
import { obterSessao, encerrarSessao } from './utils/sessao';
import PaginaErro from './paginas/PaginaErro';

// Uso: <RotaProtegida perfisPermitidos={['administrador', 'funcionario']}>...</RotaProtegida>
// Sem token (ou token expirado) -> login. Perfil não permitido -> tela de erro 403 (acesso restrito).
export default function RotaProtegida({ children, perfisPermitidos }) {
  const sessao = obterSessao();

  if (!sessao) {
    encerrarSessao(); // limpa token expirado/corrompido
    const soCliente = perfisPermitidos?.length === 1 && perfisPermitidos[0] === 'cliente';
    return <Navigate to={soCliente ? '/cliente/login' : '/gestao/login'} replace />;
  }

  // Funcionário com senha provisória: só sai daqui depois de criar a própria senha
  if (sessao.trocar_senha) {
    return <Navigate to="/gestao/trocar-senha" replace />;
  }

  if (perfisPermitidos && !perfisPermitidos.includes(sessao.perfil)) {
    const area = perfisPermitidos.includes('cliente') ? 'cliente'
      : perfisPermitidos.includes('funcionario') ? 'gestao' : 'admin';
    return <PaginaErro codigo={403} area={area} />;
  }

  return children;
}
