import crypto from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { getSql, toNum } from '../../db/client.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../db/errors.js';
import {
  addDaysToDateString,
  normalizeTimeString,
  timeToSeconds,
  todayLima,
  toLimaParts,
} from '../../lib/time.js';
import { aplicaEnFecha } from '../programacion/pl-redistribucion.js';

type SqlLike = Sql | TransactionSql;

export const ESTADO_RESERVADO = 1;
export const ESTADO_CONSUMIDO = 2;
export const ESTADO_PL_CONSUMIDO = 5;
export const ESTADO_CANCELADO_A_TIEMPO = 8;
export const ESTADO_INASISTENCIA = 9;

export interface AcademicPeriodDto {
  id: number;
  code: string;
  startsOn: string;
  endsOn: string;
  active: boolean;
}

export interface ServicePolicyDto {
  idTipoServicio: number;
  nombreServicio: string;
  requiereReserva: boolean;
  minutosAperturaSala: number;
  maxActivosSala: number;
  ttlSeleccionSeg: number;
  horaInicioReserva: string;
  horaFinReserva: string;
  horaInicioServicio: string;
  horaFinServicio: string;
  horaInicioCambio: string;
  horaFinCambio: string;
  horaInicioCancelacion: string;
  horaFinCancelacion: string;
  maxCambiosTurno: number;
  horaInicioTurnoLibre: string | null;
  habilitarSanciones: boolean;
}

export interface PaseLibreInfo {
  id: number;
  idTipoServicio: number;
  nombreServicio: string;
  diasSemana: string | null;
  aplicaHoy: boolean;
}

export type StudentProfileMode = 'ESTUDIANTE' | 'RESIDENTE' | 'SIN_MATRICULA';

export interface StudentFullProfile {
  student: {
    id: number;
    codAlumno: string;
    nombre: string;
    apellido: string;
    fullName: string;
    initials: string;
    email: string | null;
    facultad: string;
    facultadAbreviatura: string;
    especialidad: string;
    ciclo: number | null;
    creditos: number | null;
    sexo: string | null;
  };
  profileMode: StudentProfileMode;
  academicStatus: string;
  isResident: boolean;
  comedorEligible: boolean;
  eligibilityReason: string | null;
  paseLibreServicios: PaseLibreInfo[];
}

function hhmm(raw: unknown): string {
  const s = String(raw ?? '').trim();
  return s.length >= 5 ? s.slice(0, 5) : s;
}

function generateQrToken(): string {
  return `UNI-T1.${crypto.randomBytes(18).toString('base64url')}`;
}

function generateLeaseToken(): string {
  return crypto.randomBytes(20).toString('base64url');
}

export type SalaWindowState = 'NO_RESERVA' | 'BEFORE_SALA' | 'OPEN_SALA' | 'OPEN_RESERVA' | 'CLOSED';

function secondsToHhmm(totalSec: number): string {
  const clamped = Math.max(0, Math.min(23 * 3600 + 59 * 60, Math.floor(totalSec)));
  const hh = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const mm = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function computeSalaWindow(policy: ServicePolicyDto | null, nowTime: string): {
  openSalaTime: string;
  salaState: SalaWindowState;
  canQueue: boolean;
  canReserve: boolean;
} {
  if (!policy || !policy.requiereReserva) {
    return { openSalaTime: '--:--', salaState: 'NO_RESERVA', canQueue: false, canReserve: false };
  }
  const startReservaSec = timeToSeconds(normalizeTimeString(policy.horaInicioReserva));
  const openSalaSec = Math.max(0, startReservaSec - policy.minutosAperturaSala * 60);
  const endReservaSec = timeToSeconds(normalizeTimeString(policy.horaFinReserva));
  const nowSec = timeToSeconds(normalizeTimeString(nowTime));
  const openSalaTime = secondsToHhmm(openSalaSec);

  if (nowSec < openSalaSec) {
    return { openSalaTime, salaState: 'BEFORE_SALA', canQueue: false, canReserve: false };
  }
  if (nowSec < startReservaSec) {
    return { openSalaTime, salaState: 'OPEN_SALA', canQueue: true, canReserve: false };
  }
  if (nowSec <= endReservaSec) {
    return { openSalaTime, salaState: 'OPEN_RESERVA', canQueue: true, canReserve: true };
  }
  return { openSalaTime, salaState: 'CLOSED', canQueue: false, canReserve: false };
}

export function isTimeInWindow(nowTime: string, start: string, end: string): boolean {
  const nowSec = timeToSeconds(normalizeTimeString(nowTime));
  const startSec = timeToSeconds(normalizeTimeString(start));
  const endSec = timeToSeconds(normalizeTimeString(end));
  return nowSec >= startSec && nowSec <= endSec;
}

function initialsOf(nombre: string, apellido: string): string {
  const i1 = nombre.trim().charAt(0);
  const i2 = apellido.trim().charAt(0);
  return `${i1}${i2}`.toUpperCase() || 'U';
}

type CacheEntry<T> = { value: T; expiresAt: number };

const SHARED_CACHE_TTL_MS = 10_000;
const QUEUE_TICK_THROTTLE_MS = 1_500;

let activePeriodCache = new Map<string, CacheEntry<AcademicPeriodDto>>();
let policiesCache: CacheEntry<ServicePolicyDto[]> | null = null;
const dayMetaCache = new Map<string, CacheEntry<{
  dayStatusRow: { estado: unknown; nota: unknown } | null;
  progs: Array<Record<string, unknown>>;
  menuItemsMap: Map<number, Array<{ tipo: string; nombre: string; porcion: string; kcal: number; alergenos: string }>>;
  turnosRangeByProg: Map<number, { count: number; inicio: string; fin: string }>;
}>>();
const lastQueueTickMs = new Map<number, number>();

/**
 * Invalidates shared comedor read caches immediately after ERP mutations
 * (policies, periods, daily programming, turno sync, day status, or menu items).
 */
export function invalidateComedorCache(): void {
  activePeriodCache.clear();
  policiesCache = null;
  dayMetaCache.clear();
}

export async function getActivePeriod(
  sqlClient: SqlLike = getSql(),
  periodCode?: string | null,
): Promise<AcademicPeriodDto> {
  const key = periodCode?.trim().toUpperCase() || '__ACTIVE__';
  const useCache = sqlClient === getSql();
  if (useCache) {
    const hit = activePeriodCache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value;
    }
  }

  const rows = periodCode?.trim()
    ? await sqlClient`
        SELECT id, code, starts_on::text AS "startsOn", ends_on::text AS "endsOn", active
        FROM core.academic_period
        WHERE UPPER(code) = ${key}
        LIMIT 1
      `
    : await sqlClient`
        SELECT id, code, starts_on::text AS "startsOn", ends_on::text AS "endsOn", active
        FROM core.academic_period
        ORDER BY active DESC, starts_on DESC
        LIMIT 1
      `;

  const r = rows[0];
  if (!r) {
    throw new NotFoundError('No hay periodo académico configurado.');
  }
  const value: AcademicPeriodDto = {
    id: toNum(r.id),
    code: String(r.code),
    startsOn: String(r.startsOn),
    endsOn: String(r.endsOn),
    active: Boolean(r.active),
  };
  if (useCache) {
    activePeriodCache.set(key, { value, expiresAt: Date.now() + SHARED_CACHE_TTL_MS });
  }
  return value;
}

export async function getStudentFullProfile(
  codAlumno: string,
  periodCode?: string | null,
  sqlClient: SqlLike = getSql(),
  resolvedPeriod?: AcademicPeriodDto,
): Promise<StudentFullProfile> {
  const code = codAlumno.trim().toUpperCase();
  const period = resolvedPeriod ?? (await getActivePeriod(sqlClient, periodCode));
  const hoy = todayLima();

  const [alumnoRows, condRows, eligRows, plRows] = await Promise.all([
    sqlClient`
      SELECT
        a.id, a.cod_alumno, a.nombre, a.apellido, a.creditos, a.sexo, a.google_email, a.ciclo,
        f.nombre AS facultad_nombre, f.abreviatura AS facultad_abrev,
        e.especialidad AS especialidad_nombre
      FROM public.alumno a
      JOIN public.facultad f ON f.id = a.id_facultad
      JOIN public.especialidad e ON e.id = a.id_especialidad
      WHERE a.cod_alumno = ${code}
      LIMIT 1
    `,
    sqlClient`
      SELECT academic_status, is_resident, credits
      FROM core.student_condition
      WHERE student_code = ${code} AND period_id = ${period.id}
      LIMIT 1
    `,
    sqlClient`
      SELECT status, reason
      FROM core.module_eligibility
      WHERE student_code = ${code} AND period_id = ${period.id} AND module_code = 'COMEDOR'
      LIMIT 1
    `,
    sqlClient`
      SELECT p.id, p.id_tipo_servicio, ts.nombre AS servicio_nombre, p.dias_semana
      FROM public.pase_libre p
      JOIN public.tipo_servicio ts ON ts.id = p.id_tipo_servicio
      WHERE p.cod_alumno = ${code}
      ORDER BY p.id_tipo_servicio ASC
    `,
  ]);

  const alumnoRow = alumnoRows[0];
  if (!alumnoRow) {
    throw new NotFoundError('Estudiante no encontrado.');
  }
  const condRow = condRows[0];
  const eligRow = eligRows[0];

  const academicStatus = condRow ? String(condRow.academic_status) : 'NO_MATRICULADO';
  const isResident = condRow ? Boolean(condRow.is_resident) : false;
  const comedorEligible = eligRow
    ? String(eligRow.status) === 'ELIGIBLE'
    : academicStatus === 'MATRICULADO';

  const profileMode: StudentProfileMode = !comedorEligible || academicStatus !== 'MATRICULADO'
    ? 'SIN_MATRICULA'
    : isResident
      ? 'RESIDENTE'
      : 'ESTUDIANTE';

  const nombre = String(alumnoRow.nombre);
  const apellido = String(alumnoRow.apellido);

  return {
    student: {
      id: toNum(alumnoRow.id),
      codAlumno: String(alumnoRow.cod_alumno),
      nombre,
      apellido,
      fullName: `${nombre} ${apellido}`.trim(),
      initials: initialsOf(nombre, apellido),
      email: alumnoRow.google_email ? String(alumnoRow.google_email) : null,
      facultad: String(alumnoRow.facultad_nombre),
      facultadAbreviatura: String(alumnoRow.facultad_abrev),
      especialidad: String(alumnoRow.especialidad_nombre),
      ciclo: alumnoRow.ciclo !== null && alumnoRow.ciclo !== undefined ? toNum(alumnoRow.ciclo) : null,
      creditos:
        condRow?.credits !== null && condRow?.credits !== undefined
          ? toNum(condRow.credits)
          : alumnoRow.creditos !== null && alumnoRow.creditos !== undefined
            ? toNum(alumnoRow.creditos)
            : null,
      sexo: alumnoRow.sexo ? String(alumnoRow.sexo) : null,
    },
    profileMode,
    academicStatus,
    isResident,
    comedorEligible,
    eligibilityReason: eligRow?.reason ? String(eligRow.reason) : null,
    paseLibreServicios: plRows.map((p) => {
      const dias = p.dias_semana ? String(p.dias_semana) : null;
      return {
        id: toNum(p.id),
        idTipoServicio: toNum(p.id_tipo_servicio),
        nombreServicio: String(p.servicio_nombre),
        diasSemana: dias,
        aplicaHoy: aplicaEnFecha(dias, hoy),
      };
    }),
  };
}

export async function getAllServicePolicies(
  sqlClient: SqlLike = getSql(),
): Promise<ServicePolicyDto[]> {
  const useCache = sqlClient === getSql();
  if (useCache && policiesCache && policiesCache.expiresAt > Date.now()) {
    return policiesCache.value;
  }

  const rows = await sqlClient`
    SELECT
      sp.id_tipo_servicio AS "idTipoServicio",
      ts.nombre AS "nombreServicio",
      sp.requiere_reserva AS "requiereReserva",
      sp.minutos_apertura_sala AS "minutosAperturaSala",
      sp.max_activos_sala AS "maxActivosSala",
      sp.ttl_seleccion_seg AS "ttlSeleccionSeg",
      sp.hora_inicio_reserva::text AS "horaInicioReserva",
      sp.hora_fin_reserva::text AS "horaFinReserva",
      sp.hora_inicio_servicio::text AS "horaInicioServicio",
      sp.hora_fin_servicio::text AS "horaFinServicio",
      sp.hora_inicio_cambio::text AS "horaInicioCambio",
      sp.hora_fin_cambio::text AS "horaFinCambio",
      sp.hora_inicio_cancelacion::text AS "horaInicioCancelacion",
      sp.hora_fin_cancelacion::text AS "horaFinCancelacion",
      sp.max_cambios_turno AS "maxCambiosTurno",
      sp.hora_inicio_turno_libre::text AS "horaInicioTurnoLibre",
      sp.habilitar_sanciones AS "habilitarSanciones"
    FROM comedor.service_policy sp
    JOIN public.tipo_servicio ts ON ts.id = sp.id_tipo_servicio
    ORDER BY sp.id_tipo_servicio ASC
  `;
  const result = rows.map((r) => ({
    idTipoServicio: toNum(r.idTipoServicio),
    nombreServicio: String(r.nombreServicio),
    requiereReserva: Boolean(r.requiereReserva),
    minutosAperturaSala: toNum(r.minutosAperturaSala, 10),
    maxActivosSala: toNum(r.maxActivosSala, 50),
    ttlSeleccionSeg: toNum(r.ttlSeleccionSeg, 120),
    horaInicioReserva: hhmm(r.horaInicioReserva),
    horaFinReserva: hhmm(r.horaFinReserva),
    horaInicioServicio: hhmm(r.horaInicioServicio),
    horaFinServicio: hhmm(r.horaFinServicio),
    horaInicioCambio: hhmm(r.horaInicioCambio),
    horaFinCambio: hhmm(r.horaFinCambio),
    horaInicioCancelacion: hhmm(r.horaInicioCancelacion),
    horaFinCancelacion: hhmm(r.horaFinCancelacion),
    maxCambiosTurno: toNum(r.maxCambiosTurno, 1),
    horaInicioTurnoLibre: r.horaInicioTurnoLibre ? hhmm(r.horaInicioTurnoLibre) : null,
    habilitarSanciones: Boolean(r.habilitarSanciones),
  }));
  if (useCache) {
    policiesCache = { value: result, expiresAt: Date.now() + SHARED_CACHE_TTL_MS };
  }
  return result;
}

async function getPolicyForService(
  idTipoServicio: number,
  sqlClient: SqlLike,
): Promise<ServicePolicyDto> {
  const all = await getAllServicePolicies(sqlClient);
  const found = all.find((p) => p.idTipoServicio === idTipoServicio);
  if (!found) {
    throw new NotFoundError('No existe política configurada para este servicio.');
  }
  return found;
}

async function getMenuItemsByMenuIds(menuIds: number[], sqlClient: SqlLike) {
  const map = new Map<
    number,
    Array<{ tipo: string; nombre: string; porcion: string; kcal: number; alergenos: string }>
  >();
  if (menuIds.length === 0) return map;
  const rows = await sqlClient`
    SELECT id_menu, tipo, nombre, porcion, kcal, alergenos
    FROM comedor.menu_item
    WHERE id_menu IN ${sqlClient(menuIds)}
    ORDER BY id_menu ASC, orden ASC, id ASC
  `;
  for (const r of rows) {
    const idMenu = toNum(r.id_menu);
    const list = map.get(idMenu) ?? [];
    list.push({
      tipo: String(r.tipo),
      nombre: String(r.nombre),
      porcion: String(r.porcion ?? ''),
      kcal: toNum(r.kcal, 0),
      alergenos: String(r.alergenos ?? ''),
    });
    map.set(idMenu, list);
  }
  return map;
}

async function getSharedDayMetadata(fecha: string, sql: Sql) {
  const hit = dayMetaCache.get(fecha);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }

  const [dayStatusRows, progs] = await Promise.all([
    sql`SELECT estado, nota FROM comedor.service_day_status WHERE fecha = ${fecha}::date LIMIT 1`,
    sql`
      SELECT
        ps.id,
        ps.id_tipo_servicio AS "idTipoServicio",
        ts.nombre AS "nombreServicio",
        ps.id_menu AS "idMenu",
        ps.raciones_virtual AS "racionesVirtual",
        ps.raciones_prog_libre AS "racionesProgLibre",
        ps.raciones_dispon_libre AS "racionesDisponLibre",
        ps.raciones_turno_libre AS "racionesTurnoLibre",
        ps.turno_libre_activo AS "turnoLibreActivo",
        m.nombre_plato AS "nombrePlato",
        m.energia, m.proteinas, m.lipidos, m.carbohidratos
      FROM public.programacion_servicio ps
      JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
      LEFT JOIN public.menu_diario m ON m.id = ps.id_menu
      WHERE ps.fecha_programacion = ${fecha}::date
      ORDER BY ps.id_tipo_servicio ASC
    `,
  ]);

  const menuIds = progs.map((p) => (p.idMenu ? toNum(p.idMenu) : 0)).filter((id) => id > 0);
  const progIds = progs.map((p) => toNum(p.id));

  const [menuItemsMap, tpRows] = await Promise.all([
    getMenuItemsByMenuIds(menuIds, sql),
    progIds.length > 0
      ? sql`
          SELECT
            id_programacion AS "idProgramacion",
            COUNT(*)::int AS cnt,
            MIN(hora_inicio)::text AS inicio,
            MAX(hora_fin)::text AS fin
          FROM public.turno_programado
          WHERE id_programacion IN ${sql(progIds)}
          GROUP BY id_programacion
        `
      : Promise.resolve([]),
  ]);

  const turnosRangeByProg = new Map<number, { count: number; inicio: string; fin: string }>();
  for (const r of tpRows) {
    turnosRangeByProg.set(toNum(r.idProgramacion), {
      count: toNum(r.cnt, 0),
      inicio: hhmm(r.inicio),
      fin: hhmm(r.fin),
    });
  }

  const value = {
    dayStatusRow: (dayStatusRows[0] as { estado: unknown; nota: unknown } | undefined) ?? null,
    progs: progs as unknown as Array<Record<string, unknown>>,
    menuItemsMap,
    turnosRangeByProg,
  };
  dayMetaCache.set(fecha, { value, expiresAt: Date.now() + SHARED_CACHE_TTL_MS });
  return value;
}

export async function getComedorHoy(
  codAlumno: string,
  periodCode?: string | null,
  fechaParam?: string | null,
  knownStudentId?: number,
) {
  const sql = getSql();
  const limaNow = toLimaParts();
  const fecha = fechaParam?.trim() || limaNow.date;

  // Fetch cached shared metadata + active period + policies in parallel
  const [period, policies, dayMeta] = await Promise.all([
    getActivePeriod(sql, periodCode),
    getAllServicePolicies(sql),
    getSharedDayMetadata(fecha, sql),
  ]);

  const { dayStatusRow, progs, menuItemsMap, turnosRangeByProg } = dayMeta;
  const policyMap = new Map(policies.map((p) => [p.idTipoServicio, p]));
  const progIds = progs.map((p) => toNum(p.id));

  const fetchTickets = (studentId: number) =>
    progIds.length > 0
      ? sql`
          SELECT
            t.id, t.id_programacion AS "idProgramacion", t.modalidad,
            t.id_area AS "idArea", ar.area AS "areaNombre",
            t.id_estado AS "idEstado", et.estado AS "estadoNombre",
            t.id_turno_programado AS "idTurnoProgramado",
            tp.numero AS "turnoNumero",
            tp.hora_inicio::text AS "horaInicio",
            tp.hora_fin::text AS "horaFin",
            t.qr_token AS "qrToken",
            t.qr_version AS "qrVersion",
            t.cambio_turno_count AS "cambioTurnoCount",
            t.canceled_at AS "canceledAt"
          FROM public.ticket_alumno t
          JOIN public.area_recepcion ar ON ar.id = t.id_area
          JOIN public.estado_ticket et ON et.id = t.id_estado
          JOIN public.turno_programado tp ON tp.id = t.id_turno_programado
          WHERE t.id_alumno = ${studentId}
            AND t.id_programacion IN ${sql(progIds)}
        `
      : Promise.resolve([]);

  // Fetch student-specific profile + live stock (+ tickets if knownStudentId passed) in ONE parallel burst
  const [profile, stockRows, prefetchedTicketRows] = await Promise.all([
    getStudentFullProfile(codAlumno, period.code, sql, period),
    progIds.length > 0
      ? sql`
          SELECT
            r.id_programacion AS "idProgramacion",
            r.id_area AS "idArea",
            ar.area AS "areaNombre",
            COALESCE(SUM(r.cant_registro_virtual), 0)::int AS available
          FROM public.racion r
          JOIN public.area_recepcion ar ON ar.id = r.id_area
          WHERE r.id_programacion IN ${sql(progIds)}
            AND UPPER(ar.area) NOT IN ('LIBRE', 'PUNTO RESIDENCIA')
          GROUP BY r.id_programacion, r.id_area, ar.area
          ORDER BY r.id_programacion ASC, r.id_area ASC
        `
      : Promise.resolve([]),
    knownStudentId ? fetchTickets(knownStudentId) : Promise.resolve(null),
  ]);

  const stockByProg = new Map<number, Array<{ idArea: number; areaNombre: string; available: number }>>();
  for (const s of stockRows) {
    const pid = toNum(s.idProgramacion);
    const list = stockByProg.get(pid) ?? [];
    list.push({
      idArea: toNum(s.idArea),
      areaNombre: String(s.areaNombre),
      available: toNum(s.available, 0),
    });
    stockByProg.set(pid, list);
  }

  const ticketsByProg = new Map<number, Record<string, unknown>>();
  const ticketRows = prefetchedTicketRows ?? (await fetchTickets(profile.student.id));
  for (const t of ticketRows) {
    ticketsByProg.set(toNum(t.idProgramacion), {
      id: toNum(t.id),
      modalidad: String(t.modalidad),
      idArea: toNum(t.idArea),
      areaNombre: String(t.areaNombre),
      idEstado: toNum(t.idEstado),
      estadoNombre: String(t.estadoNombre),
      idTurnoProgramado: toNum(t.idTurnoProgramado),
      turnoNumero: toNum(t.turnoNumero),
      timeRange: `${hhmm(t.horaInicio)} – ${hhmm(t.horaFin)}`,
      qrToken: t.qrToken ? String(t.qrToken) : null,
      qrVersion: toNum(t.qrVersion, 1),
      cambioTurnoCount: toNum(t.cambioTurnoCount, 0),
      canceledAt: t.canceledAt ? String(t.canceledAt) : null,
    });
  }

  const servicios = progs.map((p) => {
    const pid = toNum(p.id);
    const idTipoServicio = toNum(p.idTipoServicio);
    const policy = policyMap.get(idTipoServicio) ?? null;
    const stockAreas = stockByProg.get(pid) ?? [];
    const totalAvailable = stockAreas.reduce((a, s) => a + s.available, 0);
    const idMenu = p.idMenu ? toNum(p.idMenu) : 0;
    const plHoy = profile.paseLibreServicios.find(
      (pl) => pl.idTipoServicio === idTipoServicio && pl.aplicaHoy,
    );
    const ticket = ticketsByProg.get(pid) ?? null;
    const turnosInfo = turnosRangeByProg.get(pid) ?? null;

    const nowTime = limaNow.time;
    const salaWindow = computeSalaWindow(policy, nowTime);
    const canEnterSala =
      salaWindow.canQueue && profile.profileMode === 'ESTUDIANTE' && !plHoy && !ticket;

    const canChange =
      Boolean(ticket) &&
      Number((ticket as Record<string, unknown>).idEstado) === ESTADO_RESERVADO &&
      Number((ticket as Record<string, unknown>).cambioTurnoCount) < (policy?.maxCambiosTurno ?? 1) &&
      (policy ? isTimeInWindow(nowTime, policy.horaInicioCambio, policy.horaFinCambio) : false);

    const canCancel =
      Boolean(ticket) &&
      Number((ticket as Record<string, unknown>).idEstado) === ESTADO_RESERVADO &&
      (policy ? isTimeInWindow(nowTime, policy.horaInicioCancelacion, policy.horaFinCancelacion) : false);

    // Barcode is visually enabled only if student has valid right/ticket TODAY
    const barcodeEnabled =
      profile.comedorEligible &&
      (profile.isResident ||
        Boolean(plHoy) ||
        (policy ? !policy.requiereReserva : false) ||
        (ticket !== null && Number((ticket as Record<string, unknown>).idEstado) === ESTADO_RESERVADO));

    return {
      idProgramacion: pid,
      idTipoServicio,
      nombreServicio: String(p.nombreServicio),
      requiereReserva: policy ? policy.requiereReserva : true,
      policy,
      stockAreas,
      totalAvailable,
      racionesTurnoLibre: toNum(p.racionesTurnoLibre, 0),
      turnoLibreActivo: Boolean(p.turnoLibreActivo),
      hasPaseLibreHoy: Boolean(plHoy),
      barcodeEnabled,
      openSalaTime: salaWindow.openSalaTime,
      salaState: salaWindow.salaState,
      turnosCount: turnosInfo?.count ?? 0,
      turnosRange: turnosInfo ? `${turnosInfo.inicio} – ${turnosInfo.fin}` : null,
      canEnterSala,
      canChange,
      canCancel,
      menu: {
        idMenu: idMenu || null,
        nombrePlato: String(p.nombrePlato ?? ''),
        energia: toNum(p.energia, 0),
        proteinas: toNum(p.proteinas, 0),
        lipidos: toNum(p.lipidos, 0),
        carbohidratos: toNum(p.carbohidratos, 0),
        items: menuItemsMap.get(idMenu) ?? [],
      },
      ticket,
    };
  });

  return {
    fecha,
    serverTime: limaNow.isoLocal,
    serverTimeLima: limaNow.time,
    period,
    dayStatus: {
      estado: dayStatusRow ? String(dayStatusRow.estado) : 'NORMAL',
      nota: dayStatusRow?.nota ? String(dayStatusRow.nota) : null,
    },
    profile,
    servicios,
  };
}

export async function getMenuSemana(inicioParam?: string | null) {
  const sql = getSql();
  const inicio = inicioParam?.trim() || todayLima();
  const fin = addDaysToDateString(inicio, 5);

  const [statusRows, progRows] = await Promise.all([
    sql`
      SELECT fecha::text AS fecha, estado, nota
      FROM comedor.service_day_status
      WHERE fecha BETWEEN ${inicio}::date AND ${fin}::date
      ORDER BY fecha ASC
    `,
    sql`
      SELECT
        ps.fecha_programacion::text AS fecha,
        ps.id_tipo_servicio AS "idTipoServicio",
        ts.nombre AS "nombreServicio",
        m.nombre_plato AS "nombrePlato",
        m.energia, m.proteinas, m.lipidos, m.carbohidratos,
        ps.id_menu AS "idMenu"
      FROM public.programacion_servicio ps
      JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
      LEFT JOIN public.menu_diario m ON m.id = ps.id_menu
      WHERE ps.fecha_programacion BETWEEN ${inicio}::date AND ${fin}::date
      ORDER BY ps.fecha_programacion ASC, ps.id_tipo_servicio ASC
    `,
  ]);

  const statusByDate = new Map(statusRows.map((s) => [String(s.fecha), s]));
  const menuIds = progRows.map((p) => (p.idMenu ? toNum(p.idMenu) : 0)).filter((id) => id > 0);
  const itemsMap = await getMenuItemsByMenuIds(menuIds, sql);

  const days = [];
  for (let i = 0; i < 6; i++) {
    const fecha = addDaysToDateString(inicio, i);
    const st = statusByDate.get(fecha);
    const meals = progRows
      .filter((p) => String(p.fecha) === fecha)
      .map((p) => ({
        idTipoServicio: toNum(p.idTipoServicio),
        nombreServicio: String(p.nombreServicio),
        nombrePlato: String(p.nombrePlato ?? ''),
        energia: toNum(p.energia, 0),
        proteinas: toNum(p.proteinas, 0),
        lipidos: toNum(p.lipidos, 0),
        carbohidratos: toNum(p.carbohidratos, 0),
        items: itemsMap.get(p.idMenu ? toNum(p.idMenu) : 0) ?? [],
      }));

    days.push({
      fecha,
      estado: st ? String(st.estado) : meals.length > 0 ? 'NORMAL' : 'SIN_SERVICIO',
      nota: st?.nota ? String(st.nota) : null,
      meals,
    });
  }
  return { inicio, fin, days };
}

/**
 * Atomic sliding-window queue admission controller (`max_activos_sala`, default 50).
 * Always called under `pg_advisory_xact_lock(idProgramacion)`.
 */
async function advanceWaitingQueue(
  idProgramacion: number,
  maxActivos: number,
  ttlSeg: number,
  tx: SqlLike,
  allowAdmit = true,
): Promise<number> {
  await tx`SELECT pg_advisory_xact_lock(${idProgramacion})`;

  // 1. Expire stale ADMITTED entries
  await tx`
    UPDATE comedor.queue_entry
    SET status = 'EXPIRED', lease_token = NULL
    WHERE id_programacion = ${idProgramacion}
      AND status = 'ADMITTED'
      AND expires_at <= NOW()
  `;

  // 2. Count active ADMITTED entries
  const [cntRow] = await tx`
    SELECT COUNT(*)::int AS active
    FROM comedor.queue_entry
    WHERE id_programacion = ${idProgramacion}
      AND status = 'ADMITTED'
      AND expires_at > NOW()
  `;
  const activeCount = toNum(cntRow?.active, 0);
  const openSlots = allowAdmit ? Math.max(0, maxActivos - activeCount) : 0;

  if (openSlots > 0) {
    const candidates = await tx`
      SELECT id FROM comedor.queue_entry
      WHERE id_programacion = ${idProgramacion}
        AND status = 'WAITING'
      ORDER BY seq_order ASC
      LIMIT ${openSlots}
    `;
    for (const cand of candidates) {
      const token = generateLeaseToken();
      await tx`
        UPDATE comedor.queue_entry
        SET status = 'ADMITTED',
            admitted_at = NOW(),
            expires_at = NOW() + (${ttlSeg}::int * INTERVAL '1 second'),
            lease_token = ${token}
        WHERE id = ${toNum(cand.id)}
      `;
    }
  }

  const [finalRow] = await tx`
    SELECT COUNT(*)::int AS active
    FROM comedor.queue_entry
    WHERE id_programacion = ${idProgramacion}
      AND status = 'ADMITTED'
      AND expires_at > NOW()
  `;
  return toNum(finalRow?.active, 0);
}

async function buildQueueStatusResponse(
  idProgramacion: number,
  idAlumno: number,
  policy: ServicePolicyDto,
  tx: SqlLike,
  forceAdvance = false,
) {
  const salaWindow = computeSalaWindow(policy, toLimaParts().time);
  const nowMs = Date.now();
  const lastTick = lastQueueTickMs.get(idProgramacion) ?? 0;
  let activeCount: number;

  if (forceAdvance || nowMs - lastTick >= QUEUE_TICK_THROTTLE_MS) {
    lastQueueTickMs.set(idProgramacion, nowMs);
    activeCount = await advanceWaitingQueue(
      idProgramacion,
      policy.maxActivosSala,
      policy.ttlSeleccionSeg,
      tx,
      salaWindow.canReserve,
    );
  } else {
    const [cntRow] = await tx`
      SELECT COUNT(*)::int AS active
      FROM comedor.queue_entry
      WHERE id_programacion = ${idProgramacion}
        AND status = 'ADMITTED'
        AND expires_at > NOW()
    `;
    activeCount = toNum(cntRow?.active, 0);
  }

  const [entry] = await tx`
    SELECT id, seq_order, status, joined_at, admitted_at, expires_at, lease_token
    FROM comedor.queue_entry
    WHERE id_programacion = ${idProgramacion} AND id_alumno = ${idAlumno}
    LIMIT 1
  `;

  const [waitingTotalRow] = await tx`
    SELECT COUNT(*)::int AS total
    FROM comedor.queue_entry
    WHERE id_programacion = ${idProgramacion} AND status IN ('WAITING', 'ADMITTED')
  `;
  const connectedCount = toNum(waitingTotalRow?.total, 0);

  if (!entry) {
    return {
      status: 'NOT_IN_QUEUE',
      position: null,
      activeCount,
      windowSize: policy.maxActivosSala,
      connectedCount,
      estimatedWaitSec: null,
      leaseToken: null,
      expiresAt: null,
      joinedAt: null,
    };
  }

  let position: number | null = null;
  let estimatedWaitSec: number | null = null;
  if (String(entry.status) === 'WAITING') {
    const [posRow] = await tx`
      SELECT COUNT(*)::int AS ahead
      FROM comedor.queue_entry
      WHERE id_programacion = ${idProgramacion}
        AND status = 'WAITING'
        AND seq_order <= ${String(entry.seq_order)}::bigint
    `;
    position = toNum(posRow?.ahead, 1);
    const waves = Math.ceil(position / Math.max(1, policy.maxActivosSala));
    estimatedWaitSec = waves * Math.min(45, Math.max(15, Math.floor(policy.ttlSeleccionSeg / 3)));
  }

  return {
    status: String(entry.status),
    position,
    activeCount,
    windowSize: policy.maxActivosSala,
    connectedCount,
    estimatedWaitSec,
    leaseToken: String(entry.status) === 'ADMITTED' && entry.lease_token ? String(entry.lease_token) : null,
    expiresAt: entry.expires_at ? new Date(String(entry.expires_at)).toISOString() : null,
    joinedAt: entry.joined_at ? new Date(String(entry.joined_at)).toISOString() : null,
  };
}

export async function enterWaitingRoom(codAlumno: string, idProgramacion: number) {
  return getSql().begin(async (tx) => {
    const [prog] = await tx`
      SELECT id, id_tipo_servicio AS "idTipoServicio", fecha_programacion::text AS "fechaProg"
      FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
    `;
    if (!prog) throw new NotFoundError('Programación no encontrada.');

    const policy = await getPolicyForService(toNum(prog.idTipoServicio), tx);
    if (!policy.requiereReserva) {
      throw new BadRequestError('Este servicio es por orden de llegada y no requiere sala de espera.');
    }

    const salaWindow = computeSalaWindow(policy, toLimaParts().time);
    if (salaWindow.salaState === 'BEFORE_SALA') {
      throw new BadRequestError(
        `La sala de espera abre a las ${salaWindow.openSalaTime} (reservas desde las ${policy.horaInicioReserva}).`,
        'WAITING_ROOM_NOT_OPEN',
      );
    }
    if (salaWindow.salaState === 'CLOSED') {
      throw new BadRequestError(
        `El horario de reserva ya cerró (${policy.horaInicioReserva} – ${policy.horaFinReserva}).`,
        'RESERVATION_WINDOW_CLOSED',
      );
    }

    const profile = await getStudentFullProfile(codAlumno, undefined, tx);
    if (profile.profileMode === 'SIN_MATRICULA') {
      throw new ForbiddenError('No tienes matrícula vigente en el periodo activo.');
    }
    if (profile.profileMode === 'RESIDENTE') {
      throw new BadRequestError('Los estudiantes residentes recogen en PUNTO RESIDENCIA sin sacar turno.');
    }

    const hasPl = profile.paseLibreServicios.some(
      (pl) => pl.idTipoServicio === toNum(prog.idTipoServicio) && aplicaEnFecha(pl.diasSemana, String(prog.fechaProg)),
    );
    if (hasPl) {
      throw new BadRequestError('Tienes Pase Libre para este servicio. No necesitas sacar turno.');
    }

    const [existingTicket] = await tx`
      SELECT id, id_estado FROM public.ticket_alumno
      WHERE id_alumno = ${profile.student.id} AND id_programacion = ${idProgramacion}
      LIMIT 1
    `;
    if (existingTicket) {
      const est = toNum(existingTicket.id_estado);
      if (est === ESTADO_CANCELADO_A_TIEMPO) {
        throw new ConflictError('Ya cancelaste esta comida hoy; no puedes volver a reservar.');
      }
      throw new ConflictError('Ya tienes un ticket registrado para este servicio.');
    }

    await tx`SELECT pg_advisory_xact_lock(${idProgramacion})`;

    const [existingEntry] = await tx`
      SELECT id, status FROM comedor.queue_entry
      WHERE id_programacion = ${idProgramacion} AND id_alumno = ${profile.student.id}
      LIMIT 1
    `;
    if (!existingEntry) {
      await tx`
        INSERT INTO comedor.queue_entry (id_programacion, id_alumno, status, joined_at)
        VALUES (${idProgramacion}, ${profile.student.id}, 'WAITING', NOW())
      `;
    } else if (String(existingEntry.status) === 'LEFT' || String(existingEntry.status) === 'EXPIRED') {
      // Re-enter at the back of the queue
      await tx`
        UPDATE comedor.queue_entry
        SET status = 'WAITING',
            seq_order = nextval('comedor.queue_entry_seq_order_seq'),
            joined_at = NOW(),
            admitted_at = NULL,
            expires_at = NULL,
            lease_token = NULL
        WHERE id = ${toNum(existingEntry.id)}
      `;
    }

    return buildQueueStatusResponse(idProgramacion, profile.student.id, policy, tx, true);
  });
}

export async function getWaitingRoomStatus(idAlumno: number, idProgramacion: number) {
  return getSql().begin(async (tx) => {
    const [prog] = await tx`
      SELECT id, id_tipo_servicio AS "idTipoServicio"
      FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
    `;
    if (!prog) throw new NotFoundError('Programación no encontrada.');
    const policy = await getPolicyForService(toNum(prog.idTipoServicio), tx);
    const salaWindow = computeSalaWindow(policy, toLimaParts().time);
    if (!salaWindow.canQueue) {
      throw new BadRequestError(
        `Fuera del horario de sala/reserva (${salaWindow.openSalaTime} – ${policy.horaFinReserva}).`,
        'RESERVATION_WINDOW_CLOSED',
      );
    }
    return buildQueueStatusResponse(idProgramacion, idAlumno, policy, tx, false);
  });
}

export async function leaveWaitingRoom(idAlumno: number, idProgramacion: number) {
  return getSql().begin(async (tx) => {
    const [prog] = await tx`
      SELECT id, id_tipo_servicio AS "idTipoServicio"
      FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
    `;
    if (!prog) throw new NotFoundError('Programación no encontrada.');
    const policy = await getPolicyForService(toNum(prog.idTipoServicio), tx);
    if (!isTimeInWindow(toLimaParts().time, policy.horaInicioReserva, policy.horaFinReserva)) {
      throw new BadRequestError(
        `Fuera del horario de reserva (${policy.horaInicioReserva} – ${policy.horaFinReserva}).`,
        'RESERVATION_WINDOW_CLOSED',
      );
    }

    await tx`SELECT pg_advisory_xact_lock(${idProgramacion})`;
    await tx`
      UPDATE comedor.queue_entry
      SET status = 'LEFT', lease_token = NULL, expires_at = NULL
      WHERE id_programacion = ${idProgramacion}
        AND id_alumno = ${idAlumno}
        AND status IN ('WAITING', 'ADMITTED')
    `;
    await advanceWaitingQueue(idProgramacion, policy.maxActivosSala, policy.ttlSeleccionSeg, tx);
    return { ok: true };
  });
}

export async function getDisponibilidadProgramacion(idProgramacion: number) {
  const sql = getSql();
  const [prog] = await sql`
    SELECT id, raciones_turno_libre, turno_libre_activo, fecha_programacion::text AS fecha, id_tipo_servicio
    FROM public.programacion_servicio
    WHERE id = ${idProgramacion}
    LIMIT 1
  `;
  if (!prog) throw new NotFoundError('Programación no encontrada.');

  const rows = await sql`
    SELECT
      r.id_area AS "idArea",
      ar.area AS "areaNombre",
      r.id_turno_programado AS "idTurnoProgramado",
      tp.numero AS "turnoNumero",
      tp.hora_inicio::text AS "horaInicio",
      tp.hora_fin::text AS "horaFin",
      r.cant_registro_virtual AS available,
      r.cant_programado AS capacity
    FROM public.racion r
    JOIN public.area_recepcion ar ON ar.id = r.id_area
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion}
      AND UPPER(ar.area) NOT IN ('LIBRE', 'PUNTO RESIDENCIA')
    ORDER BY r.id_area ASC, tp.numero ASC
  `;

  const areasMap = new Map<
    number,
    {
      idArea: number;
      areaNombre: string;
      totalAvailable: number;
      turnos: Array<{
        idTurnoProgramado: number;
        numero: number;
        timeRange: string;
        available: number;
        capacity: number;
      }>;
    }
  >();

  for (const r of rows) {
    const idArea = toNum(r.idArea);
    let area = areasMap.get(idArea);
    if (!area) {
      area = {
        idArea,
        areaNombre: String(r.areaNombre),
        totalAvailable: 0,
        turnos: [],
      };
      areasMap.set(idArea, area);
    }
    const avail = Math.max(0, toNum(r.available, 0));
    area.totalAvailable += avail;
    area.turnos.push({
      idTurnoProgramado: toNum(r.idTurnoProgramado),
      numero: toNum(r.turnoNumero),
      timeRange: `${hhmm(r.horaInicio)} – ${hhmm(r.horaFin)}`,
      available: avail,
      capacity: toNum(r.capacity, 0),
    });
  }

  return {
    idProgramacion,
    fecha: String(prog.fecha),
    racionesTurnoLibre: toNum(prog.raciones_turno_libre, 0),
    turnoLibreActivo: Boolean(prog.turno_libre_activo),
    areas: [...areasMap.values()],
  };
}

export async function reserveMobileTicket(
  codAlumno: string,
  input: {
    idProgramacion: number;
    idArea: number;
    idTurnoProgramado: number;
    leaseToken: string;
    idempotencyKey?: string | null;
  },
) {
  return getSql().begin(async (tx) => {
    const profile = await getStudentFullProfile(codAlumno, undefined, tx);
    if (profile.profileMode !== 'ESTUDIANTE') {
      throw new ForbiddenError('Solo estudiantes regulares matriculados pueden reservar turno.');
    }

    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const [prev] = await tx`
        SELECT status, result_ref FROM audit.operation_request
        WHERE actor_id = ${profile.student.codAlumno}
          AND operation = 'COMEDOR_RESERVAR'
          AND idempotency_key = ${idempotencyKey}
        LIMIT 1
      `;
      if (prev?.status === 'COMPLETED' && prev.result_ref) {
        return typeof prev.result_ref === 'string'
          ? JSON.parse(prev.result_ref)
          : prev.result_ref;
      }
    }

    const [prog] = await tx`
      SELECT id, id_tipo_servicio AS "idTipoServicio", fecha_programacion::text AS "fechaProg"
      FROM public.programacion_servicio WHERE id = ${input.idProgramacion} LIMIT 1
    `;
    if (!prog) throw new NotFoundError('Programación no encontrada.');
    const policy = await getPolicyForService(toNum(prog.idTipoServicio), tx);
    if (!isTimeInWindow(toLimaParts().time, policy.horaInicioReserva, policy.horaFinReserva)) {
      throw new BadRequestError(
        `Fuera del horario de reserva (${policy.horaInicioReserva} – ${policy.horaFinReserva}).`,
        'RESERVATION_WINDOW_CLOSED',
      );
    }

    await tx`SELECT pg_advisory_xact_lock(${input.idProgramacion})`;

    // Verify active lease in waiting room (sliding window of 50)
    const [qEntry] = await tx`
      SELECT id, status, lease_token, expires_at
      FROM comedor.queue_entry
      WHERE id_programacion = ${input.idProgramacion}
        AND id_alumno = ${profile.student.id}
      LIMIT 1
    `;
    if (
      !qEntry ||
      String(qEntry.status) !== 'ADMITTED' ||
      String(qEntry.lease_token) !== input.leaseToken ||
      new Date(String(qEntry.expires_at)).getTime() <= Date.now()
    ) {
      throw new ConflictError(
        'Tu turno en la sala de espera no está activo o ya expiró. Vuelve a ingresar a la cola.',
        'QUEUE_LEASE_INVALID',
      );
    }

    // Check existing ticket (including canceled — no re-reserve allowed!)
    const [existingTicket] = await tx`
      SELECT id, id_estado FROM public.ticket_alumno
      WHERE id_alumno = ${profile.student.id} AND id_programacion = ${input.idProgramacion}
      LIMIT 1
    `;
    if (existingTicket) {
      throw new ConflictError(
        toNum(existingTicket.id_estado) === ESTADO_CANCELADO_A_TIEMPO
          ? 'Ya cancelaste esta comida hoy; no puedes volver a reservar.'
          : 'Ya tienes un ticket emitido para esta comida.',
      );
    }

    // Decrement virtual slot stock atomically
    const [dec] = await tx`
      UPDATE public.racion
      SET cant_registro_virtual = cant_registro_virtual - 1
      WHERE id_programacion = ${input.idProgramacion}
        AND id_area = ${input.idArea}
        AND id_turno_programado = ${input.idTurnoProgramado}
        AND cant_registro_virtual > 0
      RETURNING id
    `;
    if (!dec) {
      throw new ConflictError('El turno seleccionado se agotó. Elige otro horario disponible.', 'SLOT_SOLD_OUT');
    }

    const qrToken = generateQrToken();
    const nowLima = toLimaParts().pgTimestamp;

    const [created] = await tx`
      INSERT INTO public.ticket_alumno (
        fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado,
        qr_token, qr_version, cambio_turno_count
      ) VALUES (
        ${nowLima}::timestamp, 'VIRTUAL', ${profile.student.id}, ${input.idProgramacion},
        ${input.idArea}, ${ESTADO_RESERVADO}, ${input.idTurnoProgramado},
        ${qrToken}, 1, 0
      )
      RETURNING id
    `;
    const ticketId = toNum(created.id);

    await tx`
      INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
      VALUES (${ticketId}, ${ESTADO_RESERVADO}, ${input.idArea}, ${nowLima}::timestamp)
    `;

    // Mark queue entry RESERVED and immediately admit next waiter in the 50-slot window
    await tx`
      UPDATE comedor.queue_entry
      SET status = 'RESERVED', lease_token = NULL, expires_at = NULL
      WHERE id = ${toNum(qEntry.id)}
    `;
    await advanceWaitingQueue(input.idProgramacion, policy.maxActivosSala, policy.ttlSeleccionSeg, tx);

    const [tp] = await tx`
      SELECT numero, hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
      FROM public.turno_programado WHERE id = ${input.idTurnoProgramado} LIMIT 1
    `;
    const [ar] = await tx`SELECT area FROM public.area_recepcion WHERE id = ${input.idArea} LIMIT 1`;

    const result = {
      id: ticketId,
      idProgramacion: input.idProgramacion,
      idArea: input.idArea,
      areaNombre: String(ar?.area ?? input.idArea),
      idTurnoProgramado: input.idTurnoProgramado,
      turnoNumero: toNum(tp?.numero, 1),
      timeRange: `${hhmm(tp?.horaInicio)} – ${hhmm(tp?.horaFin)}`,
      qrToken,
      qrVersion: 1,
      cambioTurnoCount: 0,
      idEstado: ESTADO_RESERVADO,
      estadoNombre: 'Sin consumir',
    };

    if (idempotencyKey) {
      const reqHash = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
      await tx`
        INSERT INTO audit.operation_request (actor_id, operation, idempotency_key, request_hash, status, result_ref)
        VALUES (${profile.student.codAlumno}, 'COMEDOR_RESERVAR', ${idempotencyKey}, ${reqHash}, 'COMPLETED', ${JSON.stringify(result)}::jsonb)
        ON CONFLICT (actor_id, operation, idempotency_key) DO NOTHING
      `;
    }

    return result;
  });
}

export async function changeMobileTicketSlot(
  idAlumno: number,
  ticketId: number,
  input: { newAreaId: number; newTurnoProgramadoId: number },
) {
  return getSql().begin(async (tx) => {
    const [ticket] = await tx`
      SELECT
        t.id, t.id_alumno, t.id_programacion, t.id_area, t.id_turno_programado,
        t.id_estado, t.cambio_turno_count, t.qr_version,
        t.id_area_original, t.id_turno_original,
        ps.id_tipo_servicio, ps.fecha_programacion::text AS "fechaProg"
      FROM public.ticket_alumno t
      JOIN public.programacion_servicio ps ON ps.id = t.id_programacion
      WHERE t.id = ${ticketId} AND t.id_alumno = ${idAlumno}
      FOR UPDATE OF t
    `;
    if (!ticket) throw new NotFoundError('Ticket no encontrado.');
    if (toNum(ticket.id_estado) !== ESTADO_RESERVADO) {
      throw new ConflictError('Solo puedes cambiar un ticket activo sin consumir.');
    }

    const policy = await getPolicyForService(toNum(ticket.id_tipo_servicio), tx);
    const nowTime = toLimaParts().time;
    if (!isTimeInWindow(nowTime, policy.horaInicioCambio, policy.horaFinCambio)) {
      throw new BadRequestError(
        `Fuera del horario de cambio (${policy.horaInicioCambio} – ${policy.horaFinCambio}).`,
        'CHANGE_WINDOW_CLOSED',
      );
    }

    if (toNum(ticket.cambio_turno_count, 0) >= policy.maxCambiosTurno) {
      throw new ConflictError(
        `Ya utilizaste el máximo permitido de cambios (${policy.maxCambiosTurno}).`,
        'MAX_CHANGES_REACHED',
      );
    }

    const oldAreaId = toNum(ticket.id_area);
    const oldTurnoId = toNum(ticket.id_turno_programado);
    if (oldAreaId === input.newAreaId && oldTurnoId === input.newTurnoProgramadoId) {
      throw new BadRequestError('Selecciona un área o turno distinto al actual.');
    }

    const idProg = toNum(ticket.id_programacion);

    // 1. Reserve new slot first (fails fast if sold out)
    const [decNew] = await tx`
      UPDATE public.racion
      SET cant_registro_virtual = cant_registro_virtual - 1
      WHERE id_programacion = ${idProg}
        AND id_area = ${input.newAreaId}
        AND id_turno_programado = ${input.newTurnoProgramadoId}
        AND cant_registro_virtual > 0
      RETURNING id
    `;
    if (!decNew) {
      throw new ConflictError('El nuevo turno/área ya no tiene cupos disponibles.', 'SLOT_SOLD_OUT');
    }

    // 2. Return old slot to virtual pool
    await tx`
      UPDATE public.racion
      SET cant_registro_virtual = cant_registro_virtual + 1
      WHERE id_programacion = ${idProg}
        AND id_area = ${oldAreaId}
        AND id_turno_programado = ${oldTurnoId}
    `;

    // 3. Regenerate QR token so any previous screenshot is immediately invalidated
    const newQrToken = generateQrToken();
    const newVersion = toNum(ticket.qr_version, 1) + 1;
    const newChanges = toNum(ticket.cambio_turno_count, 0) + 1;

    await tx`
      UPDATE public.ticket_alumno
      SET id_area = ${input.newAreaId},
          id_turno_programado = ${input.newTurnoProgramadoId},
          id_area_original = COALESCE(id_area_original, ${oldAreaId}),
          id_turno_original = COALESCE(id_turno_original, ${oldTurnoId}),
          cambio_turno_count = ${newChanges},
          qr_token = ${newQrToken},
          qr_version = ${newVersion}
      WHERE id = ${ticketId}
    `;

    await tx`
      INSERT INTO audit.audit_event (actor_id, module_code, action, target_type, target_id, before_state, after_state)
      VALUES (
        ${String(idAlumno)}, 'COMEDOR', 'CAMBIO_TURNO', 'ticket_alumno', ${String(ticketId)},
        ${JSON.stringify({ idArea: oldAreaId, idTurno: oldTurnoId })}::jsonb,
        ${JSON.stringify({ idArea: input.newAreaId, idTurno: input.newTurnoProgramadoId, qrVersion: newVersion })}::jsonb
      )
    `;

    const [tp] = await tx`
      SELECT numero, hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
      FROM public.turno_programado WHERE id = ${input.newTurnoProgramadoId} LIMIT 1
    `;
    const [ar] = await tx`SELECT area FROM public.area_recepcion WHERE id = ${input.newAreaId} LIMIT 1`;

    return {
      id: ticketId,
      idArea: input.newAreaId,
      areaNombre: String(ar?.area ?? input.newAreaId),
      idTurnoProgramado: input.newTurnoProgramadoId,
      turnoNumero: toNum(tp?.numero, 1),
      timeRange: `${hhmm(tp?.horaInicio)} – ${hhmm(tp?.horaFin)}`,
      qrToken: newQrToken,
      qrVersion: newVersion,
      cambioTurnoCount: newChanges,
    };
  });
}

export async function cancelMobileTicket(idAlumno: number, ticketId: number) {
  return getSql().begin(async (tx) => {
    const [ticket] = await tx`
      SELECT t.id, t.id_alumno, t.id_programacion, t.id_area, t.id_estado, ps.id_tipo_servicio
      FROM public.ticket_alumno t
      JOIN public.programacion_servicio ps ON ps.id = t.id_programacion
      WHERE t.id = ${ticketId} AND t.id_alumno = ${idAlumno}
      FOR UPDATE OF t
    `;
    if (!ticket) throw new NotFoundError('Ticket no encontrado.');
    if (toNum(ticket.id_estado) !== ESTADO_RESERVADO) {
      throw new ConflictError('Solo puedes cancelar una reserva activa.');
    }

    const policy = await getPolicyForService(toNum(ticket.id_tipo_servicio), tx);
    const nowTime = toLimaParts().time;
    if (!isTimeInWindow(nowTime, policy.horaInicioCancelacion, policy.horaFinCancelacion)) {
      throw new BadRequestError(
        `Fuera del horario de cancelación (${policy.horaInicioCancelacion} – ${policy.horaFinCancelacion}).`,
        'CANCEL_WINDOW_CLOSED',
      );
    }

    const idProg = toNum(ticket.id_programacion);
    const nowLima = toLimaParts().pgTimestamp;

    // 1. Mark ticket as CANCELADO_A_TIEMPO (8) — prevents re-reservation via UNIQUE(id_alumno, id_programacion)
    await tx`
      UPDATE public.ticket_alumno
      SET id_estado = ${ESTADO_CANCELADO_A_TIEMPO},
          canceled_at = NOW(),
          qr_token = NULL
      WHERE id = ${ticketId}
    `;

    // 2. Move freed ration directly into the Turno Libre pool
    await tx`
      UPDATE public.programacion_servicio
      SET raciones_turno_libre = raciones_turno_libre + 1
      WHERE id = ${idProg}
    `;

    await tx`
      INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
      VALUES (${ticketId}, ${ESTADO_CANCELADO_A_TIEMPO}, ${toNum(ticket.id_area)}, ${nowLima}::timestamp)
    `;

    return {
      ok: true,
      id: ticketId,
      estado: 'Cancelado a tiempo',
      message: 'Tu reserva fue cancelada y la ración pasó al Turno Libre. No podrás volver a reservar esta comida hoy.',
    };
  });
}

export async function getMiAsistencia(codAlumno: string, periodCode?: string | null) {
  const sql = getSql();
  const period = await getActivePeriod(sql, periodCode);
  const [alumno] = await sql`
    SELECT id FROM public.alumno WHERE UPPER(cod_alumno) = ${codAlumno.toUpperCase()} LIMIT 1
  `;
  if (!alumno) throw new NotFoundError('Estudiante no encontrado.');
  const idAlumno = toNum(alumno.id);

  const [countsRow] = await sql`
    SELECT
      COUNT(*) FILTER (WHERE t.id_estado IN (2, 3, 5, 6, 7))::int AS asistencias,
      COUNT(*) FILTER (WHERE t.id_estado = 8)::int AS cancelados,
      COUNT(*) FILTER (WHERE t.id_estado IN (4, 9))::int AS faltas,
      COUNT(*) FILTER (WHERE t.id_estado = 1 AND ps.fecha_programacion < ${todayLima()}::date)::int AS sin_consumir_pasados
    FROM public.ticket_alumno t
    JOIN public.programacion_servicio ps ON ps.id = t.id_programacion
    WHERE t.id_alumno = ${idAlumno}
      AND (ps.period_id = ${period.id} OR (ps.period_id IS NULL AND ps.fecha_programacion BETWEEN ${period.startsOn}::date AND ${period.endsOn}::date))
  `;

  const asistencias = toNum(countsRow?.asistencias, 0);
  const cancelados = toNum(countsRow?.cancelados, 0);
  const faltas = toNum(countsRow?.faltas, 0) + toNum(countsRow?.sin_consumir_pasados, 0);
  const totalReservas = asistencias + faltas;
  const attendancePct = totalReservas > 0 ? Math.round((asistencias / totalReservas) * 100) : 100;

  const detalles = await sql`
    SELECT
      t.id,
      ts.nombre AS servicio,
      ar.area AS area_nombre,
      tp.numero AS turno_numero,
      tp.hora_inicio::text AS hora_inicio,
      tp.hora_fin::text AS hora_fin,
      ps.fecha_programacion::text AS fecha,
      et.estado AS estado_nombre
    FROM public.ticket_alumno t
    JOIN public.programacion_servicio ps ON ps.id = t.id_programacion
    JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
    JOIN public.area_recepcion ar ON ar.id = t.id_area
    JOIN public.turno_programado tp ON tp.id = t.id_turno_programado
    JOIN public.estado_ticket et ON et.id = t.id_estado
    WHERE t.id_alumno = ${idAlumno}
      AND (ps.period_id = ${period.id} OR (ps.period_id IS NULL AND ps.fecha_programacion BETWEEN ${period.startsOn}::date AND ${period.endsOn}::date))
      AND (t.id_estado IN (4, 9) OR (t.id_estado = 1 AND ps.fecha_programacion < ${todayLima()}::date))
    ORDER BY ps.fecha_programacion DESC
    LIMIT 20
  `;

  const level =
    faltas === 0
      ? 'SIN_FALTAS'
      : faltas <= 2
        ? 'ADVERTENCIA'
        : faltas <= 4
          ? 'ALERTA'
          : 'CRITICA';

  return {
    period,
    informativo: true,
    asistencias,
    cancelados,
    faltas,
    totalReservas,
    attendancePct,
    level,
    detalleFaltas: detalles.map((d) => ({
      id: toNum(d.id),
      title: `${String(d.servicio)} · ${String(d.fecha)}`,
      detail: `Área ${String(d.area_nombre)} · Turno ${toNum(d.turno_numero)} (${hhmm(d.hora_inicio)}–${hhmm(d.hora_fin)}) · ${String(d.estado_nombre)}`,
    })),
    rules: [
      {
        badge: 'Es falta',
        isFault: true,
        title: 'Reservas y no vas',
        description: 'Si no asistes ni cancelas dentro de la ventana permitida, suma una inasistencia (registro informativo).',
      },
      {
        badge: 'Regla estricta',
        isFault: null,
        title: 'Solo en el turno elegido',
        description: 'Solo puedes ingresar en el área y turno vigente de tu ticket. Si cambiaste de turno, tu QR anterior queda inválido.',
      },
      {
        badge: 'No es falta',
        isFault: false,
        title: 'Cancelas a tiempo',
        description: 'Tu cupo pasa a la bolsa de Turno Libre y no suma falta, pero no podrás volver a reservar esa comida ese día.',
      },
      {
        badge: 'No se cuenta',
        isFault: null,
        title: 'Desayuno, Residente o Turno Libre',
        description: 'El desayuno es por orden de llegada, los residentes recogen en Punto Residencia y el Turno Libre no suma falta.',
      },
    ],
  };
}

export async function getAvisosComedor(codAlumno: string) {
  const rows = await getSql()`
    SELECT id, title, body, target_route, published_at
    FROM core.notice
    WHERE (module_code = 'COMEDOR' OR module_code IS NULL)
      AND (recipient_code IS NULL OR UPPER(recipient_code) = ${codAlumno.toUpperCase()})
    ORDER BY published_at DESC
    LIMIT 20
  `;
  return rows.map((r) => ({
    id: toNum(r.id),
    title: String(r.title),
    body: String(r.body),
    targetRoute: r.target_route ? String(r.target_route) : null,
    publishedAt: String(r.published_at),
  }));
}

/**
 * Unified door scanner validation (supports 1D barcode `cod_alumno` OR daily QR `UNI-T1.<token>`).
 * Enforces: strict assigned area & slot window, global Pase Libre pool (any area), PUNTO RESIDENCIA,
 * Turno Libre pool, and configurable `habilitar_sanciones` (false in Phase 1).
 */
export async function validarEscaneoPuerta(input: {
  codigoEscaneado: string;
  idProgramacion: number;
  idArea: number;
  turnoActualNumero?: number | null;
}) {
  return getSql().begin(async (tx) => {
    const raw = input.codigoEscaneado.trim();
    const isQr = raw.startsWith('UNI-T1.');

    const [prog] = await tx`
      SELECT
        ps.id, ps.id_tipo_servicio, ps.fecha_programacion::text AS fecha,
        ps.raciones_dispon_libre, ps.raciones_turno_libre, ps.turno_libre_activo,
        ts.nombre AS servicio_nombre
      FROM public.programacion_servicio ps
      JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
      WHERE ps.id = ${input.idProgramacion}
      FOR UPDATE OF ps
    `;
    if (!prog) throw new NotFoundError('Programación no encontrada.');

    const [areaRow] = await tx`
      SELECT id, area FROM public.area_recepcion WHERE id = ${input.idArea} LIMIT 1
    `;
    if (!areaRow) throw new NotFoundError('Área no encontrada.');
    const areaNombre = String(areaRow.area);
    const isPuntoResidencia = areaNombre.toUpperCase() === 'PUNTO RESIDENCIA';
    const policy = await getPolicyForService(toNum(prog.id_tipo_servicio), tx);

    let codAlumno: string;
    let qrTicketId: number | null = null;

    if (isQr) {
      const [tRow] = await tx`
        SELECT t.id, t.id_programacion, a.cod_alumno
        FROM public.ticket_alumno t
        JOIN public.alumno a ON a.id = t.id_alumno
        WHERE t.qr_token = ${raw}
        LIMIT 1
      `;
      if (!tRow) {
        return {
          ok: false,
          code: 'QR_INVALID_OR_EXPIRED',
          mensaje: 'QR inválido o reemplazado por un cambio de turno.',
        };
      }
      if (toNum(tRow.id_programacion) !== input.idProgramacion) {
        return {
          ok: false,
          code: 'QR_WRONG_DAY_SERVICE',
          mensaje: 'Este QR no corresponde al día o servicio seleccionado.',
        };
      }
      codAlumno = String(tRow.cod_alumno).toUpperCase();
      qrTicketId = toNum(tRow.id);
    } else {
      codAlumno = raw.toUpperCase();
    }

    const profile = await getStudentFullProfile(codAlumno, undefined, tx);
    const nowLima = toLimaParts().pgTimestamp;

    if (profile.profileMode === 'SIN_MATRICULA') {
      return {
        ok: false,
        code: 'NO_MATRICULADO',
        mensaje: 'El estudiante no tiene matrícula vigente en el periodo activo.',
        student: profile.student,
      };
    }

    // 1. RESIDENTE → only at PUNTO RESIDENCIA (no slot required)
    if (profile.isResident) {
      if (!isPuntoResidencia) {
        return {
          ok: false,
          code: 'USE_PUNTO_RESIDENCIA',
          mensaje: 'Estudiante residente: debe recoger su ración en PUNTO RESIDENCIA.',
          student: profile.student,
        };
      }
      const [existing] = await tx`
        SELECT id, id_estado FROM public.ticket_alumno
        WHERE id_alumno = ${profile.student.id} AND id_programacion = ${input.idProgramacion}
        LIMIT 1
      `;
      if (existing && toNum(existing.id_estado) === ESTADO_CONSUMIDO) {
        return { ok: false, code: 'ALREADY_CONSUMED', mensaje: 'El residente ya recogió esta comida hoy.', student: profile.student };
      }
      const [tp1] = await tx`
        SELECT id FROM public.turno_programado WHERE id_programacion = ${input.idProgramacion} ORDER BY numero ASC LIMIT 1
      `;
      let ticketId: number;
      if (!existing) {
        const [ins] = await tx`
          INSERT INTO public.ticket_alumno (fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado)
          VALUES (${nowLima}::timestamp, 'VIRTUAL', ${profile.student.id}, ${input.idProgramacion}, ${input.idArea}, ${ESTADO_CONSUMIDO}, ${toNum(tp1?.id)})
          RETURNING id
        `;
        ticketId = toNum(ins.id);
      } else {
        ticketId = toNum(existing.id);
        await tx`UPDATE public.ticket_alumno SET id_estado = ${ESTADO_CONSUMIDO}, id_area = ${input.idArea} WHERE id = ${ticketId}`;
      }
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${ticketId}, ${ESTADO_CONSUMIDO}, ${input.idArea}, ${nowLima}::timestamp)
      `;
      return { ok: true, code: 'RESIDENTE_OK', mensaje: 'Recojo de residente registrado.', student: profile.student, ticketId };
    }

    // 2. DESAYUNO (sin reserva, orden de llegada)
    if (!policy.requiereReserva) {
      const [existing] = await tx`
        SELECT id, id_estado FROM public.ticket_alumno
        WHERE id_alumno = ${profile.student.id} AND id_programacion = ${input.idProgramacion}
        LIMIT 1
      `;
      if (existing) {
        return { ok: false, code: 'ALREADY_CONSUMED', mensaje: 'Ya registró su ración de desayuno hoy.', student: profile.student };
      }
      const [tp1] = await tx`
        SELECT id FROM public.turno_programado WHERE id_programacion = ${input.idProgramacion} ORDER BY numero ASC LIMIT 1
      `;
      const [dec] = await tx`
        UPDATE public.racion
        SET cant_registro_virtual = GREATEST(0, cant_registro_virtual - 1),
            cant_recepcion = cant_recepcion + 1
        WHERE id = (
          SELECT id FROM public.racion
          WHERE id_programacion = ${input.idProgramacion} AND id_area = ${input.idArea}
          ORDER BY id_turno_programado ASC LIMIT 1
        )
        RETURNING id
      `;
      if (!dec) return { ok: false, code: 'AREA_EMPTY', mensaje: 'No hay raciones disponibles en esta área.' };
      const [ins] = await tx`
        INSERT INTO public.ticket_alumno (fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado)
        VALUES (${nowLima}::timestamp, 'VIRTUAL', ${profile.student.id}, ${input.idProgramacion}, ${input.idArea}, ${ESTADO_CONSUMIDO}, ${toNum(tp1?.id)})
        RETURNING id
      `;
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${toNum(ins.id)}, ${ESTADO_CONSUMIDO}, ${input.idArea}, ${nowLima}::timestamp)
      `;
      return { ok: true, code: 'DESAYUNO_OK', mensaje: 'Ingreso desayuno permitido.', student: profile.student, ticketId: toNum(ins.id) };
    }

    // 3. PASE LIBRE GLOBAL (any area!)
    const hasPL = profile.paseLibreServicios.some(
      (pl) => pl.idTipoServicio === toNum(prog.id_tipo_servicio) && aplicaEnFecha(pl.diasSemana, String(prog.fecha)),
    );
    if (hasPL) {
      const [existing] = await tx`
        SELECT id, id_estado FROM public.ticket_alumno
        WHERE id_alumno = ${profile.student.id} AND id_programacion = ${input.idProgramacion}
        LIMIT 1
      `;
      if (existing && [ESTADO_PL_CONSUMIDO, ESTADO_CONSUMIDO].includes(toNum(existing.id_estado))) {
        return { ok: false, code: 'PL_ALREADY_CONSUMED', mensaje: 'El alumno ya usó su Pase Libre en este servicio.', student: profile.student };
      }
      if (toNum(prog.raciones_dispon_libre, 0) <= 0) {
        return { ok: false, code: 'PL_POOL_EMPTY', mensaje: 'La bolsa global de Pase Libre está agotada.', student: profile.student };
      }
      const [tp1] = await tx`
        SELECT id FROM public.turno_programado WHERE id_programacion = ${input.idProgramacion} ORDER BY numero ASC LIMIT 1
      `;
      await tx`
        UPDATE public.programacion_servicio
        SET raciones_dispon_libre = GREATEST(0, raciones_dispon_libre - 1)
        WHERE id = ${input.idProgramacion}
      `;
      const [ins] = await tx`
        INSERT INTO public.ticket_alumno (fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado)
        VALUES (${nowLima}::timestamp, 'VIRTUAL', ${profile.student.id}, ${input.idProgramacion}, ${input.idArea}, ${ESTADO_PL_CONSUMIDO}, ${toNum(tp1?.id)})
        ON CONFLICT (id_alumno, id_programacion) DO UPDATE SET id_estado = ${ESTADO_PL_CONSUMIDO}, id_area = ${input.idArea}
        RETURNING id
      `;
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${toNum(ins.id)}, ${ESTADO_PL_CONSUMIDO}, ${input.idArea}, ${nowLima}::timestamp)
      `;
      return { ok: true, code: 'PASE_LIBRE_OK', mensaje: `Ingreso Pase Libre permitido (Área ${areaNombre}).`, student: profile.student, ticketId: toNum(ins.id) };
    }

    // 4. Ticket regular (validación estricta de ÁREA y TURNO EXACTO)
    const [ticket] = await tx`
      SELECT t.id, t.id_area, ar.area AS area_nombre, t.id_estado, t.id_turno_programado, tp.numero AS turno_numero, tp.hora_inicio::text, tp.hora_fin::text
      FROM public.ticket_alumno t
      JOIN public.area_recepcion ar ON ar.id = t.id_area
      JOIN public.turno_programado tp ON tp.id = t.id_turno_programado
      WHERE t.id_alumno = ${profile.student.id}
        AND t.id_programacion = ${input.idProgramacion}
      LIMIT 1
    `;

    if (ticket) {
      if (qrTicketId !== null && toNum(ticket.id) !== qrTicketId) {
        return { ok: false, code: 'QR_MISMATCH', mensaje: 'QR no coincide con el ticket vigente.' };
      }
      const estado = toNum(ticket.id_estado);
      if (estado === ESTADO_CANCELADO_A_TIEMPO) {
        return { ok: false, code: 'TICKET_CANCELED', mensaje: 'El estudiante canceló esta reserva a tiempo.', student: profile.student };
      }
      if (estado !== ESTADO_RESERVADO) {
        return { ok: false, code: 'ALREADY_CONSUMED', mensaje: 'El ticket ya fue consumido anteriormente.', student: profile.student };
      }
      if (toNum(ticket.id_area) !== input.idArea) {
        return {
          ok: false,
          code: 'WRONG_AREA',
          mensaje: `El ticket pertenece al Área ${String(ticket.area_nombre)}. Solo puede ingresar por esa área.`,
          student: profile.student,
        };
      }
      const turnoTicket = toNum(ticket.turno_numero);
      if (input.turnoActualNumero && input.turnoActualNumero !== turnoTicket) {
        return {
          ok: false,
          code: 'WRONG_SLOT',
          mensaje: `Solo puede ingresar en el Turno ${turnoTicket} (${hhmm(ticket.hora_inicio)}–${hhmm(ticket.hora_fin)}).`,
          student: profile.student,
        };
      }

      await tx`UPDATE public.ticket_alumno SET id_estado = ${ESTADO_CONSUMIDO} WHERE id = ${toNum(ticket.id)}`;
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${toNum(ticket.id)}, ${ESTADO_CONSUMIDO}, ${input.idArea}, ${nowLima}::timestamp)
      `;
      await tx`
        UPDATE public.racion
        SET cant_recepcion = cant_recepcion + 1
        WHERE id_programacion = ${input.idProgramacion}
          AND id_area = ${input.idArea}
          AND id_turno_programado = ${toNum(ticket.id_turno_programado)}
      `;
      return {
        ok: true,
        code: 'TICKET_OK',
        mensaje: `Ingreso permitido · Área ${areaNombre} · Turno ${turnoTicket}.`,
        student: profile.student,
        ticketId: toNum(ticket.id),
      };
    }

    // 5. Sin ticket → solo permitir si TURNO LIBRE está habilitado y queda stock en raciones_turno_libre
    if (Boolean(prog.turno_libre_activo) && toNum(prog.raciones_turno_libre, 0) > 0) {
      const [tp1] = await tx`
        SELECT id FROM public.turno_programado WHERE id_programacion = ${input.idProgramacion} ORDER BY numero DESC LIMIT 1
      `;
      await tx`
        UPDATE public.programacion_servicio
        SET raciones_turno_libre = raciones_turno_libre - 1
        WHERE id = ${input.idProgramacion}
      `;
      const [ins] = await tx`
        INSERT INTO public.ticket_alumno (fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado)
        VALUES (${nowLima}::timestamp, 'PRESENCIAL', ${profile.student.id}, ${input.idProgramacion}, ${input.idArea}, 4, ${toNum(tp1?.id)})
        RETURNING id
      `;
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${toNum(ins.id)}, 4, ${input.idArea}, ${nowLima}::timestamp)
      `;
      return {
        ok: true,
        code: 'TURNO_LIBRE_OK',
        mensaje: 'Ingreso permitido por Turno Libre.',
        student: profile.student,
        ticketId: toNum(ins.id),
      };
    }

    return {
      ok: false,
      code: 'NO_TICKET',
      mensaje: 'El estudiante no tiene ticket válido para este servicio.',
      student: profile.student,
    };
  });
}
