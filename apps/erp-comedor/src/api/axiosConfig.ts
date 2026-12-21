import axios, { InternalAxiosRequestConfig } from 'axios';
import { clearStoredToken, getStoredToken } from '../utils/tokenStorage';

axios.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getStoredToken();
    const isPublicAuth = config.url?.includes('/auth/login');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (!isPublicAuth) {
      console.warn('[Interceptor] Petición sin token:', config.url);
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor de respuesta: detecta sesión expirada o inválida y redirige al login
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url: string = error.config?.url ?? '';
    const isAuthLogin = url.includes('/auth/login');

    if (status === 401 && !isAuthLogin) {
      clearStoredToken();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

axios.defaults.baseURL = import.meta.env.VITE_API_URL || '/api';

export default axios;
