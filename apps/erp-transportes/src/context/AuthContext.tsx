import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, getStoredToken, setStoredToken } from '../lib/api';

export interface SessionUser {
  username: string;
  rol: string;
  nombre: string;
  apellido: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function decodeJwtPayload(token: string): SessionUser | null {
  try {
    const seg = token.split('.')[1];
    if (!seg) return null;
    const base64 = seg.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    const p = JSON.parse(json) as {
      sub?: string;
      rol?: string;
      nombre?: string;
      apellido?: string;
      exp?: number;
    };
    if (p.exp && p.exp * 1000 < Date.now()) return null;
    if (!p.sub) return null;
    return {
      username: p.sub,
      rol: p.rol ?? 'USUARIO',
      nombre: p.nombre ?? p.sub,
      apellido: p.apellido ?? '',
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    const decoded = decodeJwtPayload(token);
    if (!decoded) {
      setStoredToken(null);
      setLoading(false);
      return;
    }
    // Confirm Transportes access still valid
    api
      .getRutas(true)
      .then(() => setUser(decoded))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(username: string, password: string) {
    const res = await api.login(username.trim(), password);
    setStoredToken(res.token);
    try {
      await api.getRutas(true);
    } catch (err) {
      setStoredToken(null);
      if (err instanceof ApiError && err.status === 403) {
        throw new Error('Tu cuenta no tiene permisos para el módulo Transportes (La Burra).');
      }
      throw err;
    }
    const decoded = decodeJwtPayload(res.token);
    if (!decoded) {
      setStoredToken(null);
      throw new Error('Token de sesión inválido.');
    }
    setUser(decoded);
  }

  async function logout() {
    await api.logout();
    setStoredToken(null);
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
