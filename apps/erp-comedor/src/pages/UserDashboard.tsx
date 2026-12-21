import { useAuth } from "../context/AuthContext";
import { Link } from "react-router-dom";
import { User, List, Info } from "lucide-react";
import { AppButton } from "@/components/ui/AppButton";

export default function UserDashboard() {
  const { displayName } = useAuth(); // Asumiendo que el contexto de Auth te proporciona la información

  return (
    <div className="min-h-screen bg-surface-bg p-4 md:p-6">
      <h1 className="text-2xl font-bold text-brand-700 text-center mb-5">Inicio</h1>
      <div className="max-w-[1200px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Registro de Alumnos Button */}
        <div className="bg-surface-card p-6 rounded-xl border border-surface-border shadow-sm transform hover:scale-105 transition-all duration-300 ease-in-out flex flex-col items-center">
          <div className="text-4xl text-brand-700 mb-4">
            <User />
          </div>
          <h3 className="font-semibold text-xl mb-2 text-center">Inscripción de Estudiantes</h3>
          <p className="text-center text-text-secondary mb-4">Accede a la pantalla de inscripción para el comedor universitario</p>
          <Link to="registro-alumnos">
            <AppButton variant="primary" className="mt-4">
              Ver Registro
            </AppButton>
          </Link>
        </div>

        {/* Ingreso al Comedor Button */}
        <div className="bg-surface-card p-6 rounded-xl border border-surface-border shadow-sm transform hover:scale-105 transition-all duration-300 ease-in-out flex flex-col items-center">
          <div className="text-4xl text-success mb-4">
            <Info />
          </div>
          <h3 className="font-semibold text-xl mb-2 text-center">Ingreso al Comedor</h3>
          <p className="text-center text-text-secondary mb-4">Accede a la pantalla de ingreso para el comedor universitario</p>
          <Link to="recepcion-alumnos">
            <AppButton variant="primary" className="mt-4">
              Ver Recepción
            </AppButton>
          </Link>
        </div>

        {/* Servicios Button */}
        <div className="bg-surface-card p-6 rounded-xl border border-surface-border shadow-sm transform hover:scale-105 transition-all duration-300 ease-in-out flex flex-col items-center">
          <div className="text-4xl text-info mb-4">
            <List />
          </div>
          <h3 className="font-semibold text-xl mb-2 text-center">Servicios</h3>
          <p className="text-center text-text-secondary mb-4">Accede a los servicios del Comedor Universitario.</p>
          <Link to="servicios">
            <AppButton variant="primary" className="mt-4">
              Ver Servicios
            </AppButton>
          </Link>
        </div>
      </div>
    </div>
  );
}
