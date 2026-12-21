import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import { renderBarChartPng } from '../../lib/charts.js';
import { autoSizeWorksheet, sendXlsxBuffer, styleHeaderRow, workbookToBuffer } from '../../lib/excel.js';
import { obtenerRangoTicketsOperativos } from '../../lib/rango-fechas.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

export const dashboardRoutes = new Hono();
dashboardRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

export async function queryScansPorDia(
  anio: number,
  mes: number,
  idTipoServicio: number,
  abreviatura = 'Todas',
) {
  const sql = getSql();
  if (abreviatura.toLowerCase() === 'todas') {
    const rows = await sql`
      SELECT
        TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS fecha,
        COUNT(*)::int AS total_scans
      FROM public.ticket_alumno ta
      JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
      WHERE ps.fecha_programacion >= make_date(${anio}, ${mes}, 1)
        AND ps.fecha_programacion < (make_date(${anio}, ${mes}, 1) + INTERVAL '1 month')::date
        AND ps.id_tipo_servicio = ${idTipoServicio}
      GROUP BY ps.fecha_programacion
      ORDER BY ps.fecha_programacion
    `;
    return rows.map((r) => ({
      fecha: String(r.fecha),
      totalScans: toNum(r.total_scans),
      abreviaturaFacultad: 'Todas',
      nombreFacultad: 'Todas las facultades',
    }));
  }

  const rows = await sql`
    SELECT
      TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS fecha,
      COUNT(*)::int AS total_scans,
      f.abreviatura,
      f.nombre AS nombre_facultad
    FROM public.ticket_alumno ta
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    JOIN public.alumno a ON a.id = ta.id_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    WHERE ps.fecha_programacion >= make_date(${anio}, ${mes}, 1)
      AND ps.fecha_programacion < (make_date(${anio}, ${mes}, 1) + INTERVAL '1 month')::date
      AND ps.id_tipo_servicio = ${idTipoServicio}
      AND f.abreviatura = ${abreviatura}
    GROUP BY ps.fecha_programacion, f.abreviatura, f.nombre
    ORDER BY ps.fecha_programacion
  `;
  return rows.map((r) => ({
    fecha: String(r.fecha),
    totalScans: toNum(r.total_scans),
    abreviaturaFacultad: String(r.abreviatura),
    nombreFacultad: String(r.nombre_facultad),
  }));
}

export async function queryScansPorDiaTodasFacultades(
  anio: number,
  mes: number,
  idTipoServicio: number,
) {
  const rows = await getSql()`
    SELECT
      TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS fecha,
      COUNT(*)::int AS total_scans,
      f.abreviatura,
      f.nombre AS nombre_facultad
    FROM public.ticket_alumno ta
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    JOIN public.alumno a ON a.id = ta.id_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    WHERE ps.fecha_programacion >= make_date(${anio}, ${mes}, 1)
      AND ps.fecha_programacion < (make_date(${anio}, ${mes}, 1) + INTERVAL '1 month')::date
      AND ps.id_tipo_servicio = ${idTipoServicio}
    GROUP BY ps.fecha_programacion, f.abreviatura, f.nombre
    ORDER BY ps.fecha_programacion
  `;
  return rows.map((r) => ({
    fecha: String(r.fecha),
    totalScans: toNum(r.total_scans),
    abreviaturaFacultad: String(r.abreviatura),
    nombreFacultad: String(r.nombre_facultad),
  }));
}

dashboardRoutes.get('/rango-fechas', async (c) => {
  return c.json(await obtenerRangoTicketsOperativos());
});

dashboardRoutes.get('/tickets', async (c) => {
  const fechaInicio = c.req.query('fechaInicio') ?? '';
  const fechaFin = c.req.query('fechaFin') ?? '';
  const [row] = await getSql()`
    SELECT
      COUNT(CASE WHEN et.estado = 'Consumido' THEN 1 END)::int AS total_consumidos,
      COUNT(CASE WHEN et.estado IN ('Dobleteado', 'Tripleteado', 'Pase libre dobleteado') THEN 1 END)::int AS total_dobles,
      COUNT(CASE WHEN et.estado = 'Sin consumir' THEN 1 END)::int AS total_perdidos,
      COUNT(CASE WHEN et.estado = 'No registrado' THEN 1 END)::int AS total_no_registrado
    FROM public.ticket_alumno ta
    JOIN public.estado_ticket et ON et.id = ta.id_estado
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    WHERE ps.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
  `;
  return c.json({
    totalConsumidos: toNum(row?.total_consumidos, 0),
    totalDobles: toNum(row?.total_dobles, 0),
    totalPerdidos: toNum(row?.total_perdidos, 0),
    totalNoRegistrado: toNum(row?.total_no_registrado, 0),
  });
});

dashboardRoutes.get('/facultades', async (c) => {
  const fechaInicio = c.req.query('fechaInicio') ?? '';
  const fechaFin = c.req.query('fechaFin') ?? '';
  const idTipoServicio = Number(c.req.query('idTipoServicio'));

  const rows = await getSql()`
    SELECT
      f.nombre AS facultad,
      f.abreviatura,
      COUNT(ta.id)::int AS total_scanners
    FROM public.facultad f
    JOIN public.alumno a ON a.id_facultad = f.id
    JOIN public.ticket_alumno ta ON ta.id_alumno = a.id
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    WHERE ps.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
      AND ps.id_tipo_servicio = ${idTipoServicio}
    GROUP BY f.nombre, f.abreviatura
    ORDER BY f.abreviatura
  `;
  return c.json(
    rows.map((r) => ({
      facultad: String(r.facultad),
      abreviatura: String(r.abreviatura),
      totalScanners: toNum(r.total_scanners),
    })),
  );
});

dashboardRoutes.get('/scans-por-dia', async (c) => {
  const anio = Number(c.req.query('anio'));
  const mes = Number(c.req.query('mes'));
  const idTipoServicio = Number(c.req.query('idTipoServicio'));
  const abreviatura = c.req.query('abreviatura') ?? 'Todas';
  return c.json(await queryScansPorDia(anio, mes, idTipoServicio, abreviatura));
});

dashboardRoutes.get('/scans-por-dia/totales', async (c) => {
  const anio = Number(c.req.query('anio'));
  const mes = Number(c.req.query('mes'));
  const idTipoServicio = Number(c.req.query('idTipoServicio'));
  return c.json(await queryScansPorDia(anio, mes, idTipoServicio, 'Todas'));
});

dashboardRoutes.get('/calorias', async (c) => {
  const fechaInicio = c.req.query('fechaInicio') ?? '';
  const fechaFin = c.req.query('fechaFin') ?? '';
  const [row] = await getSql()`
    SELECT COALESCE(SUM(m.energia), 0)::double precision AS total_kcal
    FROM public.programacion_servicio p
    JOIN public.menu_diario m ON p.id_menu = m.id
    WHERE p.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
  `;
  return c.json({ totalKcal: toNum(row?.total_kcal, 0) });
});

dashboardRoutes.get('/raciones', async (c) => {
  const fechaInicio = c.req.query('fechaInicio') ?? '';
  const fechaFin = c.req.query('fechaFin') ?? '';
  const idTipoRaw = c.req.query('idTipoServicio');
  const idTipoServicio = idTipoRaw && idTipoRaw.trim() !== '' ? Number(idTipoRaw) : null;

  const [row] = await getSql()`
    SELECT
      COALESCE(SUM(p.raciones_presencial), 0)::int AS total_presencial,
      COALESCE(SUM(p.raciones_virtual), 0)::int AS total_virtual,
      COALESCE(SUM(p.raciones_prog_libre), 0)::int AS total_prog_libre
    FROM public.programacion_servicio p
    WHERE p.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
      AND (${idTipoServicio}::int IS NULL OR p.id_tipo_servicio = ${idTipoServicio}::int)
  `;
  return c.json({
    totalRacionesPresencial: toNum(row?.total_presencial, 0),
    totalRacionesVirtual: toNum(row?.total_virtual, 0),
    totalRacionesProgLibre: toNum(row?.total_prog_libre, 0),
  });
});

dashboardRoutes.get('/exportar-excel', async (c) => {
  const fechaInicio = c.req.query('fechaInicio') ?? '';
  const fechaFin = c.req.query('fechaFin') ?? '';
  const anio = Number(c.req.query('anio'));
  const mes = Number(c.req.query('mes'));

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaInicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fechaFin)) {
    return c.json({ error: 'Las fechas deben tener formato yyyy-MM-dd.' }, 400);
  }
  if (fechaInicio > fechaFin) {
    return c.json({ error: 'La fecha de inicio no puede ser posterior a la fecha de fin.' }, 400);
  }
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    return c.json({ error: 'El año ingresado no es válido.' }, 400);
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return c.json({ error: 'El mes debe estar entre 1 y 12.' }, 400);
  }

  const sql = getSql();
  const [kpiRow] = await sql`
    SELECT
      COUNT(CASE WHEN et.estado = 'Consumido' THEN 1 END)::int AS total_consumidos,
      COUNT(CASE WHEN et.estado IN ('Dobleteado', 'Tripleteado', 'Pase libre dobleteado') THEN 1 END)::int AS total_dobles,
      COUNT(CASE WHEN et.estado = 'Sin consumir' THEN 1 END)::int AS total_perdidos,
      COUNT(CASE WHEN et.estado = 'No registrado' THEN 1 END)::int AS total_no_registrado
    FROM public.ticket_alumno ta
    JOIN public.estado_ticket et ON et.id = ta.id_estado
    JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
    WHERE ps.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
  `;
  const [calRow] = await sql`
    SELECT COALESCE(SUM(m.energia), 0)::double precision AS total_kcal
    FROM public.programacion_servicio p
    JOIN public.menu_diario m ON p.id_menu = m.id
    WHERE p.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
  `;
  const [racRow] = await sql`
    SELECT
      COALESCE(SUM(p.raciones_presencial), 0)::int AS total_presencial,
      COALESCE(SUM(p.raciones_virtual), 0)::int AS total_virtual,
      COALESCE(SUM(p.raciones_prog_libre), 0)::int AS total_prog_libre
    FROM public.programacion_servicio p
    WHERE p.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
  `;

  const servicios: Array<[number, string]> = [
    [1, 'Desayuno'],
    [2, 'Almuerzo'],
    [3, 'Cena'],
  ];

  const scansPorServicio = new Map<string, Awaited<ReturnType<typeof queryScansPorDiaTodasFacultades>>>();
  const facultadesPorServicio = new Map<string, Array<{ facultad: string; abreviatura: string; totalScanners: number }>>();

  for (const [id, nombre] of servicios) {
    const [scans, facRows] = await Promise.all([
      queryScansPorDiaTodasFacultades(anio, mes, id),
      sql`
        SELECT f.nombre AS facultad, f.abreviatura, COUNT(ta.id)::int AS total_scanners
        FROM public.facultad f
        JOIN public.alumno a ON a.id_facultad = f.id
        JOIN public.ticket_alumno ta ON ta.id_alumno = a.id
        JOIN public.programacion_servicio ps ON ps.id = ta.id_programacion
        WHERE ps.fecha_programacion BETWEEN ${fechaInicio}::date AND ${fechaFin}::date
          AND ps.id_tipo_servicio = ${id}
        GROUP BY f.nombre, f.abreviatura
        ORDER BY f.abreviatura
      `,
    ]);
    scansPorServicio.set(nombre, scans);
    facultadesPorServicio.set(
      nombre,
      facRows.map((r) => ({
        facultad: String(r.facultad),
        abreviatura: String(r.abreviatura),
        totalScanners: toNum(r.total_scanners),
      })),
    );
  }

  const wb = new ExcelJS.Workbook();
  const sheetKpis = wb.addWorksheet('Resumen KPIs');
  const kpiHeader = sheetKpis.addRow(['Indicador', 'Valor']);
  styleHeaderRow(kpiHeader, 2, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000' });

  const totalKcal = toNum(calRow?.total_kcal, 0);
  sheetKpis.addRow(['Total Consumidos', String(toNum(kpiRow?.total_consumidos, 0))]);
  sheetKpis.addRow(['Total Dobles', String(toNum(kpiRow?.total_dobles, 0))]);
  sheetKpis.addRow(['Total Perdidos', String(toNum(kpiRow?.total_perdidos, 0))]);
  sheetKpis.addRow(['Total No Registrado', String(toNum(kpiRow?.total_no_registrado, 0))]);
  sheetKpis.addRow(['Total de Calorías', `${totalKcal.toFixed(2)} kcal`]);
  autoSizeWorksheet(sheetKpis, 2);

  let hayScans = false;
  for (const [servicio, data] of scansPorServicio.entries()) {
    if (data.length === 0) continue;
    hayScans = true;
    const sheet = wb.addWorksheet(`Scans - ${servicio}`);
    const dias = [...new Set(data.map((d) => Number(d.fecha.slice(8, 10))))].sort((a, b) => a - b);
    const tabla = new Map<string, Map<number, number>>();
    let totalGeneral = 0;

    for (const dto of data) {
      const dia = Number(dto.fecha.slice(8, 10));
      let map = tabla.get(dto.nombreFacultad);
      if (!map) {
        map = new Map<number, number>();
        tabla.set(dto.nombreFacultad, map);
      }
      map.set(dia, dto.totalScans);
      totalGeneral += dto.totalScans;
    }

    const hRow = sheet.addRow(['Facultad', ...dias.map((d) => `Día ${d}`), 'Total', '%']);
    styleHeaderRow(hRow, dias.length + 3, { bgArgb: 'FFFFFFCC', fontArgb: 'FF000000' });

    const totalPorDia = new Map<number, number>();
    for (const [facultad, valoresDia] of tabla.entries()) {
      let totalFac = 0;
      const dayVals = dias.map((d) => {
        const v = valoresDia.get(d) ?? 0;
        totalFac += v;
        totalPorDia.set(d, (totalPorDia.get(d) ?? 0) + v);
        return v;
      });
      const pct = totalGeneral === 0 ? 0 : (totalFac * 100) / totalGeneral;
      sheet.addRow([facultad, ...dayVals, totalFac, `${pct.toFixed(1)}%`]);
    }

    const totRow = sheet.addRow(['TOTAL', ...dias.map((d) => totalPorDia.get(d) ?? 0), totalGeneral, '100.0%']);
    styleHeaderRow(totRow, dias.length + 3, { bgArgb: 'FFFFFFCC', fontArgb: 'FF000000' });
    autoSizeWorksheet(sheet, dias.length + 3);
  }

  let hayFacultades = false;
  for (const [servicio, lista] of facultadesPorServicio.entries()) {
    if (lista.length === 0) continue;
    hayFacultades = true;
    const sheet = wb.addWorksheet(`Facultades - ${servicio}`);
    const hRow = sheet.addRow(['Facultad', 'Abreviatura', 'Total Scanners', 'Porcentaje']);
    styleHeaderRow(hRow, 4, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000' });

    const totalGen = lista.reduce((acc, f) => acc + f.totalScanners, 0);
    for (const fac of lista) {
      const r = sheet.addRow([fac.facultad, fac.abreviatura, fac.totalScanners, totalGen === 0 ? 0 : fac.totalScanners / totalGen]);
      r.getCell(4).numFmt = '0.0%';
    }
    const totRow = sheet.addRow(['TOTAL', '', totalGen, 1.0]);
    totRow.getCell(4).numFmt = '0.0%';
    autoSizeWorksheet(sheet, 4);

    const pngBuf = renderBarChartPng(
      `Total de Scanners - ${servicio}`,
      lista.map((f) => ({ label: f.abreviatura, value: f.totalScanners })),
    );
    const imgId = wb.addImage({ buffer: pngBuf, extension: 'png' });
    sheet.addImage(imgId, { tl: { col: 5, row: 1 }, ext: { width: 640, height: 320 } });
  }

  const totalPres = toNum(racRow?.total_presencial, 0);
  const totalVirt = toNum(racRow?.total_virtual, 0);
  const totalPL = toNum(racRow?.total_prog_libre, 0);
  const totalRac = totalPres + totalVirt + totalPL;
  const hayRaciones = totalRac > 0;

  if (hayRaciones) {
    const sheet = wb.addWorksheet('Raciones Totales');
    const hRow = sheet.addRow(['Tipo de Ración', 'Cantidad', 'Porcentaje']);
    styleHeaderRow(hRow, 3, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000' });

    const entries: Array<[string, number]> = [
      ['Presencial', totalPres],
      ['Virtual', totalVirt],
      ['Pase Libre', totalPL],
    ];
    for (const [tipo, cant] of entries) {
      const r = sheet.addRow([tipo, cant, totalRac === 0 ? 0 : cant / totalRac]);
      r.getCell(3).numFmt = '0.0%';
    }
    const totRow = sheet.addRow(['TOTAL', totalRac, 1.0]);
    totRow.getCell(3).numFmt = '0.0%';
    autoSizeWorksheet(sheet, 3);

    const pngBuf = renderBarChartPng(
      'Raciones totales',
      entries.map(([label, value]) => ({ label, value })),
      '#16A34A',
    );
    const imgId = wb.addImage({ buffer: pngBuf, extension: 'png' });
    sheet.addImage(imgId, { tl: { col: 4, row: 1 }, ext: { width: 600, height: 300 } });
  }

  if (!hayScans && !hayFacultades && !hayRaciones) {
    const sheet = wb.addWorksheet('Sin datos');
    sheet.getRow(3).getCell(1).value = 'No se registraron datos para el rango seleccionado.';
    sheet.mergeCells(3, 1, 3, 6);
    autoSizeWorksheet(sheet, 1);
  }

  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'dashboard_comedor.xlsx');
});
