import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { getSql } from '../../db/client.js';
import { autoSizeWorksheet, sendXlsxBuffer, styleHeaderRow, workbookToBuffer } from '../../lib/excel.js';
import { obtenerRangoHistorico, obtenerRangoTicketsOperativos } from '../../lib/rango-fechas.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

export const historicoRoutes = new Hono();
historicoRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

const TEXT_COLUMNS = new Set([
  'estado_codigo',
  'descripcion',
  'servicio',
  'categoria',
  'fuente_dbf',
  'observacion',
  'estado_modalidad',
  'area',
  'abreviatura',
  'facultad',
  'nombre_area',
  'etiqueta',
  'horario',
  'dia_nombre',
]);

function coerceNumericRow<T extends Record<string, unknown>>(row: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(row)) {
    if (val === null || val === undefined) {
      out[key] = val;
    } else if (!TEXT_COLUMNS.has(key) && typeof val === 'string' && /^-?\d+(\.\d+)?$/.test(val)) {
      out[key] = Number(val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function coerceRows(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return rows.map(coerceNumericRow);
}

function optInt(val: string | undefined): number | null {
  if (!val || val.trim().length === 0) return null;
  const n = Number(val);
  return Number.isInteger(n) ? n : null;
}

function optStr(val: string | undefined): string | null {
  return val && val.trim().length > 0 ? val.trim() : null;
}

function buildYearRangeBounds(anio: number | null): { start: string | null; end: string | null } {
  if (anio === null) return { start: null, end: null };
  return { start: `${anio}-01-01`, end: `${anio + 1}-01-01` };
}

export async function queryResumenAnual() {
  const rows = await getSql()`
    SELECT anio, dias_atendidos, raciones_programadas, total_inscritos,
           total_consumidos, total_no_consumidos, total_dobleteos, tasa_asistencia_pct
    FROM historico_scanneruni.v_resumen_anual
    ORDER BY anio
  `;
  return coerceRows(rows);
}

export async function queryKpisProgramacion(anio: number | null, idTipoServicio: number | null) {
  const { start, end } = buildYearRangeBounds(anio);
  const [row] = await getSql()`
    SELECT COUNT(DISTINCT fecha)::int AS dias_atendidos,
           COALESCE(SUM(raciones_programadas), 0)::bigint AS raciones_programadas,
           COALESCE(SUM(total_inscritos), 0)::bigint AS total_inscritos,
           COALESCE(SUM(total_consumidos), 0)::bigint AS total_consumidos,
           COALESCE(SUM(total_no_consumidos), 0)::bigint AS total_no_consumidos,
           COALESCE(SUM(total_dobleteos), 0)::bigint AS total_dobleteos,
           CASE WHEN COALESCE(SUM(total_inscritos), 0) > 0
                THEN ROUND((SUM(total_consumidos) * 100.0) / SUM(total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.programacion_diaria
    WHERE (${start}::date IS NULL OR (fecha >= ${start}::date AND fecha < ${end}::date))
      AND (${idTipoServicio}::int IS NULL OR id_tipo_servicio = ${idTipoServicio}::int)
  `;
  return coerceNumericRow(row ?? {});
}

export async function queryKpisAreaTurno(
  anio: number | null,
  idTipoServicio: number | null,
  idArea: number | null,
) {
  const [row] = await getSql()`
    SELECT COALESCE(SUM(total_inscritos), 0)::bigint AS total_inscritos,
           COALESCE(SUM(total_consumidos), 0)::bigint AS total_consumidos,
           COALESCE(SUM(total_no_consumidos), 0)::bigint AS total_no_consumidos,
           COALESCE(SUM(total_dobleteos), 0)::bigint AS total_dobleteos,
           CASE WHEN COALESCE(SUM(total_inscritos), 0) > 0
                THEN ROUND((SUM(total_consumidos) * 100.0) / SUM(total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.demanda_mensual_area_turno
    WHERE (${anio}::int IS NULL OR anio = ${anio}::int)
      AND (${idTipoServicio}::int IS NULL OR id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR id_area = ${idArea}::int)
  `;
  return coerceNumericRow(row ?? {});
}

export async function querySerieMensual(anio: number | null, idTipoServicio: number | null) {
  const { start, end } = buildYearRangeBounds(anio);
  const rows = await getSql()`
    SELECT EXTRACT(MONTH FROM fecha)::int AS mes,
           COUNT(DISTINCT fecha)::int AS dias_atendidos,
           COALESCE(SUM(raciones_programadas), 0)::bigint AS raciones_programadas,
           COALESCE(SUM(total_inscritos), 0)::bigint AS total_inscritos,
           COALESCE(SUM(total_consumidos), 0)::bigint AS total_consumidos,
           COALESCE(SUM(total_no_consumidos), 0)::bigint AS total_no_consumidos,
           COALESCE(SUM(total_dobleteos), 0)::bigint AS total_dobleteos,
           CASE WHEN COALESCE(SUM(total_inscritos), 0) > 0
                THEN ROUND((SUM(total_consumidos) * 100.0) / SUM(total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.programacion_diaria
    WHERE (${start}::date IS NULL OR (fecha >= ${start}::date AND fecha < ${end}::date))
      AND (${idTipoServicio}::int IS NULL OR id_tipo_servicio = ${idTipoServicio}::int)
    GROUP BY EXTRACT(MONTH FROM fecha)::int
    ORDER BY 1
  `;
  return coerceRows(rows);
}

export async function queryPorServicio(anio: number | null) {
  const { start, end } = buildYearRangeBounds(anio);
  const rows = await getSql()`
    SELECT p.id_tipo_servicio,
           ts.nombre AS servicio,
           COUNT(*)::int AS registros_diarios,
           COALESCE(SUM(p.raciones_programadas), 0)::bigint AS raciones_programadas,
           COALESCE(SUM(p.total_inscritos), 0)::bigint AS total_inscritos,
           COALESCE(SUM(p.total_consumidos), 0)::bigint AS total_consumidos,
           COALESCE(SUM(p.total_no_consumidos), 0)::bigint AS total_no_consumidos,
           COALESCE(SUM(p.total_dobleteos), 0)::bigint AS total_dobleteos,
           CASE WHEN COALESCE(SUM(p.total_inscritos), 0) > 0
                THEN ROUND((SUM(p.total_consumidos) * 100.0) / SUM(p.total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.programacion_diaria p
    JOIN public.tipo_servicio ts ON ts.id = p.id_tipo_servicio
    WHERE (${start}::date IS NULL OR (p.fecha >= ${start}::date AND p.fecha < ${end}::date))
    GROUP BY p.id_tipo_servicio, ts.nombre
    ORDER BY p.id_tipo_servicio
  `;
  return coerceRows(rows);
}

export async function queryPorDiaSemana(anio: number | null, idTipoServicio: number | null) {
  const { start, end } = buildYearRangeBounds(anio);
  const rows = await getSql()`
    SELECT EXTRACT(DOW FROM fecha)::int AS dow,
           CASE EXTRACT(DOW FROM fecha)::int
                WHEN 0 THEN 'Domingo'
                WHEN 1 THEN 'Lunes'
                WHEN 2 THEN 'Martes'
                WHEN 3 THEN 'Miércoles'
                WHEN 4 THEN 'Jueves'
                WHEN 5 THEN 'Viernes'
                WHEN 6 THEN 'Sábado'
           END AS dia_nombre,
           COUNT(*)::int AS dias,
           ROUND(AVG(raciones_programadas))::int AS avg_programadas,
           ROUND(AVG(total_inscritos))::int AS avg_inscritos,
           ROUND(AVG(total_consumidos))::int AS avg_consumidos,
           CASE WHEN COALESCE(SUM(total_inscritos), 0) > 0
                THEN ROUND((SUM(total_consumidos) * 100.0) / SUM(total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.programacion_diaria
    WHERE (${start}::date IS NULL OR (fecha >= ${start}::date AND fecha < ${end}::date))
      AND (${idTipoServicio}::int IS NULL OR id_tipo_servicio = ${idTipoServicio}::int)
    GROUP BY EXTRACT(DOW FROM fecha)::int
    ORDER BY 1
  `;
  return coerceRows(rows);
}

export async function queryPorArea(anio: number | null, idTipoServicio: number | null) {
  const rows = await getSql()`
    SELECT COALESCE(d.id_area, 0)::int AS id_area,
           COALESCE('Área ' || a.area, 'Sin Área') AS nombre_area,
           COALESCE(SUM(d.total_inscritos), 0)::bigint AS total_inscritos,
           COALESCE(SUM(d.total_consumidos), 0)::bigint AS total_consumidos,
           COALESCE(SUM(d.total_no_consumidos), 0)::bigint AS total_no_consumidos,
           COALESCE(SUM(d.total_dobleteos), 0)::bigint AS total_dobleteos,
           CASE WHEN COALESCE(SUM(d.total_inscritos), 0) > 0
                THEN ROUND((SUM(d.total_consumidos) * 100.0) / SUM(d.total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.demanda_mensual_area_turno d
    LEFT JOIN public.area_recepcion a ON a.id = d.id_area
    WHERE d.id_area IS NOT NULL
      AND (${anio}::int IS NULL OR d.anio = ${anio}::int)
      AND (${idTipoServicio}::int IS NULL OR d.id_tipo_servicio = ${idTipoServicio}::int)
    GROUP BY d.id_area, a.area
    ORDER BY d.id_area
  `;
  return coerceRows(rows);
}

export async function queryPorTurno(
  anio: number | null,
  idTipoServicio: number | null,
  idArea: number | null,
) {
  const rows = await getSql()`
    SELECT turno,
           CASE WHEN turno = 0 THEN 'Directo / Dobleteo (T0)' ELSE 'Turno ' || turno END AS etiqueta,
           COALESCE(SUM(total_inscritos), 0)::bigint AS total_inscritos,
           COALESCE(SUM(total_consumidos), 0)::bigint AS total_consumidos,
           COALESCE(SUM(total_no_consumidos), 0)::bigint AS total_no_consumidos,
           COALESCE(SUM(total_dobleteos), 0)::bigint AS total_dobleteos,
           CASE WHEN COALESCE(SUM(total_inscritos), 0) > 0
                THEN ROUND((SUM(total_consumidos) * 100.0) / SUM(total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM historico_scanneruni.demanda_mensual_area_turno
    WHERE (${anio}::int IS NULL OR anio = ${anio}::int)
      AND (${idTipoServicio}::int IS NULL OR id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR id_area = ${idArea}::int)
    GROUP BY turno
    ORDER BY turno
  `;
  return coerceRows(rows);
}

export async function queryPorAreaPorFecha(fecha: string, idTipoServicio: number | null) {
  const rows = await getSql()`
    SELECT ta.id_area,
           'Área ' || a.area AS nombre_area,
           COUNT(*)::int AS total_inscritos,
           SUM(CASE WHEN ta.id_estado IN (2, 5) THEN 1
                    WHEN ta.id_estado IN (3, 6) THEN 2
                    WHEN ta.id_estado = 7 THEN 3 ELSE 0 END)::int AS total_consumidos,
           COUNT(*) FILTER (WHERE ta.id_estado IN (1, 4))::int AS total_no_consumidos,
           SUM(CASE WHEN ta.id_estado IN (3, 6) THEN 1
                    WHEN ta.id_estado = 7 THEN 2 ELSE 0 END)::int AS total_dobleteos,
           CASE WHEN COUNT(*) > 0
                THEN ROUND((COUNT(*) FILTER (WHERE ta.id_estado IN (2, 3, 5, 6, 7)) * 100.0) / COUNT(*), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM public.ticket_alumno ta
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    JOIN public.area_recepcion a ON a.id = ta.id_area
    WHERE ps.fecha_programacion = ${fecha}::date
      AND (${idTipoServicio}::int IS NULL OR ps.id_tipo_servicio = ${idTipoServicio}::int)
    GROUP BY ta.id_area, a.area
    ORDER BY ta.id_area
  `;
  return coerceRows(rows);
}

export async function queryPorTurnoPorFecha(
  fecha: string,
  idTipoServicio: number | null,
  idArea: number | null,
) {
  const rows = await getSql()`
    SELECT tp.numero AS turno,
           'Turno ' || tp.numero AS etiqueta,
           MIN(TO_CHAR(tp.hora_inicio, 'HH24:MI')) || ' - ' || MAX(TO_CHAR(tp.hora_fin, 'HH24:MI')) AS horario,
           COUNT(*)::int AS total_inscritos,
           SUM(CASE WHEN ta.id_estado IN (2, 5) THEN 1
                    WHEN ta.id_estado IN (3, 6) THEN 2
                    WHEN ta.id_estado = 7 THEN 3 ELSE 0 END)::int AS total_consumidos,
           COUNT(*) FILTER (WHERE ta.id_estado IN (1, 4))::int AS total_no_consumidos,
           SUM(CASE WHEN ta.id_estado IN (3, 6) THEN 1
                    WHEN ta.id_estado = 7 THEN 2 ELSE 0 END)::int AS total_dobleteos,
           CASE WHEN COUNT(*) > 0
                THEN ROUND((COUNT(*) FILTER (WHERE ta.id_estado IN (2, 3, 5, 6, 7)) * 100.0) / COUNT(*), 2)::double precision
                ELSE 0 END AS tasa_asistencia_pct
    FROM public.ticket_alumno ta
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    JOIN public.turno_programado tp ON tp.id = ta.id_turno_programado
    WHERE ps.fecha_programacion = ${fecha}::date
      AND (${idTipoServicio}::int IS NULL OR ps.id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR ta.id_area = ${idArea}::int)
    GROUP BY tp.numero
    ORDER BY tp.numero
  `;
  return coerceRows(rows);
}

export async function queryModalidades(
  anio: number | null,
  idTipoServicio: number | null,
  idArea: number | null,
) {
  const rows = await getSql()`
    SELECT estado_modalidad,
           SUM(total_inscritos)::bigint AS total_inscritos,
           SUM(total_consumidos)::bigint AS total_consumidos,
           SUM(total_no_consumidos)::bigint AS total_no_consumidos,
           SUM(total_dobleteos)::bigint AS total_dobleteos
    FROM historico_scanneruni.demanda_mensual_area_turno
    WHERE (${anio}::int IS NULL OR anio = ${anio}::int)
      AND (${idTipoServicio}::int IS NULL OR id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR id_area = ${idArea}::int)
    GROUP BY estado_modalidad
    ORDER BY SUM(total_inscritos) DESC
  `;
  return coerceRows(rows);
}

export async function queryRecaudacion(
  anio: number | null,
  idTipoServicio: number | null,
  idArea: number | null,
) {
  const rows = await getSql()`
    SELECT d.estado_modalidad,
           COALESCE(t.descripcion, 'Sin tarifa directa / código legado') AS descripcion,
           SUM(d.total_consumidos)::bigint AS total_consumidos,
           ROUND(SUM(d.total_consumidos * COALESCE(t.precio_soles, 0)), 2)::double precision AS recaudacion_estimada
    FROM historico_scanneruni.demanda_mensual_area_turno d
    LEFT JOIN historico_scanneruni.tarifa_modalidad t
           ON t.estado_codigo = d.estado_modalidad
          AND t.id_tipo_servicio = d.id_tipo_servicio
    WHERE (${anio}::int IS NULL OR d.anio = ${anio}::int)
      AND (${idTipoServicio}::int IS NULL OR d.id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR d.id_area = ${idArea}::int)
    GROUP BY d.estado_modalidad, t.descripcion
    ORDER BY SUM(d.total_consumidos) DESC
  `;
  return coerceRows(rows);
}

export async function queryDemandaHoraria(
  anio: number | null,
  idTipoServicio: number | null,
  idArea: number | null,
  fecha: string | null,
  operativoSolo: boolean,
) {
  const { start, end } = fecha ? { start: null, end: null } : buildYearRangeBounds(anio);
  const rows = await getSql()`
    SELECT d.hora_dia,
           SUM(d.total_ingresos)::bigint AS total_ingresos,
           SUM(d.ingresos_normales)::bigint AS ingresos_normales,
           SUM(d.ingresos_dobleteo)::bigint AS ingresos_dobleteo
    FROM historico_scanneruni.demanda_diaria_hora d
    WHERE (${fecha}::date IS NULL OR d.fecha = ${fecha}::date)
      AND (${start}::date IS NULL OR (d.fecha >= ${start}::date AND d.fecha < ${end}::date))
      AND (${idTipoServicio}::int IS NULL OR d.id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR d.id_area = ${idArea}::int)
      AND (${operativoSolo}::boolean = false OR d.hora_dia BETWEEN 6 AND 20)
    GROUP BY d.hora_dia
    ORDER BY d.hora_dia
  `;
  return coerceRows(rows);
}

export async function queryDemandaFacultades(
  anio: number | null,
  idTipoServicio: number | null,
  idArea: number | null,
  fecha: string | null,
) {
  const { start, end } = fecha ? { start: null, end: null } : buildYearRangeBounds(anio);
  const rows = await getSql()`
    SELECT f.abreviatura,
           f.nombre AS facultad,
           SUM(d.total_inscritos)::bigint AS total_inscritos,
           SUM(d.total_consumidos)::bigint AS total_consumidos,
           SUM(d.total_dobleteos)::bigint AS total_dobleteos,
           CASE WHEN SUM(d.total_inscritos) > 0
                THEN ROUND((GREATEST(0, SUM(d.total_inscritos) - (SUM(d.total_consumidos) - SUM(d.total_dobleteos))) * 100.0) / SUM(d.total_inscritos), 2)::double precision
                ELSE 0 END AS tasa_inasistencia_pct,
           CASE WHEN SUM(d.total_consumidos) > 0
                THEN ROUND((SUM(d.total_dobleteos) * 100.0) / SUM(d.total_consumidos), 2)::double precision
                ELSE 0 END AS tasa_dobleteo_pct
    FROM historico_scanneruni.demanda_diaria_facultad d
    JOIN public.facultad f ON f.id = d.id_facultad
    WHERE (${fecha}::date IS NULL OR d.fecha = ${fecha}::date)
      AND (${start}::date IS NULL OR (d.fecha >= ${start}::date AND d.fecha < ${end}::date))
      AND (${idTipoServicio}::int IS NULL OR d.id_tipo_servicio = ${idTipoServicio}::int)
      AND (${idArea}::int IS NULL OR d.id_area = ${idArea}::int)
    GROUP BY f.abreviatura, f.nombre
    ORDER BY SUM(d.total_consumidos) DESC
  `;
  return coerceRows(rows);
}

historicoRoutes.get('/resumen', async (c) => {
  const sql = getSql();
  const [resumenAnual, tarifas, padronAdicional, modalidades, areas, rangoFechas, rangoOperativo] =
    await Promise.all([
      queryResumenAnual(),
      sql`
        SELECT t.estado_codigo, t.descripcion, t.id_tipo_servicio,
               ts.nombre AS servicio, t.precio_soles::double precision AS precio_soles
        FROM historico_scanneruni.tarifa_modalidad t
        JOIN public.tipo_servicio ts ON ts.id = t.id_tipo_servicio
        ORDER BY t.estado_codigo, t.id_tipo_servicio
      `.then(coerceRows),
      sql`
        SELECT categoria, fuente_dbf, total_registros, masculino, femenino,
               habilitados, observacion
        FROM historico_scanneruni.resumen_padron_adicional
        ORDER BY total_registros DESC
      `.then(coerceRows),
      sql`
        SELECT estado_modalidad,
               SUM(total_inscritos)::bigint AS total_inscritos,
               SUM(total_consumidos)::bigint AS total_consumidos,
               SUM(total_no_consumidos)::bigint AS total_no_consumidos,
               SUM(total_dobleteos)::bigint AS total_dobleteos
        FROM historico_scanneruni.demanda_mensual_area_turno
        GROUP BY estado_modalidad
        ORDER BY SUM(total_inscritos) DESC
      `.then(coerceRows),
      sql`SELECT id, area FROM public.area_recepcion ORDER BY id`.then(coerceRows),
      obtenerRangoHistorico(),
      obtenerRangoTicketsOperativos(),
    ]);

  return c.json({
    resumenAnual,
    tarifas,
    padronAdicional,
    modalidades,
    areas,
    rangoFechas,
    rangoOperativo,
  });
});

historicoRoutes.get('/analisis', async (c) => {
  const anio = optInt(c.req.query('anio'));
  const idTipoServicio = optInt(c.req.query('idTipoServicio'));
  const idArea = optInt(c.req.query('idArea'));

  const [
    kpis,
    kpisArea,
    serieMensual,
    porServicio,
    porDiaSemana,
    porArea,
    porTurno,
    modalidades,
    recaudacionEstimada,
    sancionesResumen,
  ] = await Promise.all([
    queryKpisProgramacion(anio, idTipoServicio),
    queryKpisAreaTurno(anio, idTipoServicio, idArea),
    querySerieMensual(anio, idTipoServicio),
    queryPorServicio(anio),
    queryPorDiaSemana(anio, idTipoServicio),
    queryPorArea(anio, idTipoServicio),
    queryPorTurno(anio, idTipoServicio, idArea),
    queryModalidades(anio, idTipoServicio, idArea),
    queryRecaudacion(anio, idTipoServicio, idArea),
    getSql()`
      SELECT EXTRACT(YEAR FROM fecha_inicial)::int AS anio,
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE descripcion LIKE '%Deteccion%')::int AS detecciones,
             COUNT(*) FILTER (WHERE descripcion LIKE '%Sancionado%')::int AS sancionados
      FROM public.sanciones
      GROUP BY 1
      ORDER BY 1
    `.then(coerceRows),
  ]);

  return c.json({
    kpis,
    kpisArea,
    serieMensual,
    porServicio,
    porDiaSemana,
    porArea,
    porTurno,
    modalidades,
    recaudacionEstimada,
    sancionesResumen,
  });
});

historicoRoutes.get('/comparar', async (c) => {
  const anioA = Number(c.req.query('anioA'));
  const anioB = Number(c.req.query('anioB'));
  const idTipoServicio = optInt(c.req.query('idTipoServicio'));

  const [resumenA, resumenB, mensualA, mensualB] = await Promise.all([
    queryKpisProgramacion(anioA, idTipoServicio),
    queryKpisProgramacion(anioB, idTipoServicio),
    querySerieMensual(anioA, idTipoServicio),
    querySerieMensual(anioB, idTipoServicio),
  ]);

  return c.json({
    anioA,
    anioB,
    resumenA,
    resumenB,
    mensualA,
    mensualB,
  });
});

historicoRoutes.get('/demanda-horaria', async (c) => {
  const anio = optInt(c.req.query('anio'));
  const idTipoServicio = optInt(c.req.query('idTipoServicio'));
  const idArea = optInt(c.req.query('idArea'));
  const fecha = optStr(c.req.query('fecha'));
  const operativoSolo = c.req.query('operativoSolo') === 'true';
  return c.json(await queryDemandaHoraria(anio, idTipoServicio, idArea, fecha, operativoSolo));
});

historicoRoutes.get('/demanda-facultades', async (c) => {
  const anio = optInt(c.req.query('anio'));
  const idTipoServicio = optInt(c.req.query('idTipoServicio'));
  const idArea = optInt(c.req.query('idArea'));
  const fecha = optStr(c.req.query('fecha'));
  return c.json(await queryDemandaFacultades(anio, idTipoServicio, idArea, fecha));
});

historicoRoutes.get('/ocupacion-area-turnos', async (c) => {
  const anio = optInt(c.req.query('anio'));
  const idTipoServicio = optInt(c.req.query('idTipoServicio'));
  const idArea = optInt(c.req.query('idArea'));
  const fecha = optStr(c.req.query('fecha'));

  const [porArea, porTurno] = await Promise.all([
    fecha ? queryPorAreaPorFecha(fecha, idTipoServicio) : queryPorArea(anio, idTipoServicio),
    fecha
      ? queryPorTurnoPorFecha(fecha, idTipoServicio, idArea)
      : queryPorTurno(anio, idTipoServicio, idArea),
  ]);

  return c.json({ porArea, porTurno });
});

function writeHistoricoSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  rows: Array<Record<string, unknown>>,
): void {
  const sheet = wb.addWorksheet(sheetName);
  if (rows.length === 0) {
    sheet.addRow(['Sin datos para los filtros seleccionados']);
    return;
  }
  const cols = Object.keys(rows[0]);
  const headerRow = sheet.addRow(cols);
  styleHeaderRow(headerRow, cols.length, { bgArgb: 'FFD9E1F2', fontArgb: 'FF000080', align: 'left' });

  for (const item of rows) {
    sheet.addRow(cols.map((col) => {
      const val = item[col];
      if (typeof val === 'number') return val;
      return val !== null && val !== undefined ? String(val) : '';
    }));
  }
  autoSizeWorksheet(sheet, cols.length);
}

historicoRoutes.get('/exportar-excel', async (c) => {
  const anio = optInt(c.req.query('anio'));
  const idTipoServicio = optInt(c.req.query('idTipoServicio'));
  const idArea = optInt(c.req.query('idArea'));
  const fecha = optStr(c.req.query('fecha'));

  const [anual, mensual, servicios, diasSemana, turnos, porHora, facultades, recaudacion] =
    await Promise.all([
      queryResumenAnual(),
      querySerieMensual(anio, idTipoServicio),
      queryPorServicio(anio),
      queryPorDiaSemana(anio, idTipoServicio),
      fecha
        ? queryPorTurnoPorFecha(fecha, idTipoServicio, idArea)
        : queryPorTurno(anio, idTipoServicio, idArea),
      queryDemandaHoraria(anio, idTipoServicio, idArea, fecha, false),
      queryDemandaFacultades(anio, idTipoServicio, idArea, fecha),
      queryRecaudacion(anio, idTipoServicio, idArea),
    ]);

  const wb = new ExcelJS.Workbook();
  writeHistoricoSheet(wb, 'Resumen_Anual', anual);
  writeHistoricoSheet(wb, 'Estacionalidad_Mensual', mensual);
  writeHistoricoSheet(wb, 'Por_Servicio', servicios);
  writeHistoricoSheet(wb, 'Por_Dia_Semana', diasSemana);
  writeHistoricoSheet(wb, 'Por_Turno', turnos);
  writeHistoricoSheet(wb, 'Por_Hora', porHora);
  writeHistoricoSheet(wb, 'Por_Facultad', facultades);
  writeHistoricoSheet(wb, 'Recaudacion_Modalidad', recaudacion);

  const buffer = await workbookToBuffer(wb);
  const filename = `historico_scanneruni${anio !== null ? `_${anio}` : '_2013_2025'}.xlsx`;
  return sendXlsxBuffer(c, buffer, filename);
});
