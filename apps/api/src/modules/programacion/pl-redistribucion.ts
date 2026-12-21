import type { Sql, TransactionSql } from 'postgres';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../db/errors.js';
import { normalizeTimeString } from '../../lib/time.js';

export type SqlLike = Sql | TransactionSql;

const DIAS_POR_DOW = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'] as const;
export type DiaAbreviatura = (typeof DIAS_POR_DOW)[number];
const TODOS_LOS_DIAS = 'LUN,MAR,MIE,JUE,VIE,SAB,DOM';

export interface EditarTurnoInput {
  numero: number;
  horaInicio: string;
  horaFin: string;
}

export interface ProgramacionHeaderState {
  id: number;
  idTipoServicio: number;
  fechaProgramacion: string;
  racionesPresencial: number;
  racionesVirtual: number;
  racionesProgLibre: number;
  racionesDisponLibre: number;
}

export interface AreaRow {
  id: number;
  area: string;
  capacidad: number | null;
  activo: boolean | null;
}

interface RacionOrderedRow {
  id: number;
  idArea: number;
  idTurnoProgramado: number;
  turnoNumero: number;
  cantProgramado: number;
  cantRegistroPresencial: number;
  cantRegistroVirtual: number;
  cantRecepcion: number;
  cantPaseLibre: number;
}

/**
 * Conflict raised when reducing rations would violate already issued tickets or virtual slots.
 */
export class RacionesConflictError extends ConflictError {
  public readonly minimoPresencial: number;
  public readonly minimoVirtual: number;

  constructor(message: string, minimoPresencial: number, minimoVirtual: number) {
    super(message, 'RACIONES_CONFLICT', {
      minimo_presencial: minimoPresencial,
      minimo_virtual: minimoVirtual,
    });
    this.minimoPresencial = minimoPresencial;
    this.minimoVirtual = minimoVirtual;
  }
}

/**
 * Maps a YYYY-MM-DD date string to its Spanish weekday abbreviation in UTC calendar arithmetic.
 */
export function toDiaAbreviatura(fechaStr: string): DiaAbreviatura {
  const [y, m, d] = fechaStr.slice(0, 10).split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return DIAS_POR_DOW[dow] ?? 'DOM';
}

/**
 * Returns true if the CSV `diasSemana` field includes the weekday of `fechaStr`.
 */
export function aplicaEnFecha(diasSemana: string | null | undefined, fechaStr: string): boolean {
  if (!diasSemana || diasSemana.trim().length === 0) {
    return false;
  }
  const diaAbrev = toDiaAbreviatura(fechaStr);
  return diasSemana
    .split(',')
    .map((token) => token.trim().toUpperCase())
    .includes(diaAbrev);
}

/**
 * Normalizes a CSV `diasSemana` input or falls back to all seven days when blank.
 */
export function calcularDiasSemana(diasSemana?: string | null): string {
  if (!diasSemana || diasSemana.trim().length === 0) {
    return TODOS_LOS_DIAS;
  }
  const valid = new Set<string>(DIAS_POR_DOW);
  const normalized = diasSemana
    .split(',')
    .map((token) => token.trim().toUpperCase())
    .filter((token) => valid.has(token));
  return normalized.length > 0 ? normalized.join(',') : TODOS_LOS_DIAS;
}

/**
 * SQL fragment predicate matching `dias_semana` against Postgres `EXTRACT(DOW FROM fecha)`.
 */
function buildDowLikeClause(colExpr: string, fechaExpr: string): string {
  return `(${colExpr} IS NOT NULL AND ${colExpr} <> '' AND (
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 1 AND UPPER(${colExpr}) LIKE '%LUN%') OR
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 2 AND UPPER(${colExpr}) LIKE '%MAR%') OR
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 3 AND UPPER(${colExpr}) LIKE '%MIE%') OR
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 4 AND UPPER(${colExpr}) LIKE '%JUE%') OR
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 5 AND UPPER(${colExpr}) LIKE '%VIE%') OR
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 6 AND UPPER(${colExpr}) LIKE '%SAB%') OR
    (EXTRACT(DOW FROM CAST(${fechaExpr} AS DATE)) = 0 AND UPPER(${colExpr}) LIKE '%DOM%')
  ))`;
}

export async function obtenerAreasProgramadasNormales(
  idProgramacion: number,
  sqlClient: SqlLike = getSql(),
): Promise<AreaRow[]> {
  const fromProgArea = await sqlClient<AreaRow[]>`
    SELECT a.id, a.area, a.capacidad, a.activo
    FROM public.programacion_area pa
    JOIN public.area_recepcion a ON a.id = pa.id_area
    WHERE pa.id_programacion = ${idProgramacion}
      AND LOWER(a.area) <> 'libre'
    ORDER BY a.id ASC
  `;
  if (fromProgArea.length > 0) {
    return fromProgArea;
  }

  return sqlClient<AreaRow[]>`
    SELECT DISTINCT a.id, a.area, a.capacidad, a.activo
    FROM public.racion r
    JOIN public.area_recepcion a ON a.id = r.id_area
    WHERE r.id_programacion = ${idProgramacion}
      AND LOWER(a.area) <> 'libre'
    ORDER BY a.id ASC
  `;
}

export async function contarConDerechoPorAreas(
  idTipoServicio: number,
  areasIds: number[] | null | undefined,
  fechaProg: string,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const dowSql = buildDowLikeClause('p.dias_semana', '$2');
  if (areasIds && areasIds.length > 0) {
    const rows = await sqlClient.unsafe<{ total: number }[]>(
      `SELECT COUNT(DISTINCT p.cod_alumno)::int AS total
       FROM public.pase_libre p
       WHERE p.id_tipo_servicio = $1
         AND p.id_area = ANY($3::int[])
         AND ${dowSql}`,
      [idTipoServicio, fechaProg, areasIds],
    );
    return toNum(rows[0]?.total, 0);
  }

  const rows = await sqlClient.unsafe<{ total: number }[]>(
    `SELECT COUNT(DISTINCT p.cod_alumno)::int AS total
     FROM public.pase_libre p
     WHERE p.id_tipo_servicio = $1
       AND ${dowSql}`,
    [idTipoServicio, fechaProg],
  );
  return toNum(rows[0]?.total, 0);
}

export async function contarPasesLibresPorAreaOnDate(
  idTipoServicio: number,
  idArea: number,
  fechaProg: string,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const dowSql = buildDowLikeClause('p.dias_semana', '$3');
  const rows = await sqlClient.unsafe<{ total: number }[]>(
    `SELECT COUNT(DISTINCT p.cod_alumno)::int AS total
     FROM public.pase_libre p
     WHERE p.id_tipo_servicio = $1
       AND p.id_area = $2
       AND ${dowSql}`,
    [idTipoServicio, idArea, fechaProg],
  );
  return toNum(rows[0]?.total, 0);
}

export async function contarPasesLibresConDerechoProgramacion(
  idProgramacion: number,
  idTipoServicio: number,
  fechaProg: string,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const areas = await obtenerAreasProgramadasNormales(idProgramacion, sqlClient);
  if (areas.length === 0) {
    return 0;
  }
  return contarConDerechoPorAreas(
    idTipoServicio,
    areas.map((a) => a.id),
    fechaProg,
    sqlClient,
  );
}

export function calcularTotalFisico(
  ps: Pick<ProgramacionHeaderState, 'racionesPresencial' | 'racionesVirtual' | 'racionesProgLibre'>,
): number {
  return ps.racionesPresencial + ps.racionesVirtual + ps.racionesProgLibre;
}

export function normalizarNuevoPL(
  totalFisicoObjetivo: number,
  nuevoPLSolicitado: number,
  yaUsados: number,
): number {
  const plAcotado = Math.max(yaUsados, nuevoPLSolicitado);
  return Math.min(plAcotado, totalFisicoObjetivo);
}

export function calcularCabeceraNormales(
  totalFisicoObjetivo: number,
  nuevoPL: number,
  virtualPreferido: number,
): { nuevoPresencial: number; nuevoVirtual: number } {
  const normalesTotales = Math.max(0, totalFisicoObjetivo - nuevoPL);
  const nuevoVirtual = Math.min(Math.max(0, virtualPreferido), normalesTotales);
  const nuevoPresencial = normalesTotales - nuevoVirtual;
  return { nuevoPresencial, nuevoVirtual };
}

async function fetchOrderedRaciones(
  idProgramacion: number,
  sqlClient: SqlLike,
): Promise<RacionOrderedRow[]> {
  const rows = await sqlClient`
    SELECT
      r.id,
      r.id_area AS "idArea",
      r.id_turno_programado AS "idTurnoProgramado",
      tp.numero AS "turnoNumero",
      r.cant_programado AS "cantProgramado",
      r.cant_registro_presencial AS "cantRegistroPresencial",
      r.cant_registro_virtual AS "cantRegistroVirtual",
      r.cant_recepcion AS "cantRecepcion",
      r.cant_pase_libre AS "cantPaseLibre"
    FROM public.racion r
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion}
    ORDER BY tp.numero ASC, r.id_area ASC, r.id ASC
  `;
  return rows.map((row) => ({
    id: toNum(row.id),
    idArea: toNum(row.idArea),
    idTurnoProgramado: toNum(row.idTurnoProgramado),
    turnoNumero: toNum(row.turnoNumero),
    cantProgramado: toNum(row.cantProgramado),
    cantRegistroPresencial: toNum(row.cantRegistroPresencial),
    cantRegistroVirtual: toNum(row.cantRegistroVirtual),
    cantRecepcion: toNum(row.cantRecepcion),
    cantPaseLibre: toNum(row.cantPaseLibre),
  }));
}

export async function clampRecepcionContraProgramado(
  idProgramacion: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const updated = await sqlClient`
    UPDATE public.racion
    SET cant_recepcion = LEAST(cant_recepcion, cant_programado)
    WHERE id_programacion = ${idProgramacion}
      AND cant_recepcion > cant_programado
    RETURNING id
  `;
  return updated.length;
}

export async function sincronizarPasesLibresPorArea(
  ps: Pick<ProgramacionHeaderState, 'id' | 'idTipoServicio' | 'fechaProgramacion' | 'racionesProgLibre'>,
  sqlClient: SqlLike = getSql(),
): Promise<void> {
  const raciones = await fetchOrderedRaciones(ps.id, sqlClient);
  if (raciones.length === 0) {
    return;
  }

  const areasPermitidas = await obtenerAreasProgramadasNormales(ps.id, sqlClient);
  const plPorArea = new Map<number, number>();

  if (ps.racionesProgLibre > 0 && areasPermitidas.length > 0) {
    for (const area of areasPermitidas) {
      const count = await contarPasesLibresPorAreaOnDate(
        ps.idTipoServicio,
        area.id,
        ps.fechaProgramacion,
        sqlClient,
      );
      if (count > 0) {
        plPorArea.set(area.id, count);
      }
    }
  } else if (ps.racionesProgLibre > 0) {
    const globalCount = await contarConDerechoPorAreas(
      ps.idTipoServicio,
      null,
      ps.fechaProgramacion,
      sqlClient,
    );
    if (globalCount > 0) {
      const minAreaId = [...new Set(raciones.map((r) => r.idArea))].sort((a, b) => a - b)[0];
      if (minAreaId !== undefined) {
        plPorArea.set(minAreaId, globalCount);
      }
    }
  }

  const byArea = new Map<number, RacionOrderedRow[]>();
  for (const r of raciones) {
    const group = byArea.get(r.idArea) ?? [];
    group.push(r);
    byArea.set(r.idArea, group);
  }

  for (const [areaId, rows] of byArea.entries()) {
    const ordered = [...rows].sort((a, b) => a.turnoNumero - b.turnoNumero || a.id - b.id);
    const tCount = ordered.length;
    const plArea = plPorArea.get(areaId) ?? 0;
    const plBase = Math.floor(plArea / tCount);
    const plRem = plArea % tCount;

    for (let j = 0; j < tCount; j++) {
      const cantPL = plBase + (j < plRem ? 1 : 0);
      await sqlClient`
        UPDATE public.racion
        SET cant_pase_libre = ${cantPL}
        WHERE id = ${ordered[j].id}
      `;
    }
  }
}

export async function editarRaciones(
  idProgramacion: number,
  nuevoPresencial: number,
  nuevoVirtual: number,
  sqlClient: SqlLike = getSql(),
): Promise<void> {
  const listaRaciones = await fetchOrderedRaciones(idProgramacion, sqlClient);
  if (listaRaciones.length === 0) {
    return;
  }

  const n = listaRaciones.length;
  const totalOriginal = nuevoPresencial + nuevoVirtual;
  const ratioP = totalOriginal > 0 ? nuevoPresencial / totalOriginal : 0.5;

  const pisoP: number[] = [];
  const pisoV: number[] = [];

  for (const r of listaRaciones) {
    const presencialDistOrig = Math.round(r.cantProgramado * ratioP);
    const virtualDistOrig = r.cantProgramado - presencialDistOrig;
    pisoP.push(Math.max(0, presencialDistOrig - r.cantRegistroPresencial));
    pisoV.push(Math.max(0, virtualDistOrig - r.cantRegistroVirtual));
  }

  const sumaPisosP = pisoP.reduce((acc, v) => acc + v, 0);
  const sumaPisosV = pisoV.reduce((acc, v) => acc + v, 0);

  if (nuevoPresencial < sumaPisosP) {
    throw new RacionesConflictError(
      `No se puede reducir raciones presenciales a ${nuevoPresencial}: ya se emitieron ${sumaPisosP} ticket(s) presencial(es). El mínimo permitido es ${sumaPisosP}.`,
      sumaPisosP,
      sumaPisosV,
    );
  }
  if (nuevoVirtual < sumaPisosV) {
    throw new RacionesConflictError(
      `No se puede reducir raciones virtuales a ${nuevoVirtual}: ya se usaron ${sumaPisosV} cupo(s) virtual(es). El mínimo permitido es ${sumaPisosV}.`,
      sumaPisosP,
      sumaPisosV,
    );
  }

  const disponibleP = nuevoPresencial - sumaPisosP;
  const disponibleV = nuevoVirtual - sumaPisosV;

  const baseExtraP = Math.floor(disponibleP / n);
  const restoP = disponibleP % n;
  const baseExtraV = Math.floor(disponibleV / n);
  const restoV = disponibleV % n;

  for (let i = 0; i < n; i++) {
    const regP = baseExtraP + (i < restoP ? 1 : 0);
    const regV = baseExtraV + (i < restoV ? 1 : 0);
    const newDistP = pisoP[i] + regP;
    const newDistV = pisoV[i] + regV;

    await sqlClient`
      UPDATE public.racion
      SET
        cant_programado = ${newDistP + newDistV},
        cant_registro_presencial = ${regP},
        cant_registro_virtual = ${regV}
      WHERE id = ${listaRaciones[i].id}
    `;
  }
}

export async function validarReduccionRaciones(
  ps: Pick<ProgramacionHeaderState, 'id' | 'racionesPresencial' | 'racionesVirtual'>,
  nuevoPresencialTotal: number,
  nuevoVirtual: number,
  nuevoPL: number,
  sqlClient: SqlLike = getSql(),
): Promise<void> {
  const filas = await fetchOrderedRaciones(ps.id, sqlClient);
  if (filas.length === 0) {
    return;
  }

  const cabP = ps.racionesPresencial;
  const cabPV = cabP + ps.racionesVirtual;

  let emitidosP = 0;
  let usadosV = 0;

  for (const r of filas) {
    const pOriginal = cabPV > 0 ? Math.round((r.cantProgramado * cabP) / cabPV) : r.cantProgramado;
    const vOriginal = r.cantProgramado - pOriginal;

    const [emRow] = await sqlClient`
      SELECT COUNT(*)::int AS total
      FROM public.ticket_alumno
      WHERE id_programacion = ${ps.id}
        AND id_turno_programado = ${r.idTurnoProgramado}
        AND id_area = ${r.idArea}
        AND id_estado IN (1, 2, 3)
    `;
    const emFila = toNum(emRow?.total, 0);
    const vUsadoFila = Math.max(0, vOriginal - r.cantRegistroVirtual);

    emitidosP += emFila;
    usadosV += vUsadoFila;
  }

  const nuevoPresencialNeto = nuevoPresencialTotal - nuevoPL;
  if (nuevoPresencialNeto < emitidosP) {
    throw new RacionesConflictError(
      `No se puede reducir las raciones presenciales a ${nuevoPresencialTotal}: ya hay ${emitidosP} ticket(s) presencial(es) emitido(s).`,
      emitidosP + nuevoPL,
      usadosV,
    );
  }
  if (nuevoVirtual < usadosV) {
    throw new RacionesConflictError(
      `No se puede reducir las raciones virtuales a ${nuevoVirtual}: ya se usaron ${usadosV} cupo(s) virtual(es).`,
      emitidosP + nuevoPL,
      usadosV,
    );
  }
}

export async function reemplazarTurnosYDistribuirRaciones(
  idProgramacion: number,
  nuevosTurnosReq: EditarTurnoInput[],
  sqlClient: SqlLike = getSql(),
): Promise<void> {
  const [progRow] = await sqlClient`
    SELECT
      id,
      id_tipo_servicio AS "idTipoServicio",
      TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
      raciones_presencial AS "racionesPresencial",
      raciones_virtual AS "racionesVirtual",
      raciones_prog_libre AS "racionesProgLibre",
      raciones_dispon_libre AS "racionesDisponLibre"
    FROM public.programacion_servicio
    WHERE id = ${idProgramacion}
    LIMIT 1
  `;
  if (!progRow) {
    throw new NotFoundError('Programación no encontrada.');
  }

  const [ticketExists] = await sqlClient`
    SELECT 1 FROM public.ticket_alumno WHERE id_programacion = ${idProgramacion} LIMIT 1
  `;
  if (ticketExists) {
    throw new ConflictError(
      'No se pueden recrear turnos/raciones porque ya hay tickets emitidos en esta programación.',
    );
  }

  const areas = await obtenerAreasProgramadasNormales(idProgramacion, sqlClient);
  const plPorAreaId = new Map<number, number>();
  const racionesProgLibre = toNum(progRow.racionesProgLibre, 0);

  if (racionesProgLibre > 0) {
    for (const area of areas) {
      const count = await contarPasesLibresPorAreaOnDate(
        toNum(progRow.idTipoServicio),
        area.id,
        String(progRow.fechaProgramacion),
        sqlClient,
      );
      if (count > 0) {
        plPorAreaId.set(area.id, count);
      }
    }
  }

  await sqlClient`DELETE FROM public.racion WHERE id_programacion = ${idProgramacion}`;
  await sqlClient`DELETE FROM public.turno_programado WHERE id_programacion = ${idProgramacion}`;

  const sortedInputs = [...nuevosTurnosReq].sort((a, b) => a.numero - b.numero);
  const insertedTurnos: Array<{ id: number; numero: number }> = [];

  for (const req of sortedInputs) {
    const horaInicio = normalizeTimeString(req.horaInicio);
    const horaFin = normalizeTimeString(req.horaFin);
    if (!horaInicio || !horaFin) {
      throw new BadRequestError('Formato de hora inválido en turno.');
    }
    const [tp] = await sqlClient`
      INSERT INTO public.turno_programado (numero, hora_inicio, hora_fin, id_programacion)
      VALUES (${req.numero}, ${horaInicio}, ${horaFin}, ${idProgramacion})
      RETURNING id, numero
    `;
    insertedTurnos.push({ id: toNum(tp.id), numero: toNum(tp.numero) });
  }

  if (areas.length === 0 || insertedTurnos.length === 0) {
    return;
  }

  await insertMatrixRaciones(
    idProgramacion,
    toNum(progRow.racionesPresencial) + racionesProgLibre,
    toNum(progRow.racionesVirtual),
    areas,
    insertedTurnos,
    plPorAreaId,
    sqlClient,
  );
}

/**
 * Populates the full `(area x turno)` ration grid using Largest Remainder Method and floor=1 against PL.
 */
export async function insertMatrixRaciones(
  idProgramacion: number,
  pBrutoTotal: number,
  vTotal: number,
  areas: AreaRow[],
  turnos: Array<{ id: number; numero: number }>,
  plPorAreaId: Map<number, number>,
  sqlClient: SqlLike,
): Promise<void> {
  const aCount = areas.length;
  const tCount = turnos.length;
  const pArea = Math.floor(pBrutoTotal / aCount);
  const pAreaRem = pBrutoTotal % aCount;
  const vArea = Math.floor(vTotal / aCount);
  const vAreaRem = vTotal % aCount;

  for (let ai = 0; ai < aCount; ai++) {
    const area = areas[ai];
    const pBrutoArea = pArea + (ai < pAreaRem ? 1 : 0);
    const vBrutoArea = vArea + (ai < vAreaRem ? 1 : 0);

    const pBase = Math.floor(pBrutoArea / tCount);
    const pRem = pBrutoArea % tCount;
    const pTurno = Array.from({ length: tCount }, (_, j) => pBase + (j < pRem ? 1 : 0));

    const plArea = plPorAreaId.get(area.id) ?? 0;
    let plPend = plArea;
    for (let j = tCount - 1; j >= 0 && plPend > 0; j--) {
      const disponible = pTurno[j] - 1;
      if (disponible <= 0) {
        continue;
      }
      const restar = Math.min(plPend, disponible);
      pTurno[j] -= restar;
      plPend -= restar;
    }

    const vBase = Math.floor(vBrutoArea / tCount);
    const vRem = vBrutoArea % tCount;
    const plBase = Math.floor(plArea / tCount);
    const plRem = plArea % tCount;

    for (let j = 0; j < tCount; j++) {
      const cantP = pTurno[j];
      const cantV = vBase + (j < vRem ? 1 : 0);
      const cantPL = plBase + (j < plRem ? 1 : 0);
      await sqlClient`
        INSERT INTO public.racion (
          id_programacion, id_area, id_turno_programado,
          cant_registro_presencial, cant_registro_virtual, cant_pase_libre,
          cant_recepcion, cant_programado
        ) VALUES (
          ${idProgramacion}, ${area.id}, ${turnos[j].id},
          ${cantP}, ${cantV}, ${cantPL}, 0, ${cantP + cantV}
        )
      `;
    }
  }
}

interface FloorMetrics {
  pisoSCByRacion: Map<number, number>;
  emitidosByRacion: Map<number, number>;
  scTotal: number;
  emitidosTotal: number;
  consumidoNormalAcum: number;
}

async function loadFloorMetrics(
  idProgramacion: number,
  filas: RacionOrderedRow[],
  sqlClient: SqlLike,
): Promise<FloorMetrics> {
  const pisoSCByRacion = new Map<number, number>();
  const emitidosByRacion = new Map<number, number>();
  let scTotal = 0;
  let emitidosTotal = 0;

  for (const r of filas) {
    const [scRow] = await sqlClient`
      SELECT COUNT(*)::int AS total
      FROM public.ticket_alumno t
      JOIN public.estado_ticket e ON e.id = t.id_estado
      WHERE t.id_programacion = ${idProgramacion}
        AND t.id_turno_programado = ${r.idTurnoProgramado}
        AND t.id_area = ${r.idArea}
        AND e.estado = 'Sin consumir'
    `;
    const [emRow] = await sqlClient`
      SELECT COUNT(*)::int AS total
      FROM public.ticket_alumno
      WHERE id_programacion = ${idProgramacion}
        AND id_turno_programado = ${r.idTurnoProgramado}
        AND id_area = ${r.idArea}
        AND id_estado IN (1, 2, 3)
    `;
    const scFila = toNum(scRow?.total, 0);
    const emFila = toNum(emRow?.total, 0);
    pisoSCByRacion.set(r.id, scFila);
    emitidosByRacion.set(r.id, emFila);
    scTotal += scFila;
    emitidosTotal += emFila;
  }

  const [consRow] = await sqlClient`
    SELECT COUNT(*)::int AS total
    FROM public.ticket_alumno
    WHERE id_programacion = ${idProgramacion}
      AND id_estado IN (2, 3, 4, 6)
  `;

  return {
    pisoSCByRacion,
    emitidosByRacion,
    scTotal,
    emitidosTotal,
    consumidoNormalAcum: toNum(consRow?.total, 0),
  };
}

function rebalanceRecepMatrix(
  recepFinal: number[][],
  pisoSC: number[][],
  progLimit: number[][],
  objetivoTotalRecep: number,
  aCount: number,
  tCount: number,
): void {
  let sumaRecep = 0;
  for (let i = 0; i < aCount; i++) {
    for (let j = 0; j < tCount; j++) {
      sumaRecep += recepFinal[i][j];
    }
  }
  let diff = objetivoTotalRecep - sumaRecep;

  while (diff > 0) {
    let moved = false;
    for (let i = 0; i < aCount && diff > 0; i++) {
      for (let j = 0; j < tCount && diff > 0; j++) {
        if (recepFinal[i][j] < progLimit[i][j]) {
          recepFinal[i][j]++;
          diff--;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  while (diff < 0) {
    let moved = false;
    for (let i = 0; i < aCount && diff < 0; i++) {
      for (let j = 0; j < tCount && diff < 0; j++) {
        if (recepFinal[i][j] > pisoSC[i][j]) {
          recepFinal[i][j]--;
          diff++;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

interface PVAdjustRow {
  racion: RacionOrderedRow;
  i: number;
  j: number;
  recep: number;
  pisoEm: number;
  baseP: number;
  frac: number;
}

function balancePresencialLrm(rows: PVAdjustRow[], cabeceraPnet: number): void {
  const sumaP = rows.reduce((acc, row) => acc + row.baseP, 0);
  const deltaP = cabeceraPnet - sumaP;
  if (rows.length === 0 || deltaP === 0) return;

  if (deltaP > 0) {
    let remaining = deltaP;
    const sorted = [...rows].sort((a, b) => b.frac - a.frac);
    for (const row of sorted) {
      if (remaining === 0) break;
      if (row.baseP < row.recep) {
        row.baseP++;
        remaining--;
      }
    }
    let k = 0;
    let guard = 0;
    while (remaining > 0 && guard < rows.length * 4) {
      const row = sorted[k % sorted.length];
      if (row.baseP < row.recep) {
        row.baseP++;
        remaining--;
      }
      k++;
      guard++;
    }
  } else {
    let toRemove = -deltaP;
    const sorted = [...rows].sort((a, b) => a.frac - b.frac);
    for (const row of sorted) {
      if (toRemove === 0) break;
      if (row.baseP > row.pisoEm) {
        row.baseP--;
        toRemove--;
      }
    }
    let k = 0;
    let guard = 0;
    while (toRemove > 0 && guard < rows.length * 4) {
      const row = sorted[k % sorted.length];
      if (row.baseP > row.pisoEm) {
        row.baseP--;
        toRemove--;
      }
      k++;
      guard++;
    }
  }
}

export async function ajustarCapacidadYDistribucionRespetandoTickets(
  ps: Pick<ProgramacionHeaderState, 'id' | 'racionesPresencial' | 'racionesVirtual'>,
  sqlClient: SqlLike = getSql(),
): Promise<void> {
  const filas = await fetchOrderedRaciones(ps.id, sqlClient);
  if (filas.length === 0) {
    return;
  }

  const metrics = await loadFloorMetrics(ps.id, filas, sqlClient);
  const cabeceraPnet = ps.racionesPresencial;
  const cabeceraV = ps.racionesVirtual;
  const cabeceraPV = cabeceraPnet + cabeceraV;

  let objetivoTotalRecep = Math.max(0, cabeceraPV - metrics.consumidoNormalAcum);
  objetivoTotalRecep = Math.max(objetivoTotalRecep, metrics.scTotal);
  objetivoTotalRecep = Math.min(objetivoTotalRecep, cabeceraPV);

  let objetivoP = Math.max(cabeceraPnet, metrics.emitidosTotal);
  objetivoP = Math.min(objetivoP, objetivoTotalRecep);
  const objetivoVRecep = Math.max(0, objetivoTotalRecep - objetivoP);

  const areas = [...new Set(filas.map((r) => r.idArea))].sort((a, b) => a - b);
  const turnos = [...new Map(filas.map((r) => [r.idTurnoProgramado, r.turnoNumero])).entries()]
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .map(([id]) => id);

  const aCount = areas.length;
  const tCount = turnos.length;
  const idxArea = new Map(areas.map((id, i) => [id, i]));
  const idxTurno = new Map(turnos.map((id, j) => [id, j]));

  const gridR: (RacionOrderedRow | null)[][] = Array.from({ length: aCount }, () => Array(tCount).fill(null));
  const pisoSC: number[][] = Array.from({ length: aCount }, () => Array(tCount).fill(0));
  const emitidos: number[][] = Array.from({ length: aCount }, () => Array(tCount).fill(0));

  for (const r of filas) {
    const i = idxArea.get(r.idArea)!;
    const j = idxTurno.get(r.idTurnoProgramado)!;
    gridR[i][j] = r;
    pisoSC[i][j] = metrics.pisoSCByRacion.get(r.id) ?? 0;
    emitidos[i][j] = metrics.emitidosByRacion.get(r.id) ?? 0;
  }

  const pProgTarget: number[][] = Array.from({ length: aCount }, () => Array(tCount).fill(0));
  const vProgTarget: number[][] = Array.from({ length: aCount }, () => Array(tCount).fill(0));
  const recepFinal: number[][] = Array.from({ length: aCount }, () => Array(tCount).fill(0));
  const progLimit: number[][] = Array.from({ length: aCount }, () => Array(tCount).fill(0));

  for (let i = 0; i < aCount; i++) {
    const pArea = Math.floor(cabeceraPnet / aCount) + (i < cabeceraPnet % aCount ? 1 : 0);
    const vArea = Math.floor(cabeceraV / aCount) + (i < cabeceraV % aCount ? 1 : 0);
    const vrArea = Math.floor(objetivoVRecep / aCount) + (i < objetivoVRecep % aCount ? 1 : 0);
    for (let j = 0; j < tCount; j++) {
      pProgTarget[i][j] = Math.floor(pArea / tCount) + (j < pArea % tCount ? 1 : 0);
      vProgTarget[i][j] = Math.floor(vArea / tCount) + (j < vArea % tCount ? 1 : 0);
      const vRec = Math.floor(vrArea / tCount) + (j < vrArea % tCount ? 1 : 0);
      const limit = pProgTarget[i][j] + vProgTarget[i][j];
      progLimit[i][j] = limit;
      recepFinal[i][j] = Math.max(pisoSC[i][j], Math.min(pProgTarget[i][j] + vRec, limit));
    }
  }

  rebalanceRecepMatrix(recepFinal, pisoSC, progLimit, objetivoTotalRecep, aCount, tCount);

  const pvRows: PVAdjustRow[] = [];
  for (let i = 0; i < aCount; i++) {
    for (let j = 0; j < tCount; j++) {
      const racion = gridR[i][j];
      if (!racion) continue;
      const totalTar = Math.max(0, pProgTarget[i][j] + vProgTarget[i][j]);
      const rp = totalTar > 0 ? pProgTarget[i][j] / totalTar : 0.5;
      const ideal = recepFinal[i][j] * rp;
      const floorVal = Math.floor(ideal);
      pvRows.push({
        racion,
        i,
        j,
        recep: recepFinal[i][j],
        pisoEm: emitidos[i][j],
        baseP: Math.max(emitidos[i][j], Math.min(floorVal, recepFinal[i][j])),
        frac: ideal - floorVal,
      });
    }
  }

  balancePresencialLrm(pvRows, cabeceraPnet);

  for (const row of pvRows) {
    const pEnFilaProg = row.baseP;
    const vEnFilaProg = vProgTarget[row.i][row.j];
    const newPdisp = Math.max(0, pEnFilaProg - emitidos[row.i][row.j]);
    const progFinal = pEnFilaProg + vEnFilaProg;
    const cantProgramado = Math.max(progFinal, row.racion.cantRecepcion);

    await sqlClient`
      UPDATE public.racion
      SET
        cant_programado = ${cantProgramado},
        cant_registro_presencial = ${newPdisp},
        cant_registro_virtual = ${vEnFilaProg}
      WHERE id = ${row.racion.id}
    `;
  }

  await clampRecepcionContraProgramado(ps.id, sqlClient);
}

export async function redistribuirRacionesPorPL(
  idProgramacion: number,
  nuevoPL: number,
  outerSql?: SqlLike,
): Promise<void> {
  const execute = async (tx: SqlLike): Promise<void> => {
    const [psRow] = await tx`
      SELECT
        id,
        id_tipo_servicio AS "idTipoServicio",
        TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
        raciones_presencial AS "racionesPresencial",
        raciones_virtual AS "racionesVirtual",
        raciones_prog_libre AS "racionesProgLibre",
        raciones_dispon_libre AS "racionesDisponLibre"
      FROM public.programacion_servicio
      WHERE id = ${idProgramacion}
      FOR UPDATE
    `;
    if (!psRow) {
      throw new NotFoundError('Programación no encontrada.');
    }

    const ps: ProgramacionHeaderState = {
      id: toNum(psRow.id),
      idTipoServicio: toNum(psRow.idTipoServicio),
      fechaProgramacion: String(psRow.fechaProgramacion),
      racionesPresencial: toNum(psRow.racionesPresencial),
      racionesVirtual: toNum(psRow.racionesVirtual),
      racionesProgLibre: toNum(psRow.racionesProgLibre),
      racionesDisponLibre: toNum(psRow.racionesDisponLibre),
    };

    const yaUsados = ps.racionesProgLibre - ps.racionesDisponLibre;
    const totalFisicoActual = calcularTotalFisico(ps);
    const nuevoPLAjustado = normalizarNuevoPL(totalFisicoActual, nuevoPL, yaUsados);
    const { nuevoPresencial, nuevoVirtual } = calcularCabeceraNormales(
      totalFisicoActual,
      nuevoPLAjustado,
      ps.racionesVirtual,
    );

    await tx`
      UPDATE public.programacion_servicio
      SET
        raciones_presencial = ${nuevoPresencial},
        raciones_virtual = ${nuevoVirtual},
        raciones_prog_libre = ${nuevoPLAjustado},
        raciones_dispon_libre = ${nuevoPLAjustado - yaUsados}
      WHERE id = ${ps.id}
    `;

    await editarRaciones(ps.id, nuevoPresencial, nuevoVirtual, tx);
    await sincronizarPasesLibresPorArea(
      { ...ps, racionesProgLibre: nuevoPLAjustado },
      tx,
    );
  };

  if (outerSql) {
    await execute(outerSql);
  } else {
    await getSql().begin(execute);
  }
}
