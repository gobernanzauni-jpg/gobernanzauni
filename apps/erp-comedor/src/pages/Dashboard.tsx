// src/pages/Dashboard.tsx

import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";  // Asegúrate de importar tu contexto de autenticación
import AdminDashboard from "./AdminDashboard";  // Componente para Admin
import UserDashboard from "./UserDashboard";    // Componente para Usuario

export default function Dashboard() {
  const { isAuthenticated, role, isInitialized } = useAuth();

  // Evitar "flickering" mientras el contexto se inicializa
  if (!isInitialized) return <div>Cargando...</div>;

  // Si el usuario no está autenticado, redirigir al login
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  // Normaliza el rol a mayúsculas
  const rol = (role ?? "").toUpperCase();

  // Renderiza el dashboard correspondiente según el rol
  if (rol === "ADMINISTRADOR") return <AdminDashboard />;
  if (rol === "USUARIO") return <UserDashboard />;

  // Si el rol no es válido, redirigir a una página de "No autorizado"
  return <Navigate to="/unauthorized" replace />;
}
