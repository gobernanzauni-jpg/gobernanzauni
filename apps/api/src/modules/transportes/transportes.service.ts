import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Sql, TransactionSql } from 'postgres';
import { getSql, toNum } from '../../db/client.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../db/errors.js';
import { getEnv } from '../../env.js';
import { normalizeTimeString, todayLima, toLimaParts } from '../../lib/time.js';
import { getActivePeriod, getStudentFullProfile } from '../mobile/mobile-comedor.service.js';

type SqlLike = Sql | TransactionSql;
type CacheEntry<T> = { value: T; expiresAt: number };

const DEFAULT_RUTAS_TTL_MS = 60_000;
const DEFAULT_LIVE_TTL_MS = 3_000;
const DEFAULT_PARAM_TTL_MS = 30_000;
const DEFAULT_AVISOS_TTL_MS = 15_000;

let rutasCache: CacheEntry<{ versionTag: string; rutas: RutaCompletaDto[] }> | null = null;
const livePosCache = new Map<number, CacheEntry<LivePosicionDto | null>>();
const trasladosCache = new Map<string, CacheEntry<unknown[]>>();
const paramCache = new Map<string, CacheEntry<number>>();
let avisosCache: CacheEntry<Array<Record<string, unknown>>> | null = null;
let feedCache: CacheEntry<CentroControlFeedDto> | null = null;

export function invalidateTransportesCache(): void {
  rutasCache = null;
  livePosCache.clear();
  trasladosCache.clear();
  paramCache.clear();
  avisosCache = null;
  feedCache = null;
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

export interface LivePosicionDto {
  trasladoId: number;
  unidadId: number;
  unidadCodigo: string;
  unidadPlaca: string;
  lat: number;
  lon: number;
  speedKmh: number;
  heading: number;
  currentStopId: number | null;
  etaNextStopSec: number | null;
  source: string;
  updatedAt: string;
  ageSec: number;
  sinSenal: boolean;
  aforoReferencial: number;
  ocupacionActual: number;
  porcentajeAforo: number;
  sobreAforo: boolean;
}

function hhmm(raw: unknown): string {
  const s = String(raw ?? '').trim();
  return s.length >= 5 ? s.slice(0, 5) : s;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parsePolyline(raw: unknown): Array<[number, number]> {
  const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((pt) => Array.isArray(pt) && pt.length >= 2)
    .map((pt) => [Number(pt[0]), Number(pt[1])]);
}

function addMinutesHhmm(hhmmStr: string, deltaMin: number): string {
  const [h, m] = hhmmStr.split(':').map(Number);
  const total = Math.max(0, Math.round((h || 0) * 60 + (m || 0) + deltaMin)) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}:00`;
}

// =============================================================================
// Opaque short-lived HMAC QR token (zero PII visible inside QR!)
// Format: UNI-B1.<base64url(studentId.expUnix.nonce)>.<hmac256_prefix>
// =============================================================================
function getQrSecret(): string {
  return `${getEnv().JWT_SECRET}:burra-qr-v1`;
}

function signQrPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getQrSecret())
    .update(payloadB64)
    .digest('base64url')
    .slice(0, 22);
}

export function issueBurraQrToken(studentId: number, ttlSec = 120): {
  qrToken: string;
  expiresAt: string;
  ttlSec: number;
} {
  const expUnix = Math.floor(Date.now() / 1000) + ttlSec;
  const nonce = crypto.randomBytes(6).toString('base64url');
  const payload = `${studentId}.${expUnix}.${nonce}`;
  const payloadB64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = signQrPayload(payloadB64);
  return {
    qrToken: `UNI-B1.${payloadB64}.${sig}`,
    expiresAt: new Date(expUnix * 1000).toISOString(),
    ttlSec,
  };
}

export function verifyBurraQrToken(
  token: string,
): { ok: true; studentId: number } | { ok: false; motivo: 'codigo_ilegible' | 'qr_expirado' } {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'UNI-B1') {
    return { ok: false, motivo: 'codigo_ilegible' };
  }
  const [, payloadB64, sig] = parts;
  const expected = signQrPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, motivo: 'codigo_ilegible' };
  }
  let decoded = '';
  try {
    decoded = Buffer.from(payloadB64, 'base64url').toString('utf8');
  } catch {
    return { ok: false, motivo: 'codigo_ilegible' };
  }
  const [sidStr, expStr] = decoded.split('.');
  const studentId = Number(sidStr);
  const expUnix = Number(expStr);
  if (!Number.isInteger(studentId) || studentId <= 0 || !Number.isFinite(expUnix)) {
    return { ok: false, motivo: 'codigo_ilegible' };
  }
  if (Math.floor(Date.now() / 1000) > expUnix) {
    return { ok: false, motivo: 'qr_expirado' };
  }
  return { ok: true, studentId };
}

// =============================================================================
// Parameters
// =============================================================================
export async function getParametros(sqlClient: SqlLike = getSql()) {
  const rows = await sqlClient`
    SELECT key, value, description, updated_at
    FROM transportes.parametro
    ORDER BY key ASC
  `;
  return rows.map((r) => ({
    key: String(r.key),
    value: String(r.value),
    description: String(r.description),
    updatedAt: String(r.updated_at),
  }));
}

async function getNumericParam(key: string, fallback: number, sqlClient: SqlLike = getSql()): Promise<number> {
  const hit = paramCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  const [row] = await sqlClient`SELECT value FROM transportes.parametro WHERE key = ${key} LIMIT 1`;
  const n = Number(row?.value);
  const value = Number.isFinite(n) && n > 0 ? n : fallback;
  paramCache.set(key, { value, expiresAt: Date.now() + DEFAULT_PARAM_TTL_MS });
  return value;
}

export async function updateParametro(key: string, value: string) {
  const [updated] = await getSql()`
    UPDATE transportes.parametro
    SET value = ${value}, updated_at = NOW()
    WHERE key = ${key}
    RETURNING key, value, description, updated_at
  `;
  if (!updated) throw new NotFoundError('Parámetro no encontrado.');
  invalidateTransportesCache();
  return {
    key: String(updated.key),
    value: String(updated.value),
    description: String(updated.description),
    updatedAt: String(updated.updated_at),
  };
}

// =============================================================================
// Routes & Variants & Stops (Cached with ETag / versionTag)
// =============================================================================
export async function getRutasCatalogo(includeInactive = false): Promise<{
  versionTag: string;
  rutas: RutaCompletaDto[];
}> {
  if (!includeInactive && rutasCache && rutasCache.expiresAt > Date.now()) {
    return rutasCache.value;
  }

  const sql = getSql();
  const [rutaRows, rsRows, rpRows] = await Promise.all([
    includeInactive
      ? sql`SELECT * FROM transportes.ruta ORDER BY name ASC`
      : sql`SELECT * FROM transportes.ruta WHERE active = TRUE ORDER BY name ASC`,
    sql`
      SELECT id, ruta_id, direction, punto_uni, hora_partida::text AS hora_partida,
             horario_por_confirmar, nota_horario, polyline_json, distance_km, estimated_min, active
      FROM transportes.ruta_sentido
      ORDER BY ruta_id ASC, direction ASC
    `,
    sql`
      SELECT rp.id AS rp_id, rp.ruta_sentido_id, rp.seq_order, rp.minutes_from_start,
             rp.scheduled_time::text AS scheduled_time, rp.active AS rp_active,
             p.id AS paradero_id, p.name, p.lat, p.lon, p.geofence_radius_m, p.reference, p.active AS p_active
      FROM transportes.ruta_paradero rp
      JOIN transportes.paradero p ON p.id = rp.paradero_id
      WHERE rp.active = TRUE AND p.active = TRUE
      ORDER BY rp.ruta_sentido_id ASC, rp.seq_order ASC
    `,
  ]);

  const stopsBySentido = new Map<number, RutaStopDto[]>();
  for (const r of rpRows) {
    const rsId = toNum(r.ruta_sentido_id);
    const list = stopsBySentido.get(rsId) ?? [];
    list.push({
      id: toNum(r.paradero_id),
      rutaParaderoId: toNum(r.rp_id),
      name: String(r.name),
      lat: Number(r.lat),
      lon: Number(r.lon),
      geofenceRadiusM: toNum(r.geofence_radius_m, 60),
      reference: r.reference ? String(r.reference) : null,
      seqOrder: toNum(r.seq_order),
      minutesFromStart: Number(r.minutes_from_start ?? 0),
      scheduledTime: r.scheduled_time ? hhmm(r.scheduled_time) : null,
      active: Boolean(r.rp_active) && Boolean(r.p_active),
    });
    stopsBySentido.set(rsId, list);
  }

  const sentidosByRuta = new Map<number, { IDA: RutaSentidoDto | null; RETORNO: RutaSentidoDto | null }>();
  for (const rs of rsRows) {
    if (!includeInactive && !rs.active) continue;
    const rutaId = toNum(rs.ruta_id);
    const dir = String(rs.direction) as 'IDA' | 'RETORNO';
    const pair = sentidosByRuta.get(rutaId) ?? { IDA: null, RETORNO: null };
    pair[dir] = {
      id: toNum(rs.id),
      rutaId,
      direction: dir,
      puntoUni: String(rs.punto_uni),
      horaPartida: hhmm(rs.hora_partida),
      horarioPorConfirmar: Boolean(rs.horario_por_confirmar),
      notaHorario: rs.nota_horario ? String(rs.nota_horario) : null,
      polyline: parsePolyline(rs.polyline_json),
      distanceKm: Number(rs.distance_km ?? 0),
      estimatedMin: toNum(rs.estimated_min, 0),
      active: Boolean(rs.active),
      paraderos: stopsBySentido.get(toNum(rs.id)) ?? [],
    };
    sentidosByRuta.set(rutaId, pair);
  }

  let versionSum = 0;
  const rutas: RutaCompletaDto[] = rutaRows.map((r) => {
    const id = toNum(r.id);
    const version = toNum(r.version, 1);
    versionSum += version * 31 + id;
    return {
      id,
      slug: String(r.slug),
      name: String(r.name),
      zone: String(r.zone ?? ''),
      colorHex: String(r.color_hex),
      version,
      active: Boolean(r.active),
      sentidos: sentidosByRuta.get(id) ?? { IDA: null, RETORNO: null },
    };
  });

  const payload = { versionTag: `v${rutas.length}-${versionSum}`, rutas };
  if (!includeInactive) {
    rutasCache = { value: payload, expiresAt: Date.now() + DEFAULT_RUTAS_TTL_MS };
  }
  return payload;
}

async function bumpRutaVersion(rutaId: number, tx: SqlLike = getSql()) {
  await tx`
    UPDATE transportes.ruta SET version = version + 1, updated_at = NOW() WHERE id = ${rutaId}
  `;
}

export async function createRuta(input: {
  slug: string;
  name: string;
  zone: string;
  colorHex: string;
  puntoUni?: string;
  horaPartidaIda?: string;
  horaPartidaRetorno?: string;
  horarioPorConfirmar?: boolean;
}) {
  const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  if (!slug) throw new BadRequestError('Slug de ruta inválido.');

  const result = await getSql().begin(async (tx) => {
    const [ruta] = await tx`
      INSERT INTO transportes.ruta (slug, name, zone, color_hex, version, active)
      VALUES (${slug}, ${input.name.trim()}, ${input.zone.trim()}, ${input.colorHex}, 1, TRUE)
      RETURNING id
    `;
    const rutaId = toNum(ruta.id);
    const puntoUni = input.puntoUni?.trim() || 'Coliseo UNI';
    const hIda = normalizeTimeString(input.horaPartidaIda || '05:20');
    const hRet = normalizeTimeString(input.horaPartidaRetorno || '20:00');
    const porConf = Boolean(input.horarioPorConfirmar ?? false);

    await tx`
      INSERT INTO transportes.ruta_sentido (ruta_id, direction, punto_uni, hora_partida, horario_por_confirmar)
      VALUES
        (${rutaId}, 'IDA', ${puntoUni}, ${hIda}::time, ${porConf}),
        (${rutaId}, 'RETORNO', ${puntoUni}, ${hRet}::time, ${porConf})
    `;
    return rutaId;
  });

  invalidateTransportesCache();
  const { rutas } = await getRutasCatalogo(true);
  return rutas.find((r) => r.id === result);
}

export async function updateRuta(
  rutaId: number,
  input: { name?: string; zone?: string; colorHex?: string; active?: boolean },
) {
  const sql = getSql();
  const [cur] = await sql`SELECT * FROM transportes.ruta WHERE id = ${rutaId} LIMIT 1`;
  if (!cur) throw new NotFoundError('Ruta no encontrada.');

  await sql`
    UPDATE transportes.ruta
    SET name = ${input.name?.trim() ?? String(cur.name)},
        zone = ${input.zone?.trim() ?? String(cur.zone)},
        color_hex = ${input.colorHex ?? String(cur.color_hex)},
        active = ${input.active ?? Boolean(cur.active)},
        version = version + 1,
        updated_at = NOW()
    WHERE id = ${rutaId}
  `;
  invalidateTransportesCache();
  const { rutas } = await getRutasCatalogo(true);
  return rutas.find((r) => r.id === rutaId);
}

/**
 * Deletes a route physically if it has zero historical trips;
 * otherwise performs a safe logical delete (`active = false`) to preserve reports.
 */
export async function deleteRuta(rutaId: number) {
  const sql = getSql();
  const [hist] = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM transportes.servicio_traslado t
    JOIN transportes.ruta_sentido rs ON rs.id = t.ruta_sentido_id
    WHERE rs.ruta_id = ${rutaId}
  `;
  if (toNum(hist?.cnt, 0) > 0) {
    await sql`
      UPDATE transportes.ruta SET active = FALSE, version = version + 1, updated_at = NOW()
      WHERE id = ${rutaId}
    `;
    invalidateTransportesCache();
    return { ok: true, mode: 'LOGICAL_DELETE' as const };
  }
  const [del] = await sql`DELETE FROM transportes.ruta WHERE id = ${rutaId} RETURNING id`;
  if (!del) throw new NotFoundError('Ruta no encontrada.');
  invalidateTransportesCache();
  return { ok: true, mode: 'PHYSICAL_DELETE' as const };
}

export async function updateRutaSentido(
  rutaId: number,
  direction: 'IDA' | 'RETORNO',
  input: {
    puntoUni?: string;
    horaPartida?: string;
    horarioPorConfirmar?: boolean;
    notaHorario?: string | null;
    polyline?: Array<[number, number]>;
    distanceKm?: number;
    estimatedMin?: number;
    active?: boolean;
  },
) {
  const sql = getSql();
  const [cur] = await sql`
    SELECT * FROM transportes.ruta_sentido
    WHERE ruta_id = ${rutaId} AND direction = ${direction}
    LIMIT 1
  `;
  if (!cur) throw new NotFoundError('Variante de ruta no encontrada.');

  const horaPartida = input.horaPartida ? normalizeTimeString(input.horaPartida) : String(cur.hora_partida);
  const polylineJson = input.polyline !== undefined ? JSON.stringify(input.polyline) : JSON.stringify(parsePolyline(cur.polyline_json));

  await sql.begin(async (tx) => {
    await tx`
      UPDATE transportes.ruta_sentido
      SET punto_uni = ${input.puntoUni?.trim() ?? String(cur.punto_uni)},
          hora_partida = ${horaPartida}::time,
          horario_por_confirmar = ${input.horarioPorConfirmar ?? Boolean(cur.horario_por_confirmar)},
          nota_horario = ${input.notaHorario === undefined ? (cur.nota_horario ? String(cur.nota_horario) : null) : input.notaHorario},
          polyline_json = ${polylineJson}::jsonb,
          distance_km = ${input.distanceKm ?? Number(cur.distance_km ?? 0)},
          estimated_min = ${input.estimatedMin ?? toNum(cur.estimated_min, 0)},
          active = ${input.active ?? Boolean(cur.active)},
          updated_at = NOW()
      WHERE id = ${toNum(cur.id)}
    `;
    // Recalculate scheduled_time of stops if horaPartida changed
    if (input.horaPartida) {
      const rpRows = await tx`
        SELECT id, minutes_from_start FROM transportes.ruta_paradero WHERE ruta_sentido_id = ${toNum(cur.id)}
      `;
      const baseHhmm = hhmm(horaPartida);
      for (const rp of rpRows) {
        const sched = addMinutesHhmm(baseHhmm, Number(rp.minutes_from_start ?? 0));
        await tx`
          UPDATE transportes.ruta_paradero SET scheduled_time = ${sched}::time WHERE id = ${toNum(rp.id)}
        `;
      }
    }
    await bumpRutaVersion(rutaId, tx);
  });

  invalidateTransportesCache();
  const { rutas } = await getRutasCatalogo(true);
  return rutas.find((r) => r.id === rutaId)?.sentidos[direction];
}

export async function listParaderos() {
  const rows = await getSql()`
    SELECT id, name, lat, lon, geofence_radius_m, reference, active
    FROM transportes.paradero
    WHERE active = TRUE
    ORDER BY name ASC
  `;
  return rows.map((r) => ({
    id: toNum(r.id),
    name: String(r.name),
    lat: Number(r.lat),
    lon: Number(r.lon),
    geofenceRadiusM: toNum(r.geofence_radius_m, 60),
    reference: r.reference ? String(r.reference) : null,
    active: Boolean(r.active),
  }));
}

export async function updateParadero(
  paraderoId: number,
  input: { name?: string; lat?: number; lon?: number; geofenceRadiusM?: number; reference?: string | null },
) {
  const sql = getSql();
  const [cur] = await sql`SELECT * FROM transportes.paradero WHERE id = ${paraderoId} LIMIT 1`;
  if (!cur) throw new NotFoundError('Paradero no encontrado.');

  await sql.begin(async (tx) => {
    await tx`
      UPDATE transportes.paradero
      SET name = ${input.name?.trim() ?? String(cur.name)},
          lat = ${input.lat ?? Number(cur.lat)},
          lon = ${input.lon ?? Number(cur.lon)},
          geofence_radius_m = ${input.geofenceRadiusM ?? toNum(cur.geofence_radius_m, 60)},
          reference = ${input.reference === undefined ? (cur.reference ? String(cur.reference) : null) : input.reference},
          updated_at = NOW()
      WHERE id = ${paraderoId}
    `;
    const affected = await tx`
      SELECT DISTINCT rs.ruta_id FROM transportes.ruta_paradero rp
      JOIN transportes.ruta_sentido rs ON rs.id = rp.ruta_sentido_id
      WHERE rp.paradero_id = ${paraderoId}
    `;
    for (const a of affected) {
      await bumpRutaVersion(toNum(a.ruta_id), tx);
    }
  });

  invalidateTransportesCache();
  const [out] = await sql`
    SELECT id, name, lat, lon, geofence_radius_m AS "geofenceRadiusM", reference, active
    FROM transportes.paradero WHERE id = ${paraderoId}
  `;
  return out;
}

export async function addParaderoToSentido(
  rutaId: number,
  direction: 'IDA' | 'RETORNO',
  input: {
    existingParaderoId?: number;
    name?: string;
    lat?: number;
    lon?: number;
    geofenceRadiusM?: number;
    reference?: string | null;
    minutesFromStart?: number;
  },
) {
  const result = await getSql().begin(async (tx) => {
    const [rs] = await tx`
      SELECT id, hora_partida::text AS hora_partida FROM transportes.ruta_sentido
      WHERE ruta_id = ${rutaId} AND direction = ${direction} LIMIT 1
    `;
    if (!rs) throw new NotFoundError('Variante de ruta no encontrada.');
    const rsId = toNum(rs.id);

    let paraderoId: number;
    if (input.existingParaderoId) {
      const [p] = await tx`SELECT id FROM transportes.paradero WHERE id = ${input.existingParaderoId} LIMIT 1`;
      if (!p) throw new NotFoundError('Paradero existente no encontrado.');
      paraderoId = toNum(p.id);
    } else {
      if (!input.name?.trim() || input.lat === undefined || input.lon === undefined) {
        throw new BadRequestError('Ingresa nombre, latitud y longitud del paradero.');
      }
      const [p] = await tx`
        INSERT INTO transportes.paradero (name, lat, lon, geofence_radius_m, reference, active)
        VALUES (${input.name.trim()}, ${input.lat}, ${input.lon}, ${input.geofenceRadiusM ?? 60}, ${input.reference ?? null}, TRUE)
        RETURNING id
      `;
      paraderoId = toNum(p.id);
    }

    const [maxSeqRow] = await tx`
      SELECT COALESCE(MAX(seq_order), 0)::int AS m FROM transportes.ruta_paradero WHERE ruta_sentido_id = ${rsId}
    `;
    const nextSeq = toNum(maxSeqRow?.m, 0) + 1;
    const minFromStart = input.minutesFromStart ?? Math.max(0, (nextSeq - 1) * 4);
    const sched = addMinutesHhmm(hhmm(rs.hora_partida), minFromStart);

    await tx`
      INSERT INTO transportes.ruta_paradero (ruta_sentido_id, paradero_id, seq_order, minutes_from_start, scheduled_time, active)
      VALUES (${rsId}, ${paraderoId}, ${nextSeq}, ${minFromStart}, ${sched}::time, TRUE)
    `;
    await bumpRutaVersion(rutaId, tx);
    return paraderoId;
  });

  invalidateTransportesCache();
  return { ok: true, paraderoId: result };
}

export async function removeParaderoFromSentido(
  rutaId: number,
  direction: 'IDA' | 'RETORNO',
  rutaParaderoId: number,
) {
  await getSql().begin(async (tx) => {
    const [rs] = await tx`
      SELECT id FROM transportes.ruta_sentido WHERE ruta_id = ${rutaId} AND direction = ${direction} LIMIT 1
    `;
    if (!rs) throw new NotFoundError('Variante no encontrada.');
    const rsId = toNum(rs.id);

    await tx`
      DELETE FROM transportes.ruta_paradero WHERE id = ${rutaParaderoId} AND ruta_sentido_id = ${rsId}
    `;
    // Compact sequence 1..N safely
    const remain = await tx`
      SELECT id FROM transportes.ruta_paradero WHERE ruta_sentido_id = ${rsId} ORDER BY seq_order ASC, id ASC
    `;
    for (let i = 0; i < remain.length; i++) {
      await tx`UPDATE transportes.ruta_paradero SET seq_order = ${-(i + 1)} WHERE id = ${toNum(remain[i].id)}`;
    }
    for (let i = 0; i < remain.length; i++) {
      await tx`UPDATE transportes.ruta_paradero SET seq_order = ${i + 1} WHERE id = ${toNum(remain[i].id)}`;
    }
    await bumpRutaVersion(rutaId, tx);
  });

  invalidateTransportesCache();
  return { ok: true };
}

export async function reorderParaderos(
  rutaId: number,
  direction: 'IDA' | 'RETORNO',
  orderedRutaParaderoIds: number[],
) {
  await getSql().begin(async (tx) => {
    const [rs] = await tx`
      SELECT id FROM transportes.ruta_sentido WHERE ruta_id = ${rutaId} AND direction = ${direction} LIMIT 1
    `;
    if (!rs) throw new NotFoundError('Variante no encontrada.');
    const rsId = toNum(rs.id);

    // Offset temporarily to avoid unique constraint collision on (ruta_sentido_id, seq_order)
    for (let i = 0; i < orderedRutaParaderoIds.length; i++) {
      await tx`
        UPDATE transportes.ruta_paradero
        SET seq_order = ${-(i + 1)}
        WHERE id = ${orderedRutaParaderoIds[i]} AND ruta_sentido_id = ${rsId}
      `;
    }
    for (let i = 0; i < orderedRutaParaderoIds.length; i++) {
      await tx`
        UPDATE transportes.ruta_paradero
        SET seq_order = ${i + 1}
        WHERE id = ${orderedRutaParaderoIds[i]} AND ruta_sentido_id = ${rsId}
      `;
    }
    await bumpRutaVersion(rutaId, tx);
  });

  invalidateTransportesCache();
  return { ok: true };
}

// =============================================================================
// Fleet Units (aforo_referencial is strictly informational!)
// =============================================================================
export async function listUnidades() {
  const rows = await getSql()`
    SELECT id, codigo, placa, aforo_referencial AS "aforoReferencial",
           gps_device_id AS "gpsDeviceId", status, active
    FROM transportes.unidad
    ORDER BY codigo ASC
  `;
  return rows.map((r) => ({
    id: toNum(r.id),
    codigo: String(r.codigo),
    placa: String(r.placa),
    aforoReferencial: toNum(r.aforoReferencial, 80),
    gpsDeviceId: r.gpsDeviceId ? String(r.gpsDeviceId) : null,
    status: String(r.status),
    active: Boolean(r.active),
  }));
}

export async function createUnidad(input: {
  codigo: string;
  placa: string;
  aforoReferencial: number;
  gpsDeviceId?: string | null;
  status?: 'ACTIVO' | 'MANTENIMIENTO' | 'FUERA_SERVICIO';
}) {
  const sql = getSql();
  const [created] = await sql`
    INSERT INTO transportes.unidad (codigo, placa, aforo_referencial, gps_device_id, status, active)
    VALUES (${input.codigo.trim().toUpperCase()}, ${input.placa.trim().toUpperCase()}, ${input.aforoReferencial}, ${input.gpsDeviceId ?? null}, ${input.status ?? 'ACTIVO'}, TRUE)
    RETURNING id, codigo, placa, aforo_referencial AS "aforoReferencial", gps_device_id AS "gpsDeviceId", status, active
  `;
  await sql`
    INSERT INTO transportes.asignacion_unidad (unidad_id, active) VALUES (${toNum(created.id)}, TRUE)
  `;
  invalidateTransportesCache();
  return created;
}

export async function updateUnidad(
  unidadId: number,
  input: {
    placa?: string;
    aforoReferencial?: number;
    gpsDeviceId?: string | null;
    status?: 'ACTIVO' | 'MANTENIMIENTO' | 'FUERA_SERVICIO';
    active?: boolean;
  },
) {
  const sql = getSql();
  const [cur] = await sql`SELECT * FROM transportes.unidad WHERE id = ${unidadId} LIMIT 1`;
  if (!cur) throw new NotFoundError('Unidad no encontrada.');

  const [updated] = await sql`
    UPDATE transportes.unidad
    SET placa = ${input.placa?.trim().toUpperCase() ?? String(cur.placa)},
        aforo_referencial = ${input.aforoReferencial ?? toNum(cur.aforo_referencial, 80)},
        gps_device_id = ${input.gpsDeviceId === undefined ? (cur.gps_device_id ? String(cur.gps_device_id) : null) : input.gpsDeviceId},
        status = ${input.status ?? String(cur.status)},
        active = ${input.active ?? Boolean(cur.active)},
        updated_at = NOW()
    WHERE id = ${unidadId}
    RETURNING id, codigo, placa, aforo_referencial AS "aforoReferencial", gps_device_id AS "gpsDeviceId", status, active
  `;
  invalidateTransportesCache();
  return updated;
}

// =============================================================================
// Daily Trips (servicio_traslado), Auto-Generation, Suspensions & Replacement
// =============================================================================
function assertIsoDate(raw: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new BadRequestError('Fecha inválida. Usa formato YYYY-MM-DD.');
  }
  return raw;
}

/**
 * Idempotently creates daily `servicio_traslado` rows for every active `ruta_sentido`
 * on the given date, reusing the last assigned unit per variant (or active fleet fallback).
 */
export async function generarTrasladosParaFecha(fechaParam?: string | null): Promise<{
  fecha: string;
  creados: number;
  existentes: number;
  total: number;
}> {
  const fecha = assertIsoDate(fechaParam?.trim() || todayLima());
  const result = await getSql().begin(async (tx) => {
    // Advisory lock per date prevents duplicate trips under concurrent morning traffic
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`transportes_gen_${fecha}`}))`;

    const [period, sentidos, existing, lastAsigRows, activeAsigs] = await Promise.all([
      tx`SELECT id FROM core.academic_period WHERE active = TRUE LIMIT 1`,
      tx`
        SELECT rs.id AS ruta_sentido_id, r.slug
        FROM transportes.ruta_sentido rs
        JOIN transportes.ruta r ON r.id = rs.ruta_id
        WHERE r.active = TRUE AND rs.active = TRUE
        ORDER BY r.name ASC, rs.direction ASC
      `,
      tx`
        SELECT ruta_sentido_id
        FROM transportes.servicio_traslado
        WHERE fecha = ${fecha}::date
      `,
      tx`
        SELECT DISTINCT ON (ruta_sentido_id) ruta_sentido_id, asignacion_id
        FROM transportes.servicio_traslado
        WHERE asignacion_id IS NOT NULL
        ORDER BY ruta_sentido_id, fecha DESC, id DESC
      `,
      tx`
        SELECT a.id AS asignacion_id
        FROM transportes.asignacion_unidad a
        JOIN transportes.unidad u ON u.id = a.unidad_id
        WHERE a.active = TRUE AND u.active = TRUE
        ORDER BY u.codigo ASC, a.id ASC
      `,
    ]);

    const periodId = period[0] ? toNum(period[0].id) : null;
    const existingSet = new Set(existing.map((e) => toNum(e.ruta_sentido_id)));
    const lastAsigMap = new Map<number, number>();
    for (const row of lastAsigRows) {
      if (row.asignacion_id) lastAsigMap.set(toNum(row.ruta_sentido_id), toNum(row.asignacion_id));
    }
    const fallbackAsigs = activeAsigs.map((a) => toNum(a.asignacion_id));

    let creados = 0;
    let fallbackIdx = 0;
    for (const s of sentidos) {
      const rsId = toNum(s.ruta_sentido_id);
      if (existingSet.has(rsId)) continue;
      const asignacionId =
        lastAsigMap.get(rsId) ??
        (fallbackAsigs.length > 0 ? fallbackAsigs[fallbackIdx++ % fallbackAsigs.length] : null);
      await tx`
        INSERT INTO transportes.servicio_traslado (fecha, period_id, ruta_sentido_id, asignacion_id, estado_traslado)
        VALUES (${fecha}::date, ${periodId}, ${rsId}, ${asignacionId}, 'programado')
      `;
      creados++;
    }

    const existentes = existingSet.size;
    return { fecha, creados, existentes, total: existentes + creados };
  });

  if (result.creados > 0) {
    trasladosCache.delete(fecha);
  }
  return result;
}

export async function listTraslados(fechaParam?: string | null) {
  const fecha = assertIsoDate(fechaParam?.trim() || todayLima());
  const cached = trasladosCache.get(fecha);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const sql = getSql();
  const queryRows = () => sql`
    SELECT
      t.id, t.fecha::text AS fecha, t.estado_traslado AS "estadoTraslado",
      t.started_at AS "startedAt", t.closed_at AS "closedAt",
      rs.id AS "rutaSentidoId", rs.direction, rs.punto_uni AS "puntoUni",
      rs.hora_partida::text AS "horaPartida", rs.horario_por_confirmar AS "horarioPorConfirmar",
      rs.nota_horario AS "notaHorario",
      r.id AS "rutaId", r.slug AS "rutaSlug", r.name AS "rutaNombre", r.color_hex AS "colorHex",
      av.unidad_id AS "unidadId", av.unidad_codigo AS "unidadCodigo", av.unidad_placa AS "unidadPlaca",
      av.aforo_referencial AS "aforoReferencial", av.ocupacion_actual AS "ocupacionActual",
      av.porcentaje_aforo AS "porcentajeAforo", av.sobre_aforo AS "sobreAforo",
      pu.lat, pu.lon, pu.speed_kmh AS "speedKmh", pu.heading, pu.source, pu.updated_at AS "posUpdatedAt",
      s.motivo AS "suspensionMotivo"
    FROM transportes.servicio_traslado t
    JOIN transportes.ruta_sentido rs ON rs.id = t.ruta_sentido_id
    JOIN transportes.ruta r ON r.id = rs.ruta_id
    LEFT JOIN transportes.aforo_vivo av ON av.traslado_id = t.id
    LEFT JOIN transportes.posicion_unidad pu ON pu.traslado_id = t.id
    LEFT JOIN LATERAL (
      SELECT motivo FROM transportes.suspension WHERE traslado_id = t.id ORDER BY id DESC LIMIT 1
    ) s ON TRUE
    WHERE t.fecha = ${fecha}::date
    ORDER BY r.name ASC, rs.direction ASC
  `;

  let [umbralSinSenal, rows] = await Promise.all([
    getNumericParam('umbral_sin_senal_seg', 60, sql),
    queryRows(),
  ]);

  // Auto-create today's trips once if midnight rolled over with no manual generation
  if (rows.length === 0 && fecha === todayLima()) {
    const gen = await generarTrasladosParaFecha(fecha);
    if (gen.creados > 0) {
      rows = await queryRows();
    }
  }

  const nowMs = Date.now();
  const mapped = rows.map((r) => {
    const posUpdatedAt = r.posUpdatedAt ? new Date(String(r.posUpdatedAt)).getTime() : null;
    const ageSec = posUpdatedAt ? Math.max(0, Math.round((nowMs - posUpdatedAt) / 1000)) : null;
    return {
      id: toNum(r.id),
      fecha: String(r.fecha),
      estadoTraslado: String(r.estadoTraslado),
      startedAt: r.startedAt ? new Date(String(r.startedAt)).toISOString() : null,
      closedAt: r.closedAt ? new Date(String(r.closedAt)).toISOString() : null,
      rutaId: toNum(r.rutaId),
      rutaSentidoId: toNum(r.rutaSentidoId),
      rutaSlug: String(r.rutaSlug),
      rutaNombre: String(r.rutaNombre),
      colorHex: String(r.colorHex),
      direction: String(r.direction),
      puntoUni: String(r.puntoUni),
      horaPartida: hhmm(r.horaPartida),
      horarioPorConfirmar: Boolean(r.horarioPorConfirmar),
      notaHorario: r.notaHorario ? String(r.notaHorario) : null,
      unidadId: r.unidadId ? toNum(r.unidadId) : null,
      unidadCodigo: r.unidadCodigo ? String(r.unidadCodigo) : null,
      unidadPlaca: r.unidadPlaca ? String(r.unidadPlaca) : null,
      aforoReferencial: toNum(r.aforoReferencial, 80),
      ocupacionActual: toNum(r.ocupacionActual, 0),
      porcentajeAforo: Number(r.porcentajeAforo ?? 0),
      sobreAforo: Boolean(r.sobreAforo),
      suspensionMotivo: r.suspensionMotivo ? String(r.suspensionMotivo) : null,
      posicion:
        r.lat !== null && r.lat !== undefined
          ? {
              lat: Number(r.lat),
              lon: Number(r.lon),
              speedKmh: Number(r.speedKmh ?? 0),
              heading: Number(r.heading ?? 0),
              source: String(r.source ?? 'SIMULATED'),
              updatedAt: new Date(String(r.posUpdatedAt)).toISOString(),
              ageSec,
              sinSenal: ageSec !== null ? ageSec > umbralSinSenal : true,
            }
          : null,
    };
  });
  trasladosCache.set(fecha, { value: mapped, expiresAt: Date.now() + DEFAULT_LIVE_TTL_MS });
  return mapped;
}

export async function suspendTraslado(trasladoId: number, motivo: string, actor: string) {
  await getSql().begin(async (tx) => {
    const [t] = await tx`SELECT id FROM transportes.servicio_traslado WHERE id = ${trasladoId} LIMIT 1`;
    if (!t) throw new NotFoundError('Traslado no encontrado.');
    await tx`
      UPDATE transportes.servicio_traslado SET estado_traslado = 'suspendido' WHERE id = ${trasladoId}
    `;
    await tx`
      INSERT INTO transportes.suspension (traslado_id, motivo, created_by)
      VALUES (${trasladoId}, ${motivo.trim()}, ${actor})
    `;
    await tx`
      INSERT INTO audit.audit_event (actor_id, module_code, action, target_type, target_id, after_state)
      VALUES (${actor}, 'TRANSPORTES', 'SUSPENDER_TRASLADO', 'servicio_traslado', ${String(trasladoId)}, ${JSON.stringify({ motivo })}::jsonb)
    `;
  });
  invalidateTransportesCache();
  return { ok: true, trasladoId, estadoTraslado: 'suspendido' };
}

export async function updateTrasladoEstado(
  trasladoId: number,
  estado: 'programado' | 'en_curso' | 'cerrado' | 'cancelado' | 'suspendido',
) {
  const sql = getSql();
  const [updated] = await sql`
    UPDATE transportes.servicio_traslado
    SET estado_traslado = ${estado},
        started_at = CASE WHEN ${estado} = 'en_curso' AND started_at IS NULL THEN NOW() ELSE started_at END,
        closed_at = CASE WHEN ${estado} = 'cerrado' THEN NOW() ELSE closed_at END
    WHERE id = ${trasladoId}
    RETURNING id, estado_traslado AS "estadoTraslado"
  `;
  if (!updated) throw new NotFoundError('Traslado no encontrado.');
  invalidateTransportesCache();
  return updated;
}

export async function replaceTrasladoUnidad(
  trasladoId: number,
  nuevaUnidadId: number,
  descripcion: string,
  actor: string,
) {
  await getSql().begin(async (tx) => {
    const [t] = await tx`SELECT id FROM transportes.servicio_traslado WHERE id = ${trasladoId} LIMIT 1`;
    if (!t) throw new NotFoundError('Traslado no encontrado.');
    const [u] = await tx`SELECT id, codigo, placa FROM transportes.unidad WHERE id = ${nuevaUnidadId} LIMIT 1`;
    if (!u) throw new NotFoundError('Unidad de reemplazo no encontrada.');

    let [asig] = await tx`
      SELECT id FROM transportes.asignacion_unidad WHERE unidad_id = ${nuevaUnidadId} AND active = TRUE LIMIT 1
    `;
    if (!asig) {
      [asig] = await tx`
        INSERT INTO transportes.asignacion_unidad (unidad_id, active) VALUES (${nuevaUnidadId}, TRUE) RETURNING id
      `;
    }
    await tx`
      UPDATE transportes.servicio_traslado SET asignacion_id = ${toNum(asig.id)} WHERE id = ${trasladoId}
    `;
    await tx`
      INSERT INTO transportes.incidencia (traslado_id, tipo, descripcion, reemplazo_unidad_id, aprobado_por, aprobado_at)
      VALUES (${trasladoId}, 'AVERIA', ${descripcion.trim()}, ${nuevaUnidadId}, ${actor}, NOW())
    `;
  });
  invalidateTransportesCache();
  return { ok: true, trasladoId, nuevaUnidadId };
}

// =============================================================================
// GPS Telemetry (Hot Table + Cached Read)
// =============================================================================
export async function ingestPosicion(input: {
  trasladoId: number;
  lat: number;
  lon: number;
  speedKmh?: number;
  heading?: number;
  source?: 'HARDWARE' | 'DRIVER_APP' | 'SIMULATED';
}) {
  const sql = getSql();
  const [trip] = await sql`
    SELECT t.id, t.ruta_sentido_id, a.unidad_id
    FROM transportes.servicio_traslado t
    LEFT JOIN transportes.asignacion_unidad a ON a.id = t.asignacion_id
    WHERE t.id = ${input.trasladoId}
    LIMIT 1
  `;
  if (!trip) throw new NotFoundError('Traslado no encontrado.');
  if (!trip.unidad_id) throw new BadRequestError('El traslado no tiene unidad asignada.');
  const unidadId = toNum(trip.unidad_id);

  // Estimate nearest/next stop on route variant
  const stops = await sql`
    SELECT p.id, p.lat, p.lon, rp.seq_order
    FROM transportes.ruta_paradero rp
    JOIN transportes.paradero p ON p.id = rp.paradero_id
    WHERE rp.ruta_sentido_id = ${toNum(trip.ruta_sentido_id)} AND rp.active = TRUE
    ORDER BY rp.seq_order ASC
  `;
  let nearestId: number | null = null;
  let nearestDist = Number.POSITIVE_INFINITY;
  for (const s of stops) {
    const d = haversineMeters(input.lat, input.lon, Number(s.lat), Number(s.lon));
    if (d < nearestDist) {
      nearestDist = d;
      nearestId = toNum(s.id);
    }
  }
  const speedMs = Math.max(4.5, ((input.speedKmh ?? 22) * 1000) / 3600);
  const etaSec = Number.isFinite(nearestDist) ? Math.round(nearestDist / speedMs) : null;
  const source = input.source ?? 'SIMULATED';

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO transportes.posicion_unidad (
        traslado_id, unidad_id, lat, lon, speed_kmh, heading, current_stop_id, eta_next_stop_sec, source, updated_at
      ) VALUES (
        ${input.trasladoId}, ${unidadId}, ${input.lat}, ${input.lon}, ${input.speedKmh ?? 0}, ${input.heading ?? 0},
        ${nearestId}, ${etaSec}, ${source}, NOW()
      )
      ON CONFLICT (traslado_id) DO UPDATE SET
        unidad_id = EXCLUDED.unidad_id,
        lat = EXCLUDED.lat,
        lon = EXCLUDED.lon,
        speed_kmh = EXCLUDED.speed_kmh,
        heading = EXCLUDED.heading,
        current_stop_id = EXCLUDED.current_stop_id,
        eta_next_stop_sec = EXCLUDED.eta_next_stop_sec,
        source = EXCLUDED.source,
        updated_at = NOW()
    `;
    await tx`
      INSERT INTO transportes.posicion_historico (traslado_id, unidad_id, lat, lon, speed_kmh, heading, source)
      VALUES (${input.trasladoId}, ${unidadId}, ${input.lat}, ${input.lon}, ${input.speedKmh ?? 0}, ${input.heading ?? 0}, ${source})
    `;
    await tx`
      UPDATE transportes.servicio_traslado
      SET estado_traslado = 'en_curso', started_at = COALESCE(started_at, NOW())
      WHERE id = ${input.trasladoId} AND estado_traslado = 'programado'
    `;
  });

  livePosCache.delete(input.trasladoId);
  trasladosCache.clear();
  return { ok: true, trasladoId: input.trasladoId, currentStopId: nearestId, etaNextStopSec: etaSec };
}

export async function getLivePosicion(trasladoId: number): Promise<LivePosicionDto | null> {
  const hit = livePosCache.get(trasladoId);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }

  const sql = getSql();
  const [umbralSinSenal, rows] = await Promise.all([
    getNumericParam('umbral_sin_senal_seg', 60, sql),
    sql`
      SELECT
        pu.traslado_id, pu.unidad_id, pu.lat, pu.lon, pu.speed_kmh, pu.heading,
        pu.current_stop_id, pu.eta_next_stop_sec, pu.source, pu.updated_at,
        av.unidad_codigo, av.unidad_placa, av.aforo_referencial, av.ocupacion_actual,
        av.porcentaje_aforo, av.sobre_aforo
      FROM transportes.posicion_unidad pu
      LEFT JOIN transportes.aforo_vivo av ON av.traslado_id = pu.traslado_id
      WHERE pu.traslado_id = ${trasladoId}
      LIMIT 1
    `,
  ]);

  const r = rows[0];
  let value: LivePosicionDto | null = null;
  if (r) {
    const updatedMs = new Date(String(r.updated_at)).getTime();
    const ageSec = Math.max(0, Math.round((Date.now() - updatedMs) / 1000));
    value = {
      trasladoId: toNum(r.traslado_id),
      unidadId: toNum(r.unidad_id),
      unidadCodigo: String(r.unidad_codigo ?? ''),
      unidadPlaca: String(r.unidad_placa ?? ''),
      lat: Number(r.lat),
      lon: Number(r.lon),
      speedKmh: Number(r.speed_kmh ?? 0),
      heading: Number(r.heading ?? 0),
      currentStopId: r.current_stop_id ? toNum(r.current_stop_id) : null,
      etaNextStopSec: r.eta_next_stop_sec !== null && r.eta_next_stop_sec !== undefined ? toNum(r.eta_next_stop_sec) : null,
      source: String(r.source),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
      ageSec,
      sinSenal: ageSec > umbralSinSenal,
      aforoReferencial: toNum(r.aforo_referencial, 80),
      ocupacionActual: toNum(r.ocupacion_actual, 0),
      porcentajeAforo: Number(r.porcentaje_aforo ?? 0),
      sobreAforo: Boolean(r.sobre_aforo),
    };
  }

  livePosCache.set(trasladoId, { value, expiresAt: Date.now() + DEFAULT_LIVE_TTL_MS });
  return value;
}

// =============================================================================
// Boarding & Alighting Scanner (QR / Barcode / Manual — Aforo is NEVER blocking!)
// =============================================================================
export async function registrarLectura(input: {
  trasladoId: number;
  codigoEscaneado: string;
  tipo: 'SUBIDA' | 'BAJADA';
  paraderoId?: number | null;
  offlineClientId?: string | null;
  recordedBy?: string | null;
}) {
  const sql = getSql();
  const raw = input.codigoEscaneado.trim();

  // Check offline idempotency first
  if (input.offlineClientId) {
    const [prev] = await sql`
      SELECT id, res_embarque, motivo FROM transportes.embarque
      WHERE offline_client_id = ${input.offlineClientId} LIMIT 1
    `;
    if (prev) {
      return {
        ok: String(prev.res_embarque) === 'verde',
        resEmbarque: String(prev.res_embarque),
        motivo: prev.motivo ? String(prev.motivo) : null,
        idempotentReplay: true,
      };
    }
  }

  const [trip] = await sql`
    SELECT id, estado_traslado FROM transportes.servicio_traslado WHERE id = ${input.trasladoId} LIMIT 1
  `;
  if (!trip) throw new NotFoundError('Traslado no encontrado.');

  if (String(trip.estado_traslado) === 'suspendido' || String(trip.estado_traslado) === 'cancelado' || String(trip.estado_traslado) === 'cerrado') {
    await sql`
      INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
      VALUES (${input.trasladoId}, NULL, ${input.paraderoId ?? null}, ${input.tipo}, 'QR', 'rojo', 'traslado_no_activo', ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
    `;
    return { ok: false, resEmbarque: 'rojo', motivo: 'traslado_no_activo', mensaje: 'El traslado no está activo.' };
  }

  // Decode code (QR opaque UNI-B1.* or barcode 1D student code)
  let metodo: 'QR' | 'BARCODE' = 'BARCODE';
  let studentId: number | null = null;
  let codAlumno: string | null = null;

  if (raw.startsWith('UNI-B1.')) {
    metodo = 'QR';
    const v = verifyBurraQrToken(raw);
    if (!v.ok) {
      await sql`
        INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
        VALUES (${input.trasladoId}, NULL, ${input.paraderoId ?? null}, ${input.tipo}, 'QR', 'rojo', ${v.motivo}, ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
      `;
      return {
        ok: false,
        resEmbarque: 'rojo',
        motivo: v.motivo,
        mensaje: v.motivo === 'qr_expirado' ? 'El QR expiró. Renuévalo en la app o usa tu carné.' : 'Código QR ilegible o inválido.',
      };
    }
    studentId = v.studentId;
    const [a] = await sql`SELECT cod_alumno FROM public.alumno WHERE id = ${studentId} LIMIT 1`;
    codAlumno = a ? String(a.cod_alumno) : null;
  } else {
    codAlumno = raw.toUpperCase();
    if (!/^[A-Z0-9]{7,10}$/.test(codAlumno)) {
      await sql`
        INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
        VALUES (${input.trasladoId}, NULL, ${input.paraderoId ?? null}, ${input.tipo}, 'BARCODE', 'rojo', 'codigo_ilegible', ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
      `;
      return { ok: false, resEmbarque: 'rojo', motivo: 'codigo_ilegible', mensaje: 'Código ilegible.' };
    }
    const [a] = await sql`SELECT id FROM public.alumno WHERE cod_alumno = ${codAlumno} LIMIT 1`;
    studentId = a ? toNum(a.id) : null;
  }

  if (!studentId || !codAlumno) {
    await sql`
      INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
      VALUES (${input.trasladoId}, NULL, ${input.paraderoId ?? null}, ${input.tipo}, ${metodo}, 'rojo', 'codigo_ilegible', ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
    `;
    return { ok: false, resEmbarque: 'rojo', motivo: 'codigo_ilegible', mensaje: 'Estudiante no encontrado.' };
  }

  // Verify active enrollment (MATRICULADO)
  const profile = await getStudentFullProfile(codAlumno, undefined, sql);
  if (profile.academicStatus !== 'MATRICULADO') {
    await sql`
      INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
      VALUES (${input.trasladoId}, ${studentId}, ${input.paraderoId ?? null}, ${input.tipo}, ${metodo}, 'rojo', 'sin_matricula', ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
    `;
    return {
      ok: false,
      resEmbarque: 'rojo',
      motivo: 'sin_matricula',
      mensaje: 'Sin matrícula vigente en el periodo activo.',
      student: { codAlumno: profile.student.codAlumno, fullName: profile.student.fullName, facultadAbreviatura: profile.student.facultadAbreviatura },
    };
  }

  if (input.tipo === 'SUBIDA') {
    // Check duplicate boarding on same trip
    const [dup] = await sql`
      SELECT id FROM transportes.embarque
      WHERE traslado_id = ${input.trasladoId} AND id_alumno = ${studentId}
        AND tipo = 'SUBIDA' AND res_embarque = 'verde'
      LIMIT 1
    `;
    if (dup) {
      await sql`
        INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
        VALUES (${input.trasladoId}, ${studentId}, ${input.paraderoId ?? null}, 'SUBIDA', ${metodo}, 'rojo', 'ya_registrado', ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
      `;
      return {
        ok: false,
        resEmbarque: 'rojo',
        motivo: 'ya_registrado',
        mensaje: 'El estudiante ya registró subida en este bus.',
        student: { codAlumno: profile.student.codAlumno, fullName: profile.student.fullName, facultadAbreviatura: profile.student.facultadAbreviatura },
      };
    }

    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
        VALUES (${input.trasladoId}, ${studentId}, ${input.paraderoId ?? null}, 'SUBIDA', ${metodo}, 'verde', NULL, ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
      `;
      await tx`
        INSERT INTO transportes.viaje_estudiante (traslado_id, id_alumno, subida_at, paradero_subida_id, tipo_bajada)
        VALUES (${input.trasladoId}, ${studentId}, NOW(), ${input.paraderoId ?? null}, 'SIN_REGISTRO')
        ON CONFLICT (traslado_id, id_alumno) DO NOTHING
      `;
    });
  } else {
    // BAJADA
    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO transportes.embarque (traslado_id, id_alumno, paradero_id, tipo, metodo, res_embarque, motivo, offline_client_id, recorded_by)
        VALUES (${input.trasladoId}, ${studentId}, ${input.paraderoId ?? null}, 'BAJADA', ${metodo}, 'verde', NULL, ${input.offlineClientId ?? null}, ${input.recordedBy ?? null})
      `;
      await tx`
        UPDATE transportes.viaje_estudiante
        SET bajada_at = NOW(), paradero_bajada_id = ${input.paraderoId ?? null}, tipo_bajada = 'LECTURA'
        WHERE traslado_id = ${input.trasladoId} AND id_alumno = ${studentId}
      `;
    });
  }

  livePosCache.delete(input.trasladoId);
  trasladosCache.clear();
  feedCache = null;
  const [aforo] = await sql`
    SELECT aforo_referencial AS "aforoReferencial", ocupacion_actual AS "ocupacionActual",
           porcentaje_aforo AS "porcentajeAforo", sobre_aforo AS "sobreAforo"
    FROM transportes.aforo_vivo WHERE traslado_id = ${input.trasladoId} LIMIT 1
  `;
  const sobreAforo = Boolean(aforo?.sobreAforo);

  return {
    ok: true,
    resEmbarque: 'verde',
    motivo: null,
    mensaje:
      input.tipo === 'SUBIDA'
        ? sobreAforo
          ? 'Ingreso válido (unidad sobre aforo referencial — registrado para seguimiento).'
          : 'Ingreso válido.'
        : 'Bajada registrada.',
    student: {
      codAlumno: profile.student.codAlumno,
      fullName: profile.student.fullName,
      facultadAbreviatura: profile.student.facultadAbreviatura,
    },
    aforoVivo: aforo
      ? {
          aforoReferencial: toNum(aforo.aforoReferencial, 80),
          ocupacionActual: toNum(aforo.ocupacionActual, 0),
          porcentajeAforo: Number(aforo.porcentajeAforo ?? 0),
          sobreAforo,
        }
      : null,
  };
}

// =============================================================================
// Student Mobile Endpoints
// =============================================================================
export async function getStudentTransportProfile(codAlumno: string) {
  const sql = getSql();
  const [period, profile] = await Promise.all([
    getActivePeriod(sql),
    getStudentFullProfile(codAlumno, undefined, sql),
  ]);
  const [pref] = await sql`
    SELECT ruta_id AS "rutaId", paradero_id AS "paraderoId"
    FROM transportes.preferencia_estudiante
    WHERE id_alumno = ${profile.student.id}
    LIMIT 1
  `;
  return {
    serverNow: toLimaParts().isoLocal,
    period,
    habilitado: profile.academicStatus === 'MATRICULADO',
    motivo: profile.academicStatus === 'MATRICULADO' ? null : 'Sin matrícula vigente en el periodo activo.',
    preferencias: pref
      ? { rutaId: pref.rutaId ? toNum(pref.rutaId) : null, paraderoId: pref.paraderoId ? toNum(pref.paraderoId) : null }
      : { rutaId: null, paraderoId: null },
  };
}

export async function saveStudentPreferencias(studentId: number, rutaId: number | null, paraderoId: number | null) {
  await getSql()`
    INSERT INTO transportes.preferencia_estudiante (id_alumno, ruta_id, paradero_id, updated_at)
    VALUES (${studentId}, ${rutaId}, ${paraderoId}, NOW())
    ON CONFLICT (id_alumno) DO UPDATE SET
      ruta_id = EXCLUDED.ruta_id,
      paradero_id = EXCLUDED.paradero_id,
      updated_at = NOW()
  `;
  return { ok: true, rutaId, paraderoId };
}

export async function getStudentViajes(studentId: number) {
  const rows = await getSql()`
    SELECT
      v.id, v.traslado_id AS "trasladoId", v.subida_at AS "subidaAt", v.bajada_at AS "bajadaAt",
      v.tipo_bajada AS "tipoBajada",
      t.fecha::text AS fecha,
      rs.direction,
      r.name AS "rutaNombre", r.color_hex AS "colorHex",
      ps.name AS "paraderoSubida",
      pb.name AS "paraderoBajada"
    FROM transportes.viaje_estudiante v
    JOIN transportes.servicio_traslado t ON t.id = v.traslado_id
    JOIN transportes.ruta_sentido rs ON rs.id = t.ruta_sentido_id
    JOIN transportes.ruta r ON r.id = rs.ruta_id
    LEFT JOIN transportes.paradero ps ON ps.id = v.paradero_subida_id
    LEFT JOIN transportes.paradero pb ON pb.id = v.paradero_bajada_id
    WHERE v.id_alumno = ${studentId}
    ORDER BY v.subida_at DESC
    LIMIT 40
  `;
  return rows.map((r) => ({
    id: toNum(r.id),
    trasladoId: toNum(r.trasladoId),
    fecha: String(r.fecha),
    rutaNombre: String(r.rutaNombre),
    colorHex: String(r.colorHex),
    direction: String(r.direction),
    subidaAt: new Date(String(r.subidaAt)).toISOString(),
    paraderoSubida: r.paraderoSubida ? String(r.paraderoSubida) : 'Sin registro',
    bajadaAt: r.bajadaAt ? new Date(String(r.bajadaAt)).toISOString() : null,
    paraderoBajada: r.paraderoBajada ? String(r.paraderoBajada) : 'Sin registro',
    tipoBajada: String(r.tipoBajada),
  }));
}

export async function createAvisoParadero(
  trasladoId: number,
  studentId: number,
  paraderoId: number,
  tipo = 'EN_PARADERO',
) {
  await getSql()`
    INSERT INTO transportes.aviso_paradero (traslado_id, id_alumno, paradero_id, tipo)
    VALUES (${trasladoId}, ${studentId}, ${paraderoId}, ${tipo})
  `;
  return { ok: true, mensaje: 'Aviso enviado al conductor (no obliga a esperar).' };
}

export async function listAvisos(rutaId?: number | null, studentId?: number) {
  const sql = getSql();
  let allRows: Array<Record<string, unknown>>;
  if (avisosCache && avisosCache.expiresAt > Date.now()) {
    allRows = avisosCache.value;
  } else {
    allRows = (await sql`
      SELECT a.id, a.ruta_id AS "rutaId", r.name AS "rutaNombre", a.titulo, a.mensaje, a.severidad, a.activo, a.created_at AS "createdAt"
      FROM transportes.aviso a
      LEFT JOIN transportes.ruta r ON r.id = a.ruta_id
      WHERE a.activo = TRUE
      ORDER BY a.created_at DESC
      LIMIT 30
    `) as Array<Record<string, unknown>>;
    avisosCache = { value: allRows, expiresAt: Date.now() + DEFAULT_AVISOS_TTL_MS };
  }
  const rows = rutaId ? allRows.filter((r) => r.rutaId === null || toNum(r.rutaId) === rutaId) : allRows;

  let readIds = new Set<number>();
  if (studentId && rows.length > 0) {
    const ids = rows.map((r) => toNum(r.id));
    const reads = await sql`
      SELECT aviso_id FROM transportes.aviso_leido
      WHERE id_alumno = ${studentId} AND aviso_id IN ${sql(ids)}
    `;
    readIds = new Set(reads.map((x) => toNum(x.aviso_id)));
  }

  return rows.map((r) => ({
    id: toNum(r.id),
    rutaId: r.rutaId ? toNum(r.rutaId) : null,
    rutaNombre: r.rutaNombre ? String(r.rutaNombre) : 'Todas las rutas',
    titulo: String(r.titulo),
    mensaje: String(r.mensaje),
    severidad: String(r.severidad),
    activo: Boolean(r.activo),
    leido: readIds.has(toNum(r.id)),
    createdAt: new Date(String(r.createdAt)).toISOString(),
  }));
}

export async function createAviso(input: {
  rutaId?: number | null;
  titulo: string;
  mensaje: string;
  severidad?: 'INFO' | 'ALERTA' | 'URGENTE';
  createdBy: string;
}) {
  const [row] = await getSql()`
    INSERT INTO transportes.aviso (ruta_id, titulo, mensaje, severidad, activo, created_by)
    VALUES (${input.rutaId ?? null}, ${input.titulo.trim()}, ${input.mensaje.trim()}, ${input.severidad ?? 'INFO'}, TRUE, ${input.createdBy})
    RETURNING id, ruta_id AS "rutaId", titulo, mensaje, severidad, activo, created_at AS "createdAt"
  `;
  avisosCache = null;
  return row;
}

export async function markAvisoLeido(avisoId: number, studentId: number) {
  await getSql()`
    INSERT INTO transportes.aviso_leido (aviso_id, id_alumno)
    VALUES (${avisoId}, ${studentId})
    ON CONFLICT DO NOTHING
  `;
  return { ok: true };
}

export async function createPropuestaParadero(
  studentId: number,
  input: { rutaId?: number | null; nombre: string; referencia?: string | null; lat: number; lon: number },
) {
  const [row] = await getSql()`
    INSERT INTO transportes.propuesta_paradero (id_alumno, ruta_id, nombre, referencia, lat, lon)
    VALUES (${studentId}, ${input.rutaId ?? null}, ${input.nombre.trim()}, ${input.referencia ?? null}, ${input.lat}, ${input.lon})
    RETURNING id, estado, created_at AS "createdAt"
  `;
  return row;
}

export async function listPropuestasParadero() {
  const rows = await getSql()`
    SELECT p.id, p.ruta_id AS "rutaId", r.name AS "rutaNombre", p.nombre, p.referencia, p.lat, p.lon, p.estado, p.created_at AS "createdAt"
    FROM transportes.propuesta_paradero p
    LEFT JOIN transportes.ruta r ON r.id = p.ruta_id
    ORDER BY p.created_at DESC
    LIMIT 100
  `;
  return rows;
}

export async function getReportesResumen() {
  const sql = getSql();
  const [porRuta, sobreAforo, totalViajes] = await Promise.all([
    sql`
      SELECT r.name AS "rutaNombre", r.color_hex AS "colorHex", rs.direction,
             COUNT(e.id)::int AS subidas
      FROM transportes.ruta r
      JOIN transportes.ruta_sentido rs ON rs.ruta_id = r.id
      LEFT JOIN transportes.servicio_traslado t ON t.ruta_sentido_id = rs.id
      LEFT JOIN transportes.embarque e ON e.traslado_id = t.id AND e.tipo = 'SUBIDA' AND e.res_embarque = 'verde'
      WHERE r.active = TRUE
      GROUP BY r.name, r.color_hex, rs.direction
      ORDER BY r.name ASC, rs.direction ASC
    `,
    sql`
      SELECT traslado_id AS "trasladoId", fecha::text AS fecha, direction, unidad_codigo AS "unidadCodigo",
             aforo_referencial AS "aforoReferencial", ocupacion_actual AS "ocupacionActual",
             porcentaje_aforo AS "porcentajeAforo", sobre_aforo AS "sobreAforo"
      FROM transportes.aforo_vivo
      ORDER BY porcentaje_aforo DESC
      LIMIT 20
    `,
    sql`
      SELECT COUNT(*)::int AS total FROM transportes.viaje_estudiante
    `,
  ]);
  return {
    totalViajes: toNum(totalViajes[0]?.total, 0),
    porRuta,
    aforoEnVivo: sobreAforo,
  };
}

export async function getCentroControlFeed(): Promise<CentroControlFeedDto> {
  if (feedCache && feedCache.expiresAt > Date.now()) {
    return feedCache.value;
  }
  const sql = getSql();
  const hoy = todayLima();
  const [lecturas, esperando, rechazos, subidas] = await Promise.all([
    sql`
      SELECT
        e.id, e.traslado_id AS "trasladoId", r.name AS "rutaNombre", r.color_hex AS "colorHex",
        u.codigo AS "unidadCodigo", rs.direction, e.tipo, e.res_embarque AS "resEmbarque",
        e.motivo, p.name AS "paraderoNombre", a.cod_alumno AS "codAlumno", e.scanned_at AS "createdAt"
      FROM transportes.embarque e
      JOIN transportes.servicio_traslado t ON t.id = e.traslado_id
      JOIN transportes.ruta_sentido rs ON rs.id = t.ruta_sentido_id
      JOIN transportes.ruta r ON r.id = rs.ruta_id
      LEFT JOIN transportes.asignacion_unidad au ON au.id = t.asignacion_id
      LEFT JOIN transportes.unidad u ON u.id = au.unidad_id
      LEFT JOIN transportes.paradero p ON p.id = e.paradero_id
      LEFT JOIN public.alumno a ON a.id = e.id_alumno
      WHERE t.fecha = ${hoy}::date
      ORDER BY e.scanned_at DESC
      LIMIT 30
    `,
    sql`
      SELECT
        ap.traslado_id AS "trasladoId", ap.paradero_id AS "paraderoId",
        p.name AS "paraderoNombre", COUNT(DISTINCT ap.id_alumno)::int AS cantidad
      FROM transportes.aviso_paradero ap
      JOIN transportes.paradero p ON p.id = ap.paradero_id
      WHERE ap.created_at >= NOW() - INTERVAL '15 minutes'
      GROUP BY ap.traslado_id, ap.paradero_id, p.name
    `,
    sql`
      SELECT COALESCE(e.motivo, 'desconocido') AS motivo, COUNT(*)::int AS total
      FROM transportes.embarque e
      JOIN transportes.servicio_traslado t ON t.id = e.traslado_id
      WHERE t.fecha = ${hoy}::date AND e.res_embarque = 'rojo'
      GROUP BY e.motivo
      ORDER BY total DESC
    `,
    sql`
      SELECT COUNT(*)::int AS total
      FROM transportes.embarque e
      JOIN transportes.servicio_traslado t ON t.id = e.traslado_id
      WHERE t.fecha = ${hoy}::date AND e.tipo = 'SUBIDA' AND e.res_embarque = 'verde'
    `,
  ]);

  const value: CentroControlFeedDto = {
    ultimasLecturas: lecturas.map((x) => ({
      id: toNum(x.id),
      trasladoId: toNum(x.trasladoId),
      rutaNombre: String(x.rutaNombre),
      colorHex: String(x.colorHex),
      unidadCodigo: x.unidadCodigo ? String(x.unidadCodigo) : null,
      direction: String(x.direction),
      tipo: String(x.tipo),
      resEmbarque: String(x.resEmbarque),
      motivo: x.motivo ? String(x.motivo) : null,
      paraderoNombre: x.paraderoNombre ? String(x.paraderoNombre) : null,
      codAlumno: x.codAlumno ? String(x.codAlumno) : null,
      createdAt: new Date(String(x.createdAt)).toISOString(),
    })),
    esperandoPorParadero: esperando.map((x) => ({
      trasladoId: toNum(x.trasladoId),
      paraderoId: toNum(x.paraderoId),
      paraderoNombre: String(x.paraderoNombre),
      cantidad: toNum(x.cantidad, 0),
    })),
    rechazosHoy: rechazos.map((x) => ({
      motivo: String(x.motivo),
      total: toNum(x.total, 0),
    })),
    subidasHoyTotal: toNum(subidas[0]?.total, 0),
  };

  feedCache = { value, expiresAt: Date.now() + DEFAULT_LIVE_TTL_MS };
  return value;
}

// =============================================================================
// Staff & Role Grants Management (`core.role_grant` scope_area = 'TRANSPORTES')
// =============================================================================
export type TransportesRoleCode = 'ADMIN_TRANSPORTES' | 'OPERADOR_TRANSPORTES' | 'CONDUCTOR';

const TEMP_PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';

function generateTempPassword(length = 12): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += TEMP_PW_CHARS[bytes[i] % TEMP_PW_CHARS.length];
  }
  return out;
}

export async function listTransportesUsuarios() {
  const rows = await getSql()`
    SELECT
      u.id,
      u.username,
      u.nombre,
      u.apellido,
      u.rol AS "globalRol",
      u.contrasena_por_defecto AS "contrasenaPorDefecto",
      g.role_code AS "transportesRole",
      g.status AS "grantStatus"
    FROM public.usuarios u
    LEFT JOIN LATERAL (
      SELECT role_code, status
      FROM core.role_grant
      WHERE actor_id = u.username AND scope_area = 'TRANSPORTES'
      ORDER BY (CASE WHEN status = 'ACTIVE' THEN 0 ELSE 1 END), id DESC
      LIMIT 1
    ) g ON TRUE
    ORDER BY (CASE WHEN u.rol = 'ADMINISTRADOR' OR g.status = 'ACTIVE' THEN 0 ELSE 1 END), u.username ASC
  `;
  return rows.map((r) => ({
    id: toNum(r.id),
    username: String(r.username),
    nombre: String(r.nombre),
    apellido: String(r.apellido),
    globalRol: String(r.globalRol),
    contrasenaPorDefecto: Boolean(r.contrasenaPorDefecto),
    transportesRole: r.transportesRole ? String(r.transportesRole) : null,
    grantStatus: r.grantStatus ? String(r.grantStatus) : null,
    hasAccess: String(r.globalRol) === 'ADMINISTRADOR' || String(r.grantStatus) === 'ACTIVE',
  }));
}

export async function createTransportesUsuario(input: {
  username: string;
  nombre: string;
  apellido: string;
  roleCode: TransportesRoleCode;
  password?: string;
}) {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw new BadRequestError('Usuario inválido (usa 3–40 caracteres: letras, números, punto, guión).');
  }
  const customPw = input.password?.trim();
  if (customPw && customPw.length < 8) {
    throw new BadRequestError('La contraseña debe tener al menos 8 caracteres.');
  }
  const plainPassword = customPw || generateTempPassword(12);
  const hash = await bcrypt.hash(plainPassword, 10);

  const created = await getSql().begin(async (tx) => {
    const [exists] = await tx`SELECT id FROM public.usuarios WHERE LOWER(username) = ${username} LIMIT 1`;
    if (exists) {
      throw new ConflictError(`El usuario "${username}" ya existe. Asígnale permiso desde la lista.`);
    }
    const [userRow] = await tx`
      INSERT INTO public.usuarios (username, password, nombre, apellido, rol, contrasena_por_defecto)
      VALUES (${username}, ${hash}, ${input.nombre.trim()}, ${input.apellido.trim()}, 'USUARIO', ${!customPw})
      RETURNING id, username, nombre, apellido, rol
    `;
    await tx`
      INSERT INTO core.role_grant (actor_id, role_code, scope_area, status)
      VALUES (${username}, ${input.roleCode}, 'TRANSPORTES', 'ACTIVE')
    `;
    return userRow;
  });

  return {
    id: toNum(created.id),
    username: String(created.username),
    nombre: String(created.nombre),
    apellido: String(created.apellido),
    globalRol: String(created.rol),
    transportesRole: input.roleCode,
    grantStatus: 'ACTIVE',
    hasAccess: true,
    temporaryPassword: customPw ? null : plainPassword,
  };
}

export async function updateTransportesPermiso(
  rawUsername: string,
  input: { roleCode: TransportesRoleCode | null; active: boolean },
) {
  const username = rawUsername.trim();
  const sql = getSql();
  const [user] = await sql`SELECT id, username, rol FROM public.usuarios WHERE username = ${username} LIMIT 1`;
  if (!user) throw new NotFoundError('Usuario no encontrado.');

  if (!input.active && String(user.rol) === 'ADMINISTRADOR') {
    throw new BadRequestError('Un ADMINISTRADOR global mantiene acceso por política del sistema.');
  }

  await sql.begin(async (tx) => {
    await tx`
      UPDATE core.role_grant
      SET status = 'REVOKED', ends_at = NOW()
      WHERE actor_id = ${username} AND scope_area = 'TRANSPORTES' AND status = 'ACTIVE'
    `;
    if (input.active) {
      const roleCode = input.roleCode ?? 'OPERADOR_TRANSPORTES';
      await tx`
        INSERT INTO core.role_grant (actor_id, role_code, scope_area, status)
        VALUES (${username}, ${roleCode}, 'TRANSPORTES', 'ACTIVE')
      `;
    }
  });

  return {
    ok: true,
    username,
    transportesRole: input.active ? input.roleCode ?? 'OPERADOR_TRANSPORTES' : null,
    grantStatus: input.active ? 'ACTIVE' : 'REVOKED',
    hasAccess: String(user.rol) === 'ADMINISTRADOR' || input.active,
  };
}
