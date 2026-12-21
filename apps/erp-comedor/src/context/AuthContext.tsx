// src/context/AuthContext.tsx

import { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { jwtDecode } from 'jwt-decode';
import { toast } from '@/hooks/use-toast';
import axios from '../api/axiosConfig';
import {
  AUTH_TOKEN_KEY,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../utils/tokenStorage';

interface DecodedToken {
  apellido?: string;
  nombre?: string;
  rol?: string;
  sub?: string;
  iat: number;
  exp: number;
}

interface AuthState {
  isAuthenticated: boolean;
  role: string | null;
  displayName: string | null;
  email: string | null;
  initials: string;
}

interface AuthContextType extends AuthState {
  login: (token: string, contrasenaPorDefecto: boolean) => void;
  logout: () => void;
  isInitialized: boolean;
  isDefaultPassword: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const EMPTY_AUTH: AuthState = {
  isAuthenticated: false,
  role: null,
  displayName: null,
  email: null,
  initials: 'U',
};

const validarFormatoJWT = (token: string) => {
  if (typeof token !== 'string') return false;
  const partes = token.split('.');
  return partes.length === 3 && partes.every((p) => p.trim().length > 0);
};

const toTitleCase = (s?: string | null) => {
  if (!s) return '';
  return s
    .trim()
    .toLowerCase()
    .replace(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)(['-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*/g, (w) =>
      w.replace(/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/, (c) => c.toUpperCase())
    );
};

const getInitials = (s?: string | null) => {
  if (!s) return 'U';
  const clean = s.trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/);
  const i1 = parts[0]?.[0] ?? '';
  const i2 = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (i1 + i2).toUpperCase() || 'U';
};

function decodeAuthState(token: string | null): AuthState {
  if (!token || !validarFormatoJWT(token)) {
    if (token) clearStoredToken();
    return EMPTY_AUTH;
  }
  try {
    const decoded: DecodedToken = jwtDecode(token);
    if (!decoded.exp || Date.now() >= decoded.exp * 1000) {
      clearStoredToken();
      return EMPTY_AUTH;
    }
    const nombre = toTitleCase(decoded.nombre);
    const apellido = toTitleCase(decoded.apellido);
    const fullName = `${nombre} ${apellido}`.trim();
    const fallback = decoded.sub?.split('@')[0] ?? 'Usuario';
    const nameForUI = fullName || toTitleCase(fallback);

    return {
      isAuthenticated: true,
      role: decoded.rol ?? null,
      email: decoded.sub ?? null,
      displayName: nameForUI,
      initials: getInitials(fullName || decoded.sub || 'Usuario'),
    };
  } catch (e) {
    console.error('[Auth] Error al decodificar token:', e);
    clearStoredToken();
    return EMPTY_AUTH;
  }
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [auth, setAuth] = useState<AuthState>(() => decodeAuthState(getStoredToken()));
  const [isInitialized] = useState<boolean>(true);
  const [isDefaultPassword, setIsDefaultPassword] = useState<boolean>(false);

  // Sincronizar cambios de sesión entre pestañas del mismo navegador
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === AUTH_TOKEN_KEY) {
        setAuth(decodeAuthState(event.newValue));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const login = (token: string, contrasenaPorDefecto: boolean) => {
    if (!validarFormatoJWT(token)) {
      console.error('[Auth] Token recibido no es un JWT válido:', token);
      return;
    }
    setStoredToken(token);
    const nextState = decodeAuthState(token);
    setAuth(nextState);
    setIsDefaultPassword(contrasenaPorDefecto);

    if (contrasenaPorDefecto) {
      toast({
        title: 'Contraseña por defecto',
        description: 'Por favor, cambia tu contraseña para mejorar la seguridad de tu cuenta.',
        variant: 'destructive',
      });
    }
  };

  const logout = () => {
    const token = getStoredToken();
    if (token) {
      axios
        .post('/auth/logout', {}, { headers: { Authorization: `Bearer ${token}` } })
        .catch(() => {});
    }
    clearStoredToken();
    setAuth(EMPTY_AUTH);
    setIsDefaultPassword(false);
  };

  const value: AuthContextType = {
    ...auth,
    login,
    logout,
    isInitialized,
    isDefaultPassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};
