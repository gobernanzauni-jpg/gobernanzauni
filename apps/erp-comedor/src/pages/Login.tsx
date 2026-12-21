import { useState, useEffect } from "react";
import { Eye, EyeOff, User, Lock, Loader2, AlertTriangle, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "../api/axiosConfig";
import { isAxiosError } from "axios";
import uniLogo from "@/assets/uni_logo.png";
import loginHero from "@/assets/login-hero.jpg";
import { useAuth } from "@/context/AuthContext.tsx";
import { setStoredToken } from "@/utils/tokenStorage";

export default function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showDisplacedModal, setShowDisplacedModal] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  // Mostrar modal si la sesión fue desplazada desde otro dispositivo
  useEffect(() => {
    if (sessionStorage.getItem("session_displaced")) {
      sessionStorage.removeItem("session_displaced");
      setShowDisplacedModal(true);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const res = await axios.post("/auth/login", { username, password });

      const token = res.data.token;
      const contrasenaPorDefecto = res.data.contrasenaPorDefecto;

      if (!token) {
        throw new Error("El servidor no devolvió un token.");
      }

      setStoredToken(token);
      login(token, contrasenaPorDefecto);
      navigate("/");
    } catch (err: unknown) {
      if (isAxiosError(err) && (err.response?.status === 401 || err.response?.status === 403)) {
        setError("Usuario o contraseña incorrectos.");
      } else {
        setError("No se pudo conectar con el servidor. Inténtalo más tarde.");
      }
      console.error("Error de login:", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
    {showDisplacedModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
        <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full mx-4 p-8 flex flex-col items-center gap-4">
          <AlertTriangle className="h-12 w-12 text-amber-500" strokeWidth={1.5} />
          <h2 className="text-xl font-bold text-text-primary">Sesión cerrada</h2>
          <p className="text-sm text-text-secondary text-center">
            Tu sesión fue cerrada. Por favor vuelve a iniciar sesión.
          </p>
          <button
            onClick={() => setShowDisplacedModal(false)}
            className="bg-brand-700 text-white font-bold rounded-full px-8 py-2.5 hover:opacity-90 transition-opacity duration-200"
          >
            Entendido
          </button>
        </div>
      </div>
    )}
    <div className="min-h-screen w-full grid grid-cols-1 md:grid-cols-[1.35fr_1fr] bg-white">
      {/* Panel izquierdo: Fotografía editorial institucional */}
      <div className="relative hidden md:block overflow-hidden bg-neutral-950">
        <img
          src={loginHero}
          alt="Comedor Universitario - Universidad Nacional de Ingeniería"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/25 pointer-events-none" />
      </div>

      {/* Panel derecho: Formulario limpio centrado sobre fondo blanco */}
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 py-10 sm:px-12">
        <div className="w-full max-w-[360px] animate-in fade-in slide-in-from-bottom-3 duration-500">
          {/* Logo + Marca institucional */}
          <div className="flex flex-col items-center text-center">
            <img
              src={uniLogo}
              alt="Logo UNI"
              className="h-14 w-14 object-contain"
            />
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              COMEDOR <span className="text-brand-700">UNI</span>
            </p>
            <h1 className="mt-4 text-xl font-bold text-slate-900">
              Iniciar Sesión
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Ingresa con tu usuario de Gestión del Comedor.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Campo Usuario */}
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-700"
              >
                Usuario
              </label>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 transition-all focus-within:border-brand-700 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-700/15">
                <User className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="login-username"
                  type="text"
                  placeholder="Ej. admin o usuario institucional"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            {/* Campo Contraseña */}
            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-700"
              >
                Contraseña
              </label>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 transition-all focus-within:border-brand-700 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-700/15">
                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  required
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-slate-400 hover:text-brand-700 transition-colors"
                  disabled={isLoading}
                  aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Botón Iniciar Sesión */}
            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-800 active:scale-[0.99] disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <>
                  <span>Iniciar Sesión</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Pie institucional */}
          <div className="mt-7 space-y-2 text-center text-[11px] leading-relaxed text-slate-400">
            <p>
              ¿Problemas para acceder? Solicita soporte en la Dirección de Bienestar Universitario (DBU-UNI).
            </p>
            <p>© 2026 ComedorUNI · Universidad Nacional de Ingeniería</p>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}