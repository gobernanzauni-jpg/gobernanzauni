// src/App.tsx

import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from './context/AuthContext';

// --- PANTALLAS INICIALES (EAGER) Y SECUNDARIAS (LAZY CODE-SPLITTING) ---
import Login from "./pages/Login";
const Layout = lazy(() => import("./layout/Layout"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ProgramarServicio = lazy(() => import("./pages/ProgramarServicio"));
const RegistroAlumnos = lazy(() => import("./pages/RegistroAlumnos"));
const RecepcionAlumnos = lazy(() => import("./pages/RecepcionAlumnos"));
const GestionSanciones = lazy(() => import("./pages/GestionSanciones"));
const HistoricoScanner = lazy(() => import("./pages/HistoricoScanner"));
const RegistrarAlumno = lazy(() => import("./pages/RegistrarAlumno"));
const HorariosTurno = lazy(() => import("./pages/HorariosTurno"));
const PaseLibre = lazy(() => import("./pages/GestionPaseLibre"));
const Usuarios = lazy(() => import("./pages/Usuarios"));
const TiposServicio = lazy(() =>
  import("./components/AreasTiposServicioComponents/TiposServicio").then((m) => ({
    default: m.TiposServicioComponent,
  }))
);
const Servicios = lazy(() => import("./pages/Servicios"));
const PoliticasComedor = lazy(() => import("./pages/PoliticasComedor"));
const AreasTiposServicio = lazy(() => import("./pages/AreasTiposServicio"));
const CambioContrasena = lazy(() => import("./pages/CambioContrasena"));
const HistorialTickets = lazy(() => import("./pages/HistorialTickets"));
const DesignSystem = lazy(() => import("./pages/DesignSystem"));

// --- COMPONENTE AUXILIAR PARA PÁGINA DE "NO AUTORIZADO" ---
const UnauthorizedPage = () => (
  <div className="flex flex-col items-center justify-center h-screen w-screen bg-gray-100">
    <h1 className="text-5xl font-bold text-red-600 mb-4">Acceso Denegado</h1>
    <p className="text-lg text-gray-700 mb-6">
      No tienes permiso para ver esta página.
    </p>
    <a
      href="/login"
      className="px-6 py-3 text-white bg-blue-600 rounded-lg shadow hover:bg-blue-700 transition"
    >
      Volver
    </a>
  </div>
);

// --- COMPONENTE DE RUTA PROTEGIDA ---
interface ProtectedRouteProps {
  allowedRoles: string[];
  children: React.ReactElement;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const { isAuthenticated, role, isInitialized } = useAuth();

  if (!isInitialized) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

// --- COMPONENTE PRINCIPAL ---
const App = () => {
  const { isAuthenticated } = useAuth();

  return (
    <Suspense fallback={<div className="p-6 text-sm text-text-secondary">Cargando vista...</div>}>
    <Routes>
      {/* RUTA PÚBLICA: LOGIN */}
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <Login />}
      />

      {/* RUTA PÚBLICA: NO AUTORIZADO */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* RUTAS PROTEGIDAS DENTRO DEL LAYOUT */}
      <Route
        path="/"
        element={
          <ProtectedRoute allowedRoles={['ADMINISTRADOR', 'USUARIO']}>
            <Layout />
          </ProtectedRoute>
        }
      >
        {/* Página principal */}
        <Route index element={<Dashboard />} />

        {/* Rutas para ambos roles */}
        <Route path="servicios" element={<Servicios />} />
        <Route path="politicas-comedor" element={<PoliticasComedor />} />
        <Route path="recepcion-alumnos" element={<RecepcionAlumnos />} />
        <Route path="registro-alumnos" element={<RegistroAlumnos />} />
        <Route path="historial-tickets" element={<HistorialTickets />} />

        {/* Herramienta de referencia del sistema de diseño (design.md §6) — accesible
            solo por URL, sin entrada en el sidebar */}
        <Route path="design-system" element={<DesignSystem />} />

        {/* Rutas solo para ADMINISTRADOR */}
        <Route
          path="areas-y-tipos-servicio"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <AreasTiposServicio />
            </ProtectedRoute>
          }
        />
                <Route
          path="tipos-de-servicio"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <TiposServicio />
            </ProtectedRoute>
          }
        />
        <Route
          path="horarios-de-turno"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <HorariosTurno />
            </ProtectedRoute>
          }
        />
        <Route
          path="gestion-sanciones"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <GestionSanciones />
            </ProtectedRoute>
          }
        />
        <Route
          path="historico-scanneruni"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <HistoricoScanner />
            </ProtectedRoute>
          }
        />
        <Route
          path="registrar-alumno"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <RegistrarAlumno />
            </ProtectedRoute>
          }
        />
        <Route
          path="pase-libre"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <PaseLibre />
            </ProtectedRoute>
          }
        />
        <Route
          path="programar-servicio"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <ProgramarServicio />
            </ProtectedRoute>
          }
        />
         <Route
          path="areas"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <ProgramarServicio />
            </ProtectedRoute>
          }
        />

        {/* Ruta solo para Administradores */}
        <Route
          path="usuarios"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
              <Usuarios />
            </ProtectedRoute>
          }
        />
              {/* Ruta de Cambio de Contraseña */}
        <Route
          path="cambiar-contrasena"
          element={
            <ProtectedRoute allowedRoles={['ADMINISTRADOR', 'USUARIO']}>
              <CambioContrasena />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Si ninguna ruta coincide */}
      <Route path="*" element={<Navigate to={isAuthenticated ? "/" : "/login"} replace />} />
    </Routes>
    </Suspense>
  );
};

export default App;
