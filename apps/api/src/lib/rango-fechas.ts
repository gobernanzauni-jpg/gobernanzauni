import { getSql, toNum } from '../db/client.js';
import { todayLima } from './time.js';

export interface RangoFechasResponse {
  fechaMin: string | null;
  fechaMax: string | null;
  aniosDisponibles: number[];
  mesesPorAnio: Record<number, number[]>;
}

function buildRangoResult(
  minStr: string | null,
  maxStr: string | null,
  anioMesRows: Array<Record<string, unknown>>,
): RangoFechasResponse {
  const aniosDisponibles: number[] = [];
  const mesesPorAnio: Record<number, number[]> = {};

  for (const row of anioMesRows) {
    const anio = toNum(row.anio);
    const mes = toNum(row.mes);
    if (!mesesPorAnio[anio]) {
      aniosDisponibles.push(anio);
      mesesPorAnio[anio] = [];
    }
    mesesPorAnio[anio].push(mes);
  }

  return {
    fechaMin: minStr,
    fechaMax: maxStr,
    aniosDisponibles,
    mesesPorAnio,
  };
}

export async function obtenerRangoProgramacion(): Promise<RangoFechasResponse> {
  const sql = getSql();
  const [minMax] = await sql`
    SELECT
      TO_CHAR(MIN(fecha_programacion), 'YYYY-MM-DD') AS fecha_min,
      TO_CHAR(MAX(fecha_programacion), 'YYYY-MM-DD') AS fecha_max
    FROM public.programacion_servicio
  `;
  const rows = await sql`
    SELECT
      EXTRACT(YEAR FROM fecha_programacion)::int AS anio,
      EXTRACT(MONTH FROM fecha_programacion)::int AS mes
    FROM public.programacion_servicio
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;
  return buildRangoResult(
    minMax?.fecha_min ? String(minMax.fecha_min) : null,
    minMax?.fecha_max ? String(minMax.fecha_max) : null,
    rows,
  );
}

export async function obtenerRangoHistorico(): Promise<RangoFechasResponse> {
  const sql = getSql();
  const [minMax] = await sql`
    SELECT
      TO_CHAR(MIN(fecha), 'YYYY-MM-DD') AS fecha_min,
      TO_CHAR(MAX(fecha), 'YYYY-MM-DD') AS fecha_max
    FROM historico_scanneruni.programacion_diaria
  `;
  const rows = await sql`
    SELECT
      EXTRACT(YEAR FROM fecha)::int AS anio,
      EXTRACT(MONTH FROM fecha)::int AS mes
    FROM historico_scanneruni.programacion_diaria
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;
  return buildRangoResult(
    minMax?.fecha_min ? String(minMax.fecha_min) : null,
    minMax?.fecha_max ? String(minMax.fecha_max) : null,
    rows,
  );
}

export async function obtenerRangoTicketsOperativos(): Promise<RangoFechasResponse> {
  const sql = getSql();
  const hoy = todayLima();
  const [minMax] = await sql`
    SELECT
      (
        SELECT TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD')
        FROM public.programacion_servicio ps
        WHERE EXISTS (SELECT 1 FROM public.ticket_alumno ta WHERE ta.id_programacion = ps.id)
        ORDER BY ps.fecha_programacion ASC
        LIMIT 1
      ) AS fecha_min,
      (
        SELECT TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD')
        FROM public.programacion_servicio ps
        WHERE EXISTS (SELECT 1 FROM public.ticket_alumno ta WHERE ta.id_programacion = ps.id)
        ORDER BY ps.fecha_programacion DESC
        LIMIT 1
      ) AS fecha_max
  `;

  const fechaMin = minMax?.fecha_min ? String(minMax.fecha_min) : null;
  const fechaMax = minMax?.fecha_max ? String(minMax.fecha_max) : null;
  const low = fechaMin ?? hoy;
  const high = fechaMax ?? hoy;

  const rows = await sql`
    SELECT DISTINCT
      EXTRACT(YEAR FROM ps.fecha_programacion)::int AS anio,
      EXTRACT(MONTH FROM ps.fecha_programacion)::int AS mes
    FROM public.programacion_servicio ps
    WHERE ps.fecha_programacion BETWEEN ${low}::date AND ${high}::date
    ORDER BY 1, 2
  `;
  return buildRangoResult(fechaMin, fechaMax, rows);
}

export async function obtenerRangoHistorial(): Promise<RangoFechasResponse> {
  const sql = getSql();
  const hoy = todayLima();
  const [minMax] = await sql`
    SELECT
      TO_CHAR(MIN(fecha_generacion)::date, 'YYYY-MM-DD') AS fecha_min,
      TO_CHAR(MAX(fecha_generacion)::date, 'YYYY-MM-DD') AS fecha_max
    FROM public.historial_ticket
  `;
  const fechaMin = minMax?.fecha_min ? String(minMax.fecha_min) : null;
  const fechaMax = minMax?.fecha_max ? String(minMax.fecha_max) : null;
  const low = fechaMin ?? hoy;
  const high = fechaMax ?? hoy;

  const rows = await sql`
    SELECT
      EXTRACT(YEAR FROM ps.fecha_programacion)::int AS anio,
      EXTRACT(MONTH FROM ps.fecha_programacion)::int AS mes
    FROM public.programacion_servicio ps
    WHERE ps.fecha_programacion BETWEEN ${low}::date AND ${high}::date
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;
  return buildRangoResult(fechaMin, fechaMax, rows);
}
