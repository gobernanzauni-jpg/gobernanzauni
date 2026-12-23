import type {
  AvisoDto,
  CentroControlFeedDto,
  LecturaResponseDto,
  ParaderoMaestroDto,
  ParametroDto,
  PropuestaParaderoDto,
  ReportesResumenDto,
  RutaCompletaDto,
  RutaSentidoDto,
  TransportesRoleCode,
  TransportesUsuarioDto,
  TrasladoDto,
  UnidadDto,
} from '../types';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';
const TOKEN_KEY = 'uni_transportes_token';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let msg = `Error ${res.status}`;
    let code: string | undefined;
    try {
      const body = (await res.json()) as { error?: string; message?: string; code?: string };
      msg = body.message || body.error || msg;
      code = body.code;
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(msg, res.status, code);
  }

  return (await res.json()) as T;
}

export const api = {
  // Auth
  login: (username: string, password: string) =>
    request<{ token: string; contrasenaPorDefecto: boolean }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () =>
    request<{ token: string }>('/auth/logout', { method: 'POST' }).catch(() => ({ token: 'ok' })),

  // Rutas y editor en mapa
  getRutas: (all = true) =>
    request<{ versionTag: string; rutas: RutaCompletaDto[] }>(`/transportes/rutas?all=${all}`),
  createRuta: (payload: {
    slug: string;
    name: string;
    zone: string;
    colorHex: string;
    puntoUni?: string;
    horaPartidaIda?: string;
    horaPartidaRetorno?: string;
    horarioPorConfirmar?: boolean;
  }) =>
    request<RutaCompletaDto>('/transportes/rutas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRuta: (id: number, payload: { name?: string; zone?: string; colorHex?: string; active?: boolean }) =>
    request<RutaCompletaDto>(`/transportes/rutas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteRuta: (id: number) =>
    request<{ ok: boolean; mode: 'LOGICAL_DELETE' | 'PHYSICAL_DELETE' }>(`/transportes/rutas/${id}`, {
      method: 'DELETE',
    }),
  updateSentido: (
    rutaId: number,
    dir: 'IDA' | 'RETORNO',
    payload: {
      puntoUni?: string;
      horaPartida?: string;
      horarioPorConfirmar?: boolean;
      notaHorario?: string | null;
      polyline?: Array<[number, number]>;
      distanceKm?: number;
      estimatedMin?: number;
      active?: boolean;
    },
  ) =>
    request<RutaSentidoDto>(`/transportes/rutas/${rutaId}/sentidos/${dir}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  addParaderoToSentido: (
    rutaId: number,
    dir: 'IDA' | 'RETORNO',
    payload: {
      existingParaderoId?: number;
      name?: string;
      lat?: number;
      lon?: number;
      geofenceRadiusM?: number;
      reference?: string | null;
      minutesFromStart?: number;
    },
  ) =>
    request<{ ok: boolean; paraderoId: number }>(`/transportes/rutas/${rutaId}/sentidos/${dir}/paraderos`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  removeParaderoFromSentido: (rutaId: number, dir: 'IDA' | 'RETORNO', rpId: number) =>
    request<{ ok: boolean }>(`/transportes/rutas/${rutaId}/sentidos/${dir}/paraderos/${rpId}`, {
      method: 'DELETE',
    }),
  reorderParaderos: (rutaId: number, dir: 'IDA' | 'RETORNO', orderedIds: number[]) =>
    request<{ ok: boolean }>(`/transportes/rutas/${rutaId}/sentidos/${dir}/reordenar`, {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    }),

  // Paraderos maestros
  getParaderos: () => request<ParaderoMaestroDto[]>('/transportes/paraderos'),
  updateParadero: (
    id: number,
    payload: { name?: string; lat?: number; lon?: number; geofenceRadiusM?: number; reference?: string | null },
  ) =>
    request<ParaderoMaestroDto>(`/transportes/paraderos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Flota
  getUnidades: () => request<UnidadDto[]>('/transportes/unidades'),
  createUnidad: (payload: {
    codigo: string;
    placa: string;
    aforoReferencial: number;
    gpsDeviceId?: string | null;
    status?: 'ACTIVO' | 'MANTENIMIENTO' | 'FUERA_SERVICIO';
  }) =>
    request<UnidadDto>('/transportes/unidades', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUnidad: (
    id: number,
    payload: {
      placa?: string;
      aforoReferencial?: number;
      gpsDeviceId?: string | null;
      status?: 'ACTIVO' | 'MANTENIMIENTO' | 'FUERA_SERVICIO';
      active?: boolean;
    },
  ) =>
    request<UnidadDto>(`/transportes/unidades/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Viajes
  getTraslados: (fecha?: string) =>
    request<TrasladoDto[]>(`/transportes/traslados${fecha ? `?fecha=${encodeURIComponent(fecha)}` : ''}`),
  generarTraslados: (fecha?: string) =>
    request<{ fecha: string; creados: number; existentes: number; total: number }>(
      '/transportes/traslados/generar',
      {
        method: 'POST',
        body: JSON.stringify(fecha ? { fecha } : {}),
      },
    ),
  updateTrasladoEstado: (
    id: number,
    estado: 'programado' | 'en_curso' | 'cerrado' | 'cancelado' | 'suspendido',
  ) =>
    request<{ ok: boolean }>(`/transportes/traslados/${id}/estado`, {
      method: 'PUT',
      body: JSON.stringify({ estado }),
    }),
  suspenderTraslado: (id: number, motivo: string) =>
    request<{ ok: boolean }>(`/transportes/traslados/${id}/suspender`, {
      method: 'POST',
      body: JSON.stringify({ motivo }),
    }),
  reemplazarUnidad: (id: number, nuevaUnidadId: number, descripcion: string) =>
    request<{ ok: boolean }>(`/transportes/traslados/${id}/reemplazo`, {
      method: 'POST',
      body: JSON.stringify({ nuevaUnidadId, descripcion }),
    }),

  // GPS y Escáner
  postPosicion: (payload: {
    trasladoId: number;
    lat: number;
    lon: number;
    speedKmh?: number;
    heading?: number;
    source?: 'HARDWARE' | 'DRIVER_APP' | 'SIMULATED';
  }) =>
    request<{ ok: boolean; trasladoId: number; currentStopId: number | null; etaNextStopSec: number | null }>(
      '/transportes/posiciones',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  postLectura: (payload: {
    trasladoId: number;
    codigoEscaneado: string;
    tipo: 'SUBIDA' | 'BAJADA';
    paraderoId?: number | null;
    offlineClientId?: string | null;
  }) =>
    request<LecturaResponseDto>('/transportes/lecturas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Avisos, propuestas, parámetros y reportes
  getAvisos: () => request<AvisoDto[]>('/transportes/avisos'),
  createAviso: (payload: {
    rutaId?: number | null;
    titulo: string;
    mensaje: string;
    severidad?: 'INFO' | 'ALERTA' | 'URGENTE';
  }) =>
    request<AvisoDto>('/transportes/avisos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getPropuestas: () => request<PropuestaParaderoDto[]>('/transportes/propuestas'),
  getParametros: () => request<ParametroDto[]>('/transportes/parametros'),
  updateParametro: (key: string, value: string) =>
    request<ParametroDto>(`/transportes/parametros/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    }),
  getReportesResumen: () => request<ReportesResumenDto>('/transportes/reportes/resumen'),
  getCentroControlFeed: () => request<CentroControlFeedDto>('/transportes/centro-control/feed'),

  // Gestión de usuarios y permisos Transportes
  getUsuarios: () => request<TransportesUsuarioDto[]>('/transportes/usuarios'),
  createUsuario: (payload: {
    username: string;
    nombre: string;
    apellido: string;
    roleCode: TransportesRoleCode;
    password?: string;
  }) =>
    request<TransportesUsuarioDto>('/transportes/usuarios', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUsuarioPermiso: (
    username: string,
    payload: { roleCode: TransportesRoleCode | null; active: boolean },
  ) =>
    request<{ ok: boolean; username: string; transportesRole: string | null; grantStatus: string; hasAccess: boolean }>(
      `/transportes/usuarios/${encodeURIComponent(username)}/permiso`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),
};

export function haversineKm(polyline: Array<[number, number]>): number {
  let total = 0;
  for (let i = 1; i < polyline.length; i++) {
    const [lat1, lon1] = polyline[i - 1];
    const [lat2, lon2] = polyline[i];
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    total += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return Math.round(total * 100) / 100;
}

export function todayLimaDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}
