export interface RutaStopDto {
  id: number;
  rutaParaderoId: number;
  name: string;
  lat: number;
  lon: number;
  geofenceRadiusM: number;
  reference: string | null;
  seqOrder: number;
  minutesFromStart: number;
  scheduledTime: string | null;
  active: boolean;
}

export interface RutaSentidoDto {
  id: number;
  rutaId: number;
  direction: 'IDA' | 'RETORNO';
  puntoUni: string;
  horaPartida: string;
  horarioPorConfirmar: boolean;
  notaHorario: string | null;
  polyline: Array<[number, number]>;
  distanceKm: number;
  estimatedMin: number;
  active: boolean;
  paraderos: RutaStopDto[];
}

export interface RutaCompletaDto {
  id: number;
  slug: string;
  name: string;
  zone: string;
  colorHex: string;
  version: number;
  active: boolean;
  sentidos: {
    IDA: RutaSentidoDto | null;
    RETORNO: RutaSentidoDto | null;
  };
}

export interface ParaderoMaestroDto {
  id: number;
  name: string;
  lat: number;
  lon: number;
  geofenceRadiusM: number;
  reference: string | null;
  active: boolean;
}

export interface UnidadDto {
  id: number;
  codigo: string;
  placa: string;
  aforoReferencial: number;
  gpsDeviceId: string | null;
  status: 'ACTIVO' | 'MANTENIMIENTO' | 'FUERA_SERVICIO';
  active: boolean;
}

export interface TrasladoDto {
  id: number;
  fecha: string;
  estadoTraslado: 'programado' | 'en_curso' | 'cerrado' | 'cancelado' | 'suspendido';
  startedAt: string | null;
  closedAt: string | null;
  rutaSentidoId: number;
  direction: 'IDA' | 'RETORNO';
  puntoUni: string;
  horaPartida: string;
  horarioPorConfirmar: boolean;
  notaHorario: string | null;
  rutaId: number;
  rutaSlug: string;
  rutaNombre: string;
  colorHex: string;
  unidadId: number | null;
  unidadCodigo: string | null;
  unidadPlaca: string | null;
  aforoReferencial: number;
  ocupacionActual: number;
  porcentajeAforo: number;
  sobreAforo: boolean;
  posicion: {
    lat: number;
    lon: number;
    speedKmh: number;
    heading: number;
    source: string;
    updatedAt: string;
    ageSec: number;
    sinSenal: boolean;
  } | null;
  suspensionMotivo: string | null;
}

export interface LecturaResponseDto {
  ok: boolean;
  resEmbarque: 'verde' | 'rojo';
  motivo: string | null;
  mensaje?: string;
  idempotentReplay?: boolean;
  student?: {
    codAlumno: string;
    fullName: string;
    facultadAbreviatura: string;
  };
  aforoVivo?: {
    aforoReferencial: number;
    ocupacionActual: number;
    porcentajeAforo: number;
    sobreAforo: boolean;
  } | null;
}

export interface AvisoDto {
  id: number;
  rutaId: number | null;
  rutaNombre: string;
  titulo: string;
  mensaje: string;
  severidad: 'INFO' | 'ALERTA' | 'URGENTE';
  activo: boolean;
  createdAt: string;
}

export interface PropuestaParaderoDto {
  id: number;
  rutaId: number | null;
  rutaNombre: string | null;
  nombre: string;
  referencia: string | null;
  lat: number;
  lon: number;
  estado: string;
  createdAt: string;
}

export interface ParametroDto {
  key: string;
  value: string;
  description: string;
  updatedAt: string;
}

export interface ReportesResumenDto {
  totalViajes: number;
  porRuta: Array<{
    rutaNombre: string;
    colorHex: string;
    direction: 'IDA' | 'RETORNO';
    subidas: number;
  }>;
  aforoEnVivo: Array<{
    trasladoId: number;
    fecha: string;
    direction: string;
    unidadCodigo: string;
    aforoReferencial: number;
    ocupacionActual: number;
    porcentajeAforo: number;
    sobreAforo: boolean;
  }>;
}

export interface CentroControlFeedDto {
  ultimasLecturas: Array<{
    id: number;
    trasladoId: number;
    rutaNombre: string;
    colorHex: string;
    unidadCodigo: string | null;
    direction: string;
    tipo: string;
    resEmbarque: string;
    motivo: string | null;
    paraderoNombre: string | null;
    codAlumno: string | null;
    createdAt: string;
  }>;
  esperandoPorParadero: Array<{
    trasladoId: number;
    paraderoId: number;
    paraderoNombre: string;
    cantidad: number;
  }>;
  rechazosHoy: Array<{
    motivo: string;
    total: number;
  }>;
  subidasHoyTotal: number;
}

export type TransportesRoleCode = 'ADMIN_TRANSPORTES' | 'OPERADOR_TRANSPORTES' | 'CONDUCTOR';

export interface TransportesUsuarioDto {
  id: number;
  username: string;
  nombre: string;
  apellido: string;
  globalRol: string;
  contrasenaPorDefecto?: boolean;
  transportesRole: TransportesRoleCode | null;
  grantStatus: string | null;
  hasAccess: boolean;
  temporaryPassword?: string | null;
}
