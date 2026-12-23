import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import uniLogo from '../assets/uni_logo.png';
import loginHero from '../assets/login-hero.jpg';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-white md:grid-cols-[1.35fr_1fr]">
      {/* Panel izquierdo: Fotografía editorial institucional de La Burra */}
      <div className="relative hidden overflow-hidden bg-neutral-950 md:block">
        <img
          src={loginHero}
          alt="Servicio de Transporte Universitario La Burra - Universidad Nacional de Ingeniería"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/25" />
        <div className="absolute bottom-8 left-8 right-8 text-white">
          <span className="inline-flex items-center rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider backdrop-blur-sm">
            Servicio de Movilidad · UNI
          </span>
          <h2 className="mt-3 text-2xl font-extrabold leading-tight drop-shadow-sm">
            La Burra · Rutas, Flota y Control de Embarque
          </h2>
          <p className="mt-1 max-w-md text-xs text-white/85">
            Administración independiente de rutas, paraderos, seguimiento GPS y validación de QR/carné estudiantil.
          </p>
        </div>
      </div>

      {/* Panel derecho: Formulario limpio centrado sobre fondo blanco (paridad visual con Comedor UNI) */}
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 py-10 sm:px-12">
        <div className="w-full max-w-[360px]">
          <div className="flex flex-col items-center text-center">
            <img src={uniLogo} alt="Logo UNI" className="h-14 w-14 object-contain" />
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              TRANSPORTES <span className="text-brand-700">UNI</span>
            </p>
            <h1 className="mt-4 text-xl font-bold text-slate-900">Iniciar Sesión</h1>
            <p className="mt-1 text-xs text-slate-500">
              Ingresa con tu usuario de Gestión de Transportes (La Burra).
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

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
                  autoFocus
                  placeholder="Ej. admin o admin_uni"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  required
                  disabled={submitting}
                />
              </div>
            </div>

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
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  required
                  disabled={submitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-slate-400 transition-colors hover:text-brand-700"
                  disabled={submitting}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-800 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <>
                  <span>Iniciar Sesión</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 space-y-2 text-center text-[11px] leading-relaxed text-slate-400">
            <p>
              ¿Problemas para acceder? Solicita permisos del módulo{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">TRANSPORTES</code> en la Dirección de
              Bienestar Universitario (DBU-UNI).
            </p>
            <p>© 2026 Transportes UNI · La Burra · Universidad Nacional de Ingeniería</p>
          </div>
        </div>
      </div>
    </div>
  );
}
