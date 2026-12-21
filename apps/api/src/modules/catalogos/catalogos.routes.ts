import { Hono } from 'hono';
import { and, asc, eq, ilike, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, getSql, toNum } from '../../db/client.js';
import {
  areaRecepcion,
  configEmisionTicket,
  especialidad,
  facultad,
  programacionServicio,
  situacionAlumno,
  tipoServicio,
  turno,
  turnoProgramado,
} from '../../db/schema.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../db/errors.js';
import { normalizeTimeString, timeToSeconds, todayLima } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

function formatJavaLocalTime(raw: string): string {
  if (/^\d{2}:\d{2}:00$/.test(raw)) {
    return raw.slice(0, 5);
  }
  return raw;
}

export const facultadRoutes = new Hono();
facultadRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));
facultadRoutes.get('/obtener_todas', async (c) => {
  const rows = await getDb().select().from(facultad).orderBy(asc(facultad.id));
  return c.json(rows);
});

export const especialidadRoutes = new Hono();
especialidadRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));
especialidadRoutes.get('/obtener_todas', async (c) => {
  const rows = await getDb().select().from(especialidad).orderBy(asc(especialidad.id));
  return c.json(rows);
});
especialidadRoutes.get('/obtener_por_facultad/:idFacultad', async (c) => {
  const idFacultad = Number(c.req.param('idFacultad'));
  const rows = await getDb()
    .select()
    .from(especialidad)
    .where(eq(especialidad.idFacultad, idFacultad))
    .orderBy(asc(especialidad.id));
  return c.json(rows);
});

export const situacionRoutes = new Hono();
situacionRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));
situacionRoutes.get('/obtener_todas', async (c) => {
  const rows = await getDb().select().from(situacionAlumno).orderBy(asc(situacionAlumno.id));
  return c.json(rows);
});

const tipoServicioSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio.'),
});

export const tipoServicioRoutes = new Hono();
tipoServicioRoutes.use('*', requireAuth);

tipoServicioRoutes.get('/obtener', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const rows = await getDb().select().from(tipoServicio).orderBy(asc(tipoServicio.id));
  return c.json(rows);
});

tipoServicioRoutes.get('/buscar', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const nombre = c.req.query('nombre') ?? '';
  const rows = await getDb()
    .select()
    .from(tipoServicio)
    .where(ilike(tipoServicio.nombre, `%${nombre}%`))
    .orderBy(asc(tipoServicio.id));
  return c.json(rows);
});

tipoServicioRoutes.post('/', requireRoles('ADMINISTRADOR'), async (c) => {
  const body = tipoServicioSchema.parse(await c.req.json());
  const [created] = await getDb()
    .insert(tipoServicio)
    .values({ nombre: body.nombre })
    .returning();
  return c.json(created);
});

tipoServicioRoutes.put('/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const body = tipoServicioSchema.parse(await c.req.json());
  const [updated] = await getDb()
    .update(tipoServicio)
    .set({ nombre: body.nombre })
    .where(eq(tipoServicio.id, id))
    .returning();
  if (!updated) {
    throw new NotFoundError('Tipo de servicio no encontrado.');
  }
  return c.json(updated);
});

const areaSchema = z.object({
  area: z.string().trim().min(1),
  capacidad: z.coerce.number().int().nullable().optional(),
  activo: z.boolean().optional(),
});

export const areaRoutes = new Hono();
areaRoutes.use('*', requireAuth);

areaRoutes.get('/obtener', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const rows = await getDb()
    .select({ id: areaRecepcion.id, area: areaRecepcion.area, capacidad: areaRecepcion.capacidad })
    .from(areaRecepcion);
  rows.sort((a, b) => (a.capacidad ?? 0) - (b.capacidad ?? 0));
  return c.json(rows);
});

areaRoutes.get('/buscar', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const nombre = c.req.query('nombre') ?? '';
  const rows = await getDb()
    .select({ id: areaRecepcion.id, area: areaRecepcion.area, capacidad: areaRecepcion.capacidad })
    .from(areaRecepcion)
    .where(ilike(areaRecepcion.area, `%${nombre}%`));
  rows.sort((a, b) => (a.capacidad ?? 0) - (b.capacidad ?? 0));
  return c.json(rows);
});

areaRoutes.get('/activos', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const rows = await getDb()
    .select()
    .from(areaRecepcion)
    .where(eq(areaRecepcion.activo, true))
    .orderBy(asc(areaRecepcion.id));
  return c.json(rows);
});

areaRoutes.get('/inactivos', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const rows = await getDb()
    .select()
    .from(areaRecepcion)
    .where(eq(areaRecepcion.activo, false))
    .orderBy(asc(areaRecepcion.id));
  return c.json(rows);
});

areaRoutes.get('/existe', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const nombre = (c.req.query('nombre') ?? '').trim();
  const [found] = await getDb()
    .select({ id: areaRecepcion.id })
    .from(areaRecepcion)
    .where(and(ilike(areaRecepcion.area, nombre), eq(areaRecepcion.activo, true)))
    .limit(1);
  return c.text(found ? 'EXISTE_ACTIVA' : 'NO_EXISTE_O_INACTIVA');
});

areaRoutes.post('/', requireRoles('ADMINISTRADOR'), async (c) => {
  const body = areaSchema.parse(await c.req.json());
  const [created] = await getDb()
    .insert(areaRecepcion)
    .values({
      area: body.area,
      capacidad: body.capacidad ?? null,
      activo: body.activo ?? true,
    })
    .returning();
  return c.json(created);
});

areaRoutes.put('/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const body = areaSchema.parse(await c.req.json());
  const [updated] = await getDb()
    .update(areaRecepcion)
    .set({ area: body.area, capacidad: body.capacidad ?? null })
    .where(eq(areaRecepcion.id, id))
    .returning();
  if (!updated) {
    throw new NotFoundError('Área no encontrada');
  }
  return c.json(updated);
});

areaRoutes.delete('/eliminar/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb();
  const [area] = await db.select().from(areaRecepcion).where(eq(areaRecepcion.id, id)).limit(1);
  if (!area) {
    throw new NotFoundError('Área no encontrada');
  }
  if (!area.activo) {
    throw new BadRequestError('Área ya está desactivada.');
  }
  await db.update(areaRecepcion).set({ activo: false }).where(eq(areaRecepcion.id, id));
  return c.text('Área eliminada');
});

areaRoutes.put('/activar/:id', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb();
  const [area] = await db.select().from(areaRecepcion).where(eq(areaRecepcion.id, id)).limit(1);
  if (!area) {
    throw new BadRequestError('Área no encontrada');
  }
  if (area.activo) {
    throw new BadRequestError('El área ya está activa.');
  }
  const [updated] = await db
    .update(areaRecepcion)
    .set({ activo: true })
    .where(eq(areaRecepcion.id, id))
    .returning();
  return c.json(updated);
});

const turnoCreateSchema = z.object({
  numero: z.coerce.number().int().positive(),
  horaInicio: z.string().min(4),
  horaFin: z.string().min(4),
  idTipoServicio: z.coerce.number().int().positive(),
});

const turnoUpdateSchema = z.object({
  horaInicio: z.string().min(4),
  horaFin: z.string().min(4),
});

export const turnoRoutes = new Hono();
turnoRoutes.use('*', requireAuth);

turnoRoutes.get('/por-programacion', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const idTipoServicio = Number(c.req.query('idTipoServicio'));
  const fecha = c.req.query('fecha') ?? '';
  const db = getDb();

  const [prog] = await db
    .select({ id: programacionServicio.id })
    .from(programacionServicio)
    .where(
      and(
        eq(programacionServicio.fechaProgramacion, fecha),
        eq(programacionServicio.idTipoServicio, idTipoServicio),
      ),
    )
    .limit(1);

  if (!prog) {
    return c.json([]);
  }

  const rows = await db
    .select()
    .from(turnoProgramado)
    .where(eq(turnoProgramado.idProgramacion, prog.id))
    .orderBy(asc(turnoProgramado.numero));

  return c.json(
    rows.map((tp) => ({
      id: tp.id,
      numero: tp.numero,
      horaInicio: formatJavaLocalTime(tp.horaInicio),
      horaFin: formatJavaLocalTime(tp.horaFin),
    })),
  );
});

turnoRoutes.get('/por_servicio/:id', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const id = Number(c.req.param('id'));
  const rows = await getDb()
    .select()
    .from(turno)
    .where(eq(turno.idTipoServicio, id))
    .orderBy(asc(turno.numero));

  return c.json(
    rows.map((t) => ({
      id: t.id,
      numero: t.numero,
      horaInicio: formatJavaLocalTime(t.horaInicio),
      horaFin: formatJavaLocalTime(t.horaFin),
    })),
  );
});

turnoRoutes.get('/cantidadTurnos/:tipoServicioId', requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const tipoServicioId = Number(c.req.param('tipoServicioId'));
  const db = getDb();
  const hoy = todayLima();

  const [prog] = await db
    .select({ id: programacionServicio.id })
    .from(programacionServicio)
    .where(
      and(
        eq(programacionServicio.fechaProgramacion, hoy),
        eq(programacionServicio.idTipoServicio, tipoServicioId),
      ),
    )
    .limit(1);

  if (!prog) {
    throw new NotFoundError('No se encontro la programación Servicio');
  }

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(turnoProgramado)
    .where(eq(turnoProgramado.idProgramacion, prog.id));

  return c.json(toNum(countRow?.count));
});

turnoRoutes.post('/', requireRoles('ADMINISTRADOR'), async (c) => {
  const body = turnoCreateSchema.parse(await c.req.json());
  const inicio = normalizeTimeString(body.horaInicio);
  const fin = normalizeTimeString(body.horaFin);
  if (timeToSeconds(fin) <= timeToSeconds(inicio)) {
    throw new BadRequestError('La hora de fin debe ser mayor que la de inicio.');
  }

  const db = getDb();
  const [tipo] = await db
    .select()
    .from(tipoServicio)
    .where(eq(tipoServicio.id, body.idTipoServicio))
    .limit(1);
  if (!tipo) {
    throw new NotFoundError('Tipo de servicio no encontrado');
  }

  const [created] = await db
    .insert(turno)
    .values({
      numero: body.numero,
      horaInicio: inicio,
      horaFin: fin,
      idTipoServicio: body.idTipoServicio,
    })
    .returning();

  return c.json({
    ...created,
    horaInicio: formatJavaLocalTime(created.horaInicio),
    horaFin: formatJavaLocalTime(created.horaFin),
    tipoServicio: tipo,
  });
});

turnoRoutes.put('/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const body = turnoUpdateSchema.parse(await c.req.json());
  const inicio = normalizeTimeString(body.horaInicio);
  const fin = normalizeTimeString(body.horaFin);
  if (timeToSeconds(fin) <= timeToSeconds(inicio)) {
    throw new BadRequestError('La hora de fin debe ser mayor que la de inicio.');
  }

  const [updated] = await getDb()
    .update(turno)
    .set({ horaInicio: inicio, horaFin: fin })
    .where(eq(turno.id, id))
    .returning();

  if (!updated) {
    throw new NotFoundError('Turno no encontrado');
  }

  return c.json({
    id: updated.id,
    numero: updated.numero,
    horaInicio: formatJavaLocalTime(updated.horaInicio),
    horaFin: formatJavaLocalTime(updated.horaFin),
  });
});

turnoRoutes.delete('/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  await getDb().delete(turno).where(eq(turno.id, id));
  return c.body(null, 204);
});

const configEmisionSchema = z.object({
  horaInicioEmision: z.string().min(4),
  horaFinEmision: z.string().min(4),
  activo: z.boolean(),
  modalidad: z.string(),
  idTipoServicio: z.coerce.number().int().positive(),
});

export const configEmisionRoutes = new Hono();
configEmisionRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

configEmisionRoutes.get('/', async (c) => {
  const sqlClient = getSql();
  const rows = await sqlClient`
    SELECT c.id, c.hora_inicio_emision, c.hora_fin_emision, c.activo, c.modalidad,
           ts.id AS ts_id, ts.nombre AS ts_nombre
    FROM public.config_emision_ticket c
    JOIN public.tipo_servicio ts ON ts.id = c.id_tipo_servicio
    ORDER BY c.id
  `;
  return c.json(
    rows.map((r) => ({
      id: r.id,
      horaInicioEmision: formatJavaLocalTime(String(r.hora_inicio_emision)),
      horaFinEmision: formatJavaLocalTime(String(r.hora_fin_emision)),
      activo: Boolean(r.activo),
      modalidad: r.modalidad,
      tipoServicio: { id: r.ts_id, nombre: r.ts_nombre },
    })),
  );
});

configEmisionRoutes.get('/:idTipoServicio/:modalidad', async (c) => {
  const idTipoServicio = Number(c.req.param('idTipoServicio'));
  const modalidad = c.req.param('modalidad');
  const sqlClient = getSql();
  const [r] = await sqlClient`
    SELECT c.id, c.hora_inicio_emision, c.hora_fin_emision, c.activo, c.modalidad,
           ts.id AS ts_id, ts.nombre AS ts_nombre
    FROM public.config_emision_ticket c
    JOIN public.tipo_servicio ts ON ts.id = c.id_tipo_servicio
    WHERE c.id_tipo_servicio = ${idTipoServicio} AND c.modalidad = ${modalidad}
    LIMIT 1
  `;
  if (!r) {
    return c.body(null, 404);
  }
  return c.json({
    id: r.id,
    horaInicioEmision: formatJavaLocalTime(String(r.hora_inicio_emision)),
    horaFinEmision: formatJavaLocalTime(String(r.hora_fin_emision)),
    activo: Boolean(r.activo),
    modalidad: r.modalidad,
    tipoServicio: { id: r.ts_id, nombre: r.ts_nombre },
  });
});

function validateConfigEmision(input: z.infer<typeof configEmisionSchema>) {
  if (input.modalidad !== 'PRESENCIAL' && input.modalidad !== 'VIRTUAL') {
    throw new BadRequestError('La modalidad debe ser PRESENCIAL o VIRTUAL');
  }
  const inicio = normalizeTimeString(input.horaInicioEmision);
  const fin = normalizeTimeString(input.horaFinEmision);
  if (timeToSeconds(inicio) >= timeToSeconds(fin)) {
    throw new BadRequestError('La hora de inicio debe ser menor que la hora de fin');
  }
  return { inicio, fin };
}

configEmisionRoutes.post('/', async (c) => {
  const body = configEmisionSchema.parse(await c.req.json());
  const { inicio, fin } = validateConfigEmision(body);
  const db = getDb();

  const [existing] = await db
    .select({ id: configEmisionTicket.id })
    .from(configEmisionTicket)
    .where(
      and(
        eq(configEmisionTicket.idTipoServicio, body.idTipoServicio),
        eq(configEmisionTicket.modalidad, body.modalidad),
      ),
    )
    .limit(1);

  if (existing) {
    throw new ConflictError('Ya existe una configuración para este servicio y modalidad');
  }

  const [ts] = await db
    .select()
    .from(tipoServicio)
    .where(eq(tipoServicio.id, body.idTipoServicio))
    .limit(1);
  if (!ts) {
    throw new NotFoundError('Tipo de servicio no encontrado');
  }

  const [created] = await db
    .insert(configEmisionTicket)
    .values({
      horaInicioEmision: inicio,
      horaFinEmision: fin,
      activo: body.activo,
      modalidad: body.modalidad,
      idTipoServicio: body.idTipoServicio,
    })
    .returning();

  return c.json(
    {
      id: created.id,
      horaInicioEmision: formatJavaLocalTime(created.horaInicioEmision),
      horaFinEmision: formatJavaLocalTime(created.horaFinEmision),
      activo: created.activo,
      modalidad: created.modalidad,
      tipoServicio: ts,
    },
    201,
  );
});

configEmisionRoutes.put('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = configEmisionSchema.parse(await c.req.json());
  const { inicio, fin } = validateConfigEmision(body);
  const db = getDb();

  const [updated] = await db
    .update(configEmisionTicket)
    .set({
      horaInicioEmision: inicio,
      horaFinEmision: fin,
      activo: body.activo,
    })
    .where(eq(configEmisionTicket.id, id))
    .returning();

  if (!updated) {
    throw new NotFoundError('Configuración no encontrada');
  }

  const [ts] = await db
    .select()
    .from(tipoServicio)
    .where(eq(tipoServicio.id, updated.idTipoServicio))
    .limit(1);

  return c.json({
    id: updated.id,
    horaInicioEmision: formatJavaLocalTime(updated.horaInicioEmision),
    horaFinEmision: formatJavaLocalTime(updated.horaFinEmision),
    activo: updated.activo,
    modalidad: updated.modalidad,
    tipoServicio: ts,
  });
});

export const menuRoutes = new Hono();
menuRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

menuRoutes.get('/energia_total', async (c) => {
  const inicio = c.req.query('inicio') ?? '';
  const fin = c.req.query('fin') ?? '';
  const sqlClient = getSql();
  const [row] = await sqlClient`
    SELECT COALESCE(SUM(m.energia), 0)::float8 AS total
    FROM public.programacion_servicio ps
    JOIN public.menu_diario m ON m.id = ps.id_menu
    WHERE ps.fecha_programacion BETWEEN ${inicio}::date AND ${fin}::date
  `;
  return c.json(toNum(row?.total, 0));
});
