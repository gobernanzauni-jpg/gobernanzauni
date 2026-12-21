import { Hono } from 'hono';
import { z } from 'zod';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, NotFoundError } from '../../db/errors.js';
import { publishProgramacionEvent } from '../../lib/realtime.js';
import { todayLima } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import {
  actualizarTotalesWS,
  decrementarPaseManual,
  incrementarPaseManual,
  obtenerPasesManualles,
  obtenerRacionesDisponInicio,
  obtenerRacionesDisponSimple,
  sumCupoRealPorArea,
  verificarInvariantes,
} from './raciones.service.js';

const paseManualSchema = z.object({
  idProgramacion: z.coerce.number().int().positive(),
  idArea: z.coerce.number().int().positive(),
  operacion: z.string(),
});

export const racionesRoutes = new Hono();
racionesRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

racionesRoutes.get('/iniciales', async (c) => {
  const idProgramacion = Number(c.req.query('idProgramacion'));
  const idArea = Number(c.req.query('idArea'));
  return c.json(await obtenerRacionesDisponInicio(idProgramacion, idArea));
});

racionesRoutes.get('/simple', async (c) => {
  const idProgramacion = Number(c.req.query('idProgramacion'));
  const idArea = Number(c.req.query('idArea'));
  return c.json(await obtenerRacionesDisponSimple(idProgramacion, idArea));
});

racionesRoutes.get('/area_servicio', async (c) => {
  const inicio = c.req.query('inicio') ?? '';
  const fin = c.req.query('fin') ?? '';
  const sql = getSql();
  const rows = await sql`
    SELECT
      a.id AS area_id,
      a.area AS area_nombre,
      ts.id AS servicio_id,
      ts.nombre AS servicio_nombre,
      COUNT(DISTINCT t.id_alumno)::int AS alumnos,
      COALESCE(SUM(r.cant_programado), 0)::int AS raciones_programadas,
      COALESCE(SUM(r.cant_recepcion), 0)::int AS raciones_consumidas,
      COALESCE(SUM(r.cant_programado - r.cant_recepcion), 0)::int AS raciones_disponibles
    FROM public.racion r
    JOIN public.area_recepcion a ON a.id = r.id_area
    JOIN public.programacion_servicio p ON p.id = r.id_programacion
    JOIN public.tipo_servicio ts ON ts.id = p.id_tipo_servicio
    LEFT JOIN public.ticket_alumno t ON t.id_programacion = p.id AND t.id_area = a.id
    WHERE p.fecha_programacion BETWEEN ${inicio}::date AND ${fin}::date
    GROUP BY a.id, a.area, ts.id, ts.nombre
    ORDER BY a.area, ts.nombre
  `;
  return c.json(
    rows.map((r) => ({
      areaId: toNum(r.area_id),
      areaNombre: r.area_nombre,
      servicioId: toNum(r.servicio_id),
      servicioNombre: r.servicio_nombre,
      alumnos: toNum(r.alumnos),
      racionesProgramadas: toNum(r.raciones_programadas),
      racionesConsumidas: toNum(r.raciones_consumidas),
      racionesDisponibles: toNum(r.raciones_disponibles),
    })),
  );
});

racionesRoutes.get('/pases_libres/total', async (c) => {
  const sql = getSql();
  const [row] = await sql`SELECT COUNT(*)::int AS total FROM public.pase_libre`;
  return c.json({ totalPasesLibres: toNum(row?.total, 0) });
});

racionesRoutes.get('/websocket-areas/:idProgramacion', async (c) => {
  const idProgramacion = Number(c.req.param('idProgramacion'));
  return c.json(await actualizarTotalesWS(idProgramacion));
});

racionesRoutes.get('/area_servicio/hoy', async (c) => {
  const hoy = todayLima();
  const sql = getSql();
  const rows = await sql`
    SELECT
      a.id AS area_id,
      a.area AS area_nombre,
      ts.id AS servicio_id,
      ts.nombre AS servicio_nombre,
      COALESCE(SUM(r.cant_programado), 0)::int AS raciones_programadas,
      COALESCE(SUM(r.cant_recepcion), 0)::int AS raciones_consumidas,
      COALESCE(SUM(r.cant_programado - r.cant_recepcion), 0)::int AS raciones_disponibles,
      COUNT(DISTINCT ta.id_alumno)::int AS alumnos
    FROM public.programacion_servicio ps
    JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
    JOIN public.racion r ON r.id_programacion = ps.id
    JOIN public.area_recepcion a ON a.id = r.id_area
    LEFT JOIN public.ticket_alumno ta ON ta.id_programacion = ps.id AND ta.id_area = a.id
    WHERE ps.fecha_programacion = ${hoy}::date
    GROUP BY a.id, a.area, ts.id, ts.nombre
    ORDER BY ts.nombre, a.area
  `;
  return c.json(
    rows.map((r) => ({
      areaId: toNum(r.area_id),
      areaNombre: r.area_nombre,
      servicioId: toNum(r.servicio_id),
      servicioNombre: r.servicio_nombre,
      racionesProgramadas: toNum(r.raciones_programadas),
      racionesConsumidas: toNum(r.raciones_consumidas),
      racionesDisponibles: toNum(r.raciones_disponibles),
      alumnos: toNum(r.alumnos),
    })),
  );
});

racionesRoutes.get('/resumen-hoy', async (c) => {
  const hoy = todayLima();
  const sql = getSql();
  const rows = await sql`
    SELECT
      ps.id AS id_programacion,
      ts.nombre AS tipo_servicio,
      ((ps.raciones_presencial + ps.raciones_virtual) - COALESCE(SUM(r.cant_recepcion), 0))::int AS total_sin_consumir,
      COALESCE(SUM(r.cant_registro_presencial), 0)::int AS reserv_presencial,
      COALESCE(SUM(r.cant_registro_virtual), 0)::int AS reserv_virtual
    FROM public.programacion_servicio ps
    JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
    LEFT JOIN public.racion r ON r.id_programacion = ps.id
    WHERE ps.fecha_programacion = ${hoy}::date
    GROUP BY ts.nombre, ps.id, ps.raciones_presencial, ps.raciones_virtual, ps.id_tipo_servicio
    ORDER BY ps.id_tipo_servicio
  `;
  return c.json(
    rows.map((r) => ({
      idProgramacion: toNum(r.id_programacion),
      tipoServicio: String(r.tipo_servicio),
      totalSinConsumir: toNum(r.total_sin_consumir),
      reservPresencial: toNum(r.reserv_presencial),
      reservVirtual: toNum(r.reserv_virtual),
    })),
  );
});

racionesRoutes.post('/pase-manual', async (c) => {
  const body = paseManualSchema.parse(await c.req.json());
  const sql = getSql();
  const [prog] = await sql`
    SELECT id, id_tipo_servicio, fecha_programacion::text AS fecha_programacion
    FROM public.programacion_servicio
    WHERE id = ${body.idProgramacion}
    LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }

  const op = body.operacion.toLowerCase();
  if (op === 'incrementar') {
    await incrementarPaseManual(body.idProgramacion, body.idArea, sql);
  } else if (op === 'decrementar') {
    await decrementarPaseManual(body.idProgramacion, body.idArea, sql);
  } else {
    throw new BadRequestError('Operación inválida para pase manual.');
  }

  const totales = await actualizarTotalesWS(body.idProgramacion, sql);
  await publishProgramacionEvent(
    {
      id: toNum(prog.id),
      idTipoServicio: toNum(prog.id_tipo_servicio),
      fechaProgramacion: String(prog.fecha_programacion),
    },
    'raciones',
    'RACIONES_ACTUALIZADAS',
    totales,
  );
  return c.json(totales);
});

racionesRoutes.get('/pase-manual', async (c) => {
  const idProgramacion = Number(c.req.query('idProgramacion'));
  const idArea = Number(c.req.query('idArea'));
  const cantidad = await obtenerPasesManualles(idProgramacion, idArea);
  return c.json({
    pasesManualles: cantidad,
    idProgramacion,
    idArea,
  });
});

racionesRoutes.get('/verificar/:idProgramacion', async (c) => {
  const idProgramacion = Number(c.req.param('idProgramacion'));
  return c.json(await verificarInvariantes(idProgramacion));
});

racionesRoutes.get('/areas-disponibles/:idProgramacion', async (c) => {
  const idProgramacion = Number(c.req.param('idProgramacion'));
  const sql = getSql();
  const [prog] = await sql`
    SELECT id FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }

  const areasConCupo = await sql`
    SELECT a.id, a.area
    FROM public.area_recepcion a
    WHERE a.id IN (
      SELECT DISTINCT r.id_area
      FROM public.racion r
      WHERE r.id_programacion = ${idProgramacion}
        AND (r.cant_registro_presencial + r.cant_registro_virtual) > 0
    )
    ORDER BY a.id
  `;

  const result: Array<{ id: number; area: string }> = [];
  for (const a of areasConCupo) {
    const idArea = toNum(a.id);
    if ((await sumCupoRealPorArea(idProgramacion, idArea, sql)) > 0) {
      result.push({ id: idArea, area: String(a.area) });
    }
  }
  return c.json(result);
});
