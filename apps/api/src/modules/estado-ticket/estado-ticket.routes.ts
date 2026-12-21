import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import { renderBarChartPng, renderPieChartPng } from '../../lib/charts.js';
import {
  autoSizeWorksheet,
  sendXlsxBuffer,
  styleDataRow,
  styleHeaderRow,
  workbookToBuffer,
} from '../../lib/excel.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

export const estadoTicketRoutes = new Hono();
estadoTicketRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

export async function queryServicioFacultadPorRango(inicio: string, fin: string) {
  const rows = await getSql()`
    SELECT
      ts.nombre AS servicio,
      f.nombre AS facultad,
      COUNT(*)::int AS cantidad
    FROM public.ticket_alumno ta
    JOIN public.programacion_servicio ps ON ta.id_programacion = ps.id
    JOIN public.tipo_servicio ts ON ps.id_tipo_servicio = ts.id
    JOIN public.alumno a ON ta.id_alumno = a.id
    JOIN public.facultad f ON a.id_facultad = f.id
    WHERE ta.id_estado IN (1, 2, 3, 4, 5, 6)
      AND ta.fecha_generacion >= ${inicio}::date::timestamp
      AND ta.fecha_generacion < (${fin}::date + INTERVAL '1 day')::timestamp
    GROUP BY ts.nombre, f.nombre
    ORDER BY ts.nombre, f.nombre
  `;
  return rows.map((r) => ({
    servicio: String(r.servicio),
    facultad: String(r.facultad),
    cantidad: toNum(r.cantidad),
  }));
}

export async function queryKpisEstadoPorRango(inicio: string, fin: string) {
  const rows = await getSql()`
    SELECT
      et.estado AS estado,
      COUNT(*)::int AS cantidad
    FROM public.ticket_alumno ta
    JOIN public.estado_ticket et ON ta.id_estado = et.id
    WHERE ta.fecha_generacion >= ${inicio}::date::timestamp
      AND ta.fecha_generacion < (${fin}::date + INTERVAL '1 day')::timestamp
    GROUP BY et.estado
    ORDER BY et.estado
  `;
  return rows.map((r) => ({
    estado: String(r.estado),
    cantidad: toNum(r.cantidad),
  }));
}

estadoTicketRoutes.get('/obtener', async (c) => {
  const rows = await getSql()`
    SELECT id, estado FROM public.estado_ticket ORDER BY id ASC
  `;
  return c.json(rows.map((r) => ({ id: toNum(r.id), estado: String(r.estado) })));
});

estadoTicketRoutes.get('/obtener_todos', async (c) => {
  const rows = await getSql()`
    SELECT et.estado, COUNT(ta.id_estado)::int AS cantidad
    FROM public.estado_ticket et
    LEFT JOIN public.ticket_alumno ta ON ta.id_estado = et.id
    GROUP BY et.id, et.estado
    ORDER BY et.id
  `;
  return c.json(rows.map((r) => ({ estado: String(r.estado), cantidad: toNum(r.cantidad) })));
});

estadoTicketRoutes.get('/por_fecha', async (c) => {
  const fecha = c.req.query('fecha') ?? '';
  const rows = await getSql()`
    SELECT et.estado, COUNT(ta.id_estado)::int AS cantidad
    FROM public.estado_ticket et
    LEFT JOIN public.ticket_alumno ta
      ON ta.id_estado = et.id
     AND ta.fecha_generacion >= ${fecha}::date::timestamp
     AND ta.fecha_generacion < (${fecha}::date + INTERVAL '1 day')::timestamp
    GROUP BY et.id, et.estado
    ORDER BY et.id
  `;
  return c.json(rows.map((r) => ({ estado: String(r.estado), cantidad: toNum(r.cantidad) })));
});

estadoTicketRoutes.get('/por_rango', async (c) => {
  const inicio = c.req.query('inicio') ?? '';
  const fin = c.req.query('fin') ?? '';
  const rows = await getSql()`
    SELECT et.estado, COUNT(ta.id_estado)::int AS cantidad
    FROM public.estado_ticket et
    LEFT JOIN public.ticket_alumno ta
      ON ta.id_estado = et.id
     AND ta.fecha_generacion >= ${inicio}::date::timestamp
     AND ta.fecha_generacion < (${fin}::date + INTERVAL '1 day')::timestamp
    GROUP BY et.id, et.estado
    ORDER BY et.id
  `;
  return c.json(rows.map((r) => ({ estado: String(r.estado), cantidad: toNum(r.cantidad) })));
});

estadoTicketRoutes.get('/por_servicio_facultad', async (c) => {
  const inicio = c.req.query('inicio') ?? '';
  const fin = c.req.query('fin') ?? '';
  return c.json(await queryServicioFacultadPorRango(inicio, fin));
});

estadoTicketRoutes.get('/exportar_excel_con_kpis', async (c) => {
  const inicio = c.req.query('inicio') ?? '';
  const fin = c.req.query('fin') ?? '';

  const [kpis, datosServicio] = await Promise.all([
    queryKpisEstadoPorRango(inicio, fin),
    queryServicioFacultadPorRango(inicio, fin),
  ]);

  const wb = new ExcelJS.Workbook();
  const sheetNames = [
    'Estados de ticket',
    'Desayuno',
    'Desayuno especial',
    'Almuerzo',
    'Almuerzo especial',
    'Cena',
  ];
  const sheets = new Map<string, ExcelJS.Worksheet>();
  for (const name of sheetNames) {
    sheets.set(name, wb.addWorksheet(name));
  }

  const hojaKpi = sheets.get('Estados de ticket')!;
  const hKpi = hojaKpi.addRow(['Estado', 'Scanners']);
  styleHeaderRow(hKpi, 2, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });

  if (kpis.length === 0) {
    const r = hojaKpi.addRow(['Sin datos', 0]);
    styleDataRow(r, 2);
  } else {
    for (const k of kpis) {
      const r = hojaKpi.addRow([k.estado, k.cantidad]);
      styleDataRow(r, 2);
    }
    const pieBuf = renderPieChartPng(
      'Estados de ticket',
      kpis.map((k) => ({ label: k.estado, value: k.cantidad })),
    );
    const pieId = wb.addImage({ buffer: pieBuf, extension: 'png' });
    hojaKpi.addImage(pieId, { tl: { col: 3, row: 1 }, ext: { width: 560, height: 300 } });
  }
  autoSizeWorksheet(hojaKpi, 2);

  const grouped = new Map<string, Array<{ servicio: string; facultad: string; cantidad: number }>>();
  for (const reg of datosServicio) {
    const list = grouped.get(reg.servicio) ?? [];
    list.push(reg);
    grouped.set(reg.servicio, list);
  }

  for (const servicio of sheetNames) {
    if (servicio === 'Estados de ticket') continue;
    const hoja = sheets.get(servicio)!;
    const head = hoja.addRow(['Facultad', 'Scanners', '%']);
    styleHeaderRow(head, 3, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });

    const registros = grouped.get(servicio) ?? [];
    let total = 0;

    if (registros.length === 0) {
      const r = hoja.addRow(['Sin datos', 0, '0%']);
      styleDataRow(r, 3);
      const tot = hoja.addRow(['Total', 0, '100%']);
      styleHeaderRow(tot, 3, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });
    } else {
      total = registros.reduce((acc, item) => acc + item.cantidad, 0);
      for (const reg of registros) {
        const pct = total === 0 ? 0 : reg.cantidad / total;
        const r = hoja.addRow([reg.facultad, reg.cantidad, pct]);
        styleDataRow(r, 3);
        r.getCell(3).numFmt = '0.00%';
      }
      const tot = hoja.addRow(['Total', total, '100%']);
      styleHeaderRow(tot, 3, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });

      const barBuf = renderBarChartPng(
        `Scanners - ${servicio}`,
        registros.map((r) => ({ label: r.facultad, value: r.cantidad })),
      );
      const barId = wb.addImage({ buffer: barBuf, extension: 'png' });
      hoja.addImage(barId, { tl: { col: 4, row: 1 }, ext: { width: 640, height: 320 } });
    }
    autoSizeWorksheet(hoja, 3);
  }

  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'dashboard.xlsx');
});
