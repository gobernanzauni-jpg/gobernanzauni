import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useAuth } from './context/AuthContext';
import { AvisosPage } from './pages/AvisosPage';
import { CentroControlPage } from './pages/CentroControlPage';
import { DashboardPage } from './pages/DashboardPage';
import { EscanerPage } from './pages/EscanerPage';
import { LoginPage } from './pages/LoginPage';
import { ReportesPage } from './pages/ReportesPage';
import { RutasEditorPage } from './pages/RutasEditorPage';
import { UnidadesPage } from './pages/UnidadesPage';
import { UsuariosPage } from './pages/UsuariosPage';
import { ViajesPage } from './pages/ViajesPage';

export function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-bg text-sm text-stone-500">
        Cargando ERP de Transportes…
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/centro-control" element={<CentroControlPage />} />
        <Route path="/rutas" element={<RutasEditorPage />} />
        <Route path="/viajes" element={<ViajesPage />} />
        <Route path="/escaner" element={<EscanerPage />} />
        <Route path="/unidades" element={<UnidadesPage />} />
        <Route path="/avisos" element={<AvisosPage />} />
        <Route path="/usuarios" element={<UsuariosPage />} />
        <Route path="/reportes" element={<ReportesPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
