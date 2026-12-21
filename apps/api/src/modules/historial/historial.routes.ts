import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import { sendXlsxBuffer, styleDataRow, styleHeaderRow, workbookToBuffer } from '../../lib/excel.js';
import { obtenerRangoHistorial } from '../../lib/rango-fechas.js';
import { todayLima } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

export const historialRoutes = new Hono();
historialRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

function optStr(val: string | undefined): string | null {
  return val && val.trim().length > 0 ? val.trim() : null;
}

function optInt(val: string | undefined): number | null {
  if (!val || val.trim().length === 0) return null;
  const n = Number(val);
  return Number.isInteger(n) ? n : null;
}

historialRoutes.get('/rango-fechas', async (c) => {
  return c.json(await obtenerRangoHistorial());
});

historialRoutes.get('/tickets', async (c) => {
  const fechaInicio = optStr(c.req.query('fechaInicio'));
  const fechaFin = optStr(c.req.query('fechaFin'));
  const servicioId = optInt(c.req.query('servicioId'));
  const areaId = optInt(c.req.query('areaId'));
  const estadoId = optInt(c.req.query('estadoId'));
  const codigo = optStr(c.req.query('codigo'));
  const page = Math.max(0, Number(c.req.query('page') ?? '0') || 0);
  const size = Math.min(200, Math.max(1, Number(c.req.query('size') ?? '10') || 10));
  const offset = page * size;

  const sql = getSql();
  const [countRow] = await sql`
    SELECT COUNT(*)::int AS total
    FROM public.historial_ticket ht
    INNER JOIN public.ticket_alumno t ON ht.id_ticket = t.id
    INNER JOIN public.programacion_servicio ps ON t.id_programacion = ps.id
    WHERE (${fechaInicio}::date IS NULL OR ps.fecha_programacion >= ${fechaInicio}::date)
      AND (${fechaFin}::date IS NULL OR ps.fecha_programacion <= ${fechaFin}::date)
      AND (${servicioId}::int IS NULL OR ps.id_tipo_servicio = ${servicioId}::int)
      AND (${areaId}::int IS NULL OR t.id_area = ${areaId}::int)
      AND (${estadoId}::int IS NULL OR ht.id_estado = ${estadoId}::int)
      AND (${codigo}::text IS NULL OR EXISTS (
        SELECT 1 FROM public.alumno a
        WHERE a.id = t.id_alumno
          AND a.cod_alumno ILIKE '%' || ${codigo}::text || '%'
      ))
  `;

  const rows = await sql`
    SELECT
      ht.id AS historial_id,
      t.id AS ticket_id,
      a.cod_alumno,
      CONCAT(a.nombre, ' ', a.apellido) AS nombre_completo,
      ts.nombre AS servicio,
      ar.area,
      tp.numero AS turno,
      et.estado,
      TO_CHAR(ht.fecha_generacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_generacion
    FROM public.historial_ticket ht
    INNER JOIN public.ticket_alumno t ON ht.id_ticket = t.id
    INNER JOIN public.alumno a ON t.id_alumno = a.id
    INNER JOIN public.area_recepcion ar ON t.id_area = ar.id
    INNER JOIN public.turno_programado tp ON t.id_turno_programado = tp.id
    INNER JOIN public.programacion_servicio ps ON t.id_programacion = ps.id
    INNER JOIN public.tipo_servicio ts ON ps.id_tipo_servicio = ts.id
    INNER JOIN public.estado_ticket et ON ht.id_estado = et.id
    WHERE (${fechaInicio}::date IS NULL OR ps.fecha_programacion >= ${fechaInicio}::date)
      AND (${fechaFin}::date IS NULL OR ps.fecha_programacion <= ${fechaFin}::date)
      AND (${servicioId}::int IS NULL OR ps.id_tipo_servicio = ${servicioId}::int)
      AND (${areaId}::int IS NULL OR t.id_area = ${areaId}::int)
      AND (${estadoId}::int IS NULL OR ht.id_estado = ${estadoId}::int)
      AND (${codigo}::text IS NULL OR a.cod_alumno ILIKE '%' || ${codigo}::text || '%')
    ORDER BY t.id_programacion, ht.id_ticket, ht.fecha_generacion ASC
    LIMIT ${size} OFFSET ${offset}
  `;

  const content = rows.map((r) => ({
    historialId: toNum(r.historial_id),
    ticketId: toNum(r.ticket_id),
    codAlumno: String(r.cod_alumno),
    nombreCompleto: String(r.nombre_completo),
    servicio: String(r.servicio),
    area: String(r.area),
    turno: toNum(r.turno),
    estado: String(r.estado),
    fechaGeneracion: String(r.fecha_generacion),
  }));

  const totalElements = toNum(countRow?.total, 0);
  const totalPages = size > 0 ? Math.ceil(totalElements / size) : 0;

  return c.json({
    content,
    totalElements,
    totalPages,
    size,
    number: page,
    numberOfElements: content.length,
    first: page === 0,
    last: totalPages === 0 || page >= totalPages - 1,
    empty: content.length === 0,
    pageable: {
      pageNumber: page,
      pageSize: size,
    },
  });
});

historialRoutes.get('/tickets/excel', async (c) => {
  const fechaInicio = optStr(c.req.query('fechaInicio'));
  const fechaFin = optStr(c.req.query('fechaFin'));
  const servicioId = optInt(c.req.query('servicioId'));
  const areaId = optInt(c.req.query('areaId'));
  const estadoId = optInt(c.req.query('estadoId'));
  const codigo = optStr(c.req.query('codigo'));

  const rows = await getSql()`
    SELECT
      ht.id AS historial_id,
      t.id AS ticket_id,
      a.cod_alumno,
      CONCAT(a.nombre, ' ', a.apellido) AS nombre_completo,
      f.nombre AS facultad,
      e.especialidad AS especialidad,
      sa.situacion AS condicion,
      t.modalidad AS modalidad,
      ts.nombre AS servicio,
      ar.area,
      tp.numero AS turno,
      et.estado,
      TO_CHAR(ht.fecha_generacion, 'HH24:MI:SS') AS hora_evento,
      CASE WHEN a.cod_alumno LIKE 'II%' THEN SUBSTRING(a.cod_alumno, 3, 4) ELSE SUBSTRING(a.cod_alumno, 1, 4) END AS anio_ingreso,
      ht.id_estado,
      TO_CHAR(ps.fecha_programacion, 'DD/MM/YYYY') AS fecha_prog
    FROM public.historial_ticket ht
    INNER JOIN public.ticket_alumno t ON ht.id_ticket = t.id
    INNER JOIN public.alumno a ON t.id_alumno = a.id
    INNER JOIN public.facultad f ON f.id = a.id_facultad
    INNER JOIN public.especialidad e ON e.id = a.id_especialidad
    INNER JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
    INNER JOIN public.area_recepcion ar ON t.id_area = ar.id
    INNER JOIN public.turno_programado tp ON t.id_turno_programado = tp.id
    INNER JOIN public.programacion_servicio ps ON t.id_programacion = ps.id
    INNER JOIN public.tipo_servicio ts ON ps.id_tipo_servicio = ts.id
    INNER JOIN public.estado_ticket et ON ht.id_estado = et.id
    WHERE (${fechaInicio}::date IS NULL OR ps.fecha_programacion >= ${fechaInicio}::date)
      AND (${fechaFin}::date IS NULL OR ps.fecha_programacion <= ${fechaFin}::date)
      AND (${servicioId}::int IS NULL OR ps.id_tipo_servicio = ${servicioId}::int)
      AND (${areaId}::int IS NULL OR t.id_area = ${areaId}::int)
      AND (${estadoId}::int IS NULL OR ht.id_estado = ${estadoId}::int)
      AND (${codigo}::text IS NULL OR a.cod_alumno ILIKE '%' || ${codigo}::text || '%')
    ORDER BY t.id_programacion, ht.id_ticket, ht.fecha_generacion ASC
  `;

  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Historial de Tickets');
  const headers = [
    'N° Ticket', 'Código', 'Año Ingreso', 'Alumno', 'Facultad', 'Especialidad',
    'Condición', 'Modalidad', 'Servicio', 'Área', 'Turno', 'Estado',
    'Fecha', 'Hora', 'Consumió',
  ];
  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length, { bgArgb: 'FFD9D9D9', fontArgb: 'FF000000' });

  const writeHistorialRow = (ev: Record<string, unknown>, consumio: 'S' | 'N') => {
    const r = sheet.addRow([
      toNum(ev.ticket_id),
      String(ev.cod_alumno),
      String(ev.anio_ingreso),
      String(ev.nombre_completo),
      String(ev.facultad),
      String(ev.especialidad),
      String(ev.condicion),
      String(ev.modalidad),
      String(ev.servicio),
      String(ev.area),
      toNum(ev.turno),
      String(ev.estado),
      String(ev.fecha_prog),
      String(ev.hora_evento),
      consumio,
    ]);
    styleDataRow(r, headers.length);
  };

  let idx = 0;
  while (idx < rows.length) {
    const ticketId = toNum(rows[idx].ticket_id);
    let finGrupo = idx;
    while (finGrupo < rows.length && toNum(rows[finGrupo].ticket_id) === ticketId) {
      finGrupo++;
    }

    if (finGrupo - idx === 1 && toNum(rows[idx].id_estado) === 1) {
      writeHistorialRow(rows[idx], 'N');
    } else {
      for (let k = idx; k < finGrupo; k++) {
        if (toNum(rows[k].id_estado) === 1) continue;
        writeHistorialRow(rows[k], 'S');
      }
    }
    idx = finGrupo;
  }

  const widths = [12, 14, 12, 28, 18, 28, 16, 16, 16, 14, 10, 18, 14, 14, 11];
  widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w; });

  const rango =
    (fechaInicio ?? '') +
    (fechaInicio && fechaFin ? '_a_' : '') +
    (fechaFin ?? '');
  const filename = `Historial_Tickets_${rango || todayLima()}.xlsx`;

  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, filename);
});
