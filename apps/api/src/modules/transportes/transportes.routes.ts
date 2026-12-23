import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { getSql } from '../../db/client.js';
import { BadRequestError, ForbiddenError } from '../../db/errors.js';
import { requireAuth } from '../../middleware/auth.js';
import {
  addParaderoToSentido,
  createAviso,
  createRuta,
  createTransportesUsuario,
  createUnidad,
  deleteRuta,
  generarTrasladosParaFecha,
  getCentroControlFeed,
  getParametros,
  getReportesResumen,
  getRutasCatalogo,
  ingestPosicion,
  listAvisos,
  listParaderos,
  listPropuestasParadero,
  listTransportesUsuarios,
  listTraslados,
  listUnidades,
  registrarLectura,
  removeParaderoFromSentido,
  reorderParaderos,
  replaceTrasladoUnidad,
  suspendTraslado,
  updateParametro,
  updateParadero,
  updateRuta,
  updateRutaSentido,
  updateTransportesPermiso,
  updateTrasladoEstado,
  updateUnidad,
} from './transportes.service.js';

/**
 * Isolates ERP Transportes from ERP Comedor using `core.role_grant` (`scope_area = 'TRANSPORTES'`),
 * while still allowing global `ADMINISTRADOR` accounts.
 */
const requireTransportesRole: MiddlewareHandler = async (c, next) => {
  const user = c.get('authUser');
  if (user.rol === 'ADMINISTRADOR') {
    await next();
    return;
  }
  const [grant] = await getSql()`
    SELECT role_code FROM core.role_grant
    WHERE actor_id = ${user.username}
      AND scope_area = 'TRANSPORTES'
      AND status = 'ACTIVE'
    LIMIT 1
  `;
  if (!grant) {
    throw new ForbiddenError('No tienes permisos para el módulo Transportes (La Burra).', 'TRANSPORTES_FORBIDDEN');
  }
  await next();
};

const requireTransportesAdmin: MiddlewareHandler = async (c, next) => {
  const user = c.get('authUser');
  if (user.rol === 'ADMINISTRADOR') {
    await next();
    return;
  }
  const [grant] = await getSql()`
    SELECT role_code FROM core.role_grant
    WHERE actor_id = ${user.username}
      AND scope_area = 'TRANSPORTES'
      AND role_code = 'ADMIN_TRANSPORTES'
      AND status = 'ACTIVE'
    LIMIT 1
  `;
  if (!grant) {
    throw new ForbiddenError('Solo administradores de Transportes pueden gestionar usuarios y permisos.', 'TRANSPORTES_ADMIN_REQUIRED');
  }
  await next();
};

const rutaCreateSchema = z.object({
  slug: z.string().min(2).max(48),
  name: z.string().min(2).max(80),
  zone: z.string().max(120).default(''),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#7A1610'),
  puntoUni: z.string().max(100).optional(),
  horaPartidaIda: z.string().optional(),
  horaPartidaRetorno: z.string().optional(),
  horarioPorConfirmar: z.boolean().optional(),
});

const sentidoUpdateSchema = z.object({
  puntoUni: z.string().max(100).optional(),
  horaPartida: z.string().optional(),
  horarioPorConfirmar: z.boolean().optional(),
  notaHorario: z.string().max(200).nullable().optional(),
  polyline: z.array(z.tuple([z.number(), z.number()])).optional(),
  distanceKm: z.number().min(0).optional(),
  estimatedMin: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
});

const paraderoAddSchema = z.object({
  existingParaderoId: z.coerce.number().int().positive().optional(),
  name: z.string().min(2).max(120).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  geofenceRadiusM: z.coerce.number().int().min(10).max(1000).optional(),
  reference: z.string().max(200).nullable().optional(),
  minutesFromStart: z.number().min(0).max(300).optional(),
});

const unidadSchema = z.object({
  codigo: z.string().min(2).max(24),
  placa: z.string().min(4).max(20),
  aforoReferencial: z.coerce.number().int().min(1).max(300).default(80),
  gpsDeviceId: z.string().max(80).nullable().optional(),
  status: z.enum(['ACTIVO', 'MANTENIMIENTO', 'FUERA_SERVICIO']).optional(),
});

const posicionSchema = z.object({
  trasladoId: z.coerce.number().int().positive(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(160).optional(),
  heading: z.number().min(0).max(360).optional(),
  source: z.enum(['HARDWARE', 'DRIVER_APP', 'SIMULATED']).optional(),
});

const lecturaSchema = z.object({
  trasladoId: z.coerce.number().int().positive(),
  codigoEscaneado: z.string().trim().min(1),
  tipo: z.enum(['SUBIDA', 'BAJADA']).default('SUBIDA'),
  paraderoId: z.coerce.number().int().positive().nullable().optional(),
  offlineClientId: z.string().max(80).nullable().optional(),
});

export const transportesRoutes = new Hono();
transportesRoutes.use('*', requireAuth, requireTransportesRole);

// Rutas & editor en mapa
transportesRoutes.get('/rutas', async (c) => {
  const includeInactive = c.req.query('all') === 'true';
  return c.json(await getRutasCatalogo(includeInactive));
});

transportesRoutes.post('/rutas', async (c) => {
  const parsed = rutaCreateSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  return c.json(await createRuta(parsed.data), 201);
});

transportesRoutes.put('/rutas/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  return c.json(
    await updateRuta(id, {
      name: typeof body.name === 'string' ? body.name : undefined,
      zone: typeof body.zone === 'string' ? body.zone : undefined,
      colorHex: typeof body.colorHex === 'string' ? body.colorHex : undefined,
      active: typeof body.active === 'boolean' ? body.active : undefined,
    }),
  );
});

transportesRoutes.delete('/rutas/:id', async (c) => {
  return c.json(await deleteRuta(Number(c.req.param('id'))));
});

transportesRoutes.put('/rutas/:id/sentidos/:dir', async (c) => {
  const id = Number(c.req.param('id'));
  const dir = c.req.param('dir').toUpperCase();
  if (dir !== 'IDA' && dir !== 'RETORNO') throw new BadRequestError('Sentido inválido (IDA o RETORNO).');
  const parsed = sentidoUpdateSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  return c.json(await updateRutaSentido(id, dir, parsed.data));
});

transportesRoutes.post('/rutas/:id/sentidos/:dir/paraderos', async (c) => {
  const id = Number(c.req.param('id'));
  const dir = c.req.param('dir').toUpperCase();
  if (dir !== 'IDA' && dir !== 'RETORNO') throw new BadRequestError('Sentido inválido.');
  const parsed = paraderoAddSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  return c.json(await addParaderoToSentido(id, dir, parsed.data), 201);
});

transportesRoutes.delete('/rutas/:id/sentidos/:dir/paraderos/:rpId', async (c) => {
  const id = Number(c.req.param('id'));
  const dir = c.req.param('dir').toUpperCase();
  if (dir !== 'IDA' && dir !== 'RETORNO') throw new BadRequestError('Sentido inválido.');
  return c.json(await removeParaderoFromSentido(id, dir, Number(c.req.param('rpId'))));
});

transportesRoutes.post('/rutas/:id/sentidos/:dir/reordenar', async (c) => {
  const id = Number(c.req.param('id'));
  const dir = c.req.param('dir').toUpperCase();
  if (dir !== 'IDA' && dir !== 'RETORNO') throw new BadRequestError('Sentido inválido.');
  const parsed = z.object({ orderedIds: z.array(z.coerce.number().int().positive()) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Lista orderedIds inválida.');
  return c.json(await reorderParaderos(id, dir, parsed.data.orderedIds));
});

// Paraderos maestros
transportesRoutes.get('/paraderos', async (c) => c.json(await listParaderos()));
transportesRoutes.put('/paraderos/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  return c.json(
    await updateParadero(id, {
      name: typeof body.name === 'string' ? body.name : undefined,
      lat: typeof body.lat === 'number' ? body.lat : undefined,
      lon: typeof body.lon === 'number' ? body.lon : undefined,
      geofenceRadiusM: typeof body.geofenceRadiusM === 'number' ? body.geofenceRadiusM : undefined,
      reference: body.reference === null ? null : typeof body.reference === 'string' ? body.reference : undefined,
    }),
  );
});

// Flota y aforo referencial
transportesRoutes.get('/unidades', async (c) => c.json(await listUnidades()));
transportesRoutes.post('/unidades', async (c) => {
  const parsed = unidadSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  return c.json(await createUnidad(parsed.data), 201);
});
transportesRoutes.put('/unidades/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  return c.json(
    await updateUnidad(id, {
      placa: typeof body.placa === 'string' ? body.placa : undefined,
      aforoReferencial: typeof body.aforoReferencial === 'number' ? body.aforoReferencial : undefined,
      gpsDeviceId: body.gpsDeviceId === null ? null : typeof body.gpsDeviceId === 'string' ? body.gpsDeviceId : undefined,
      status:
        body.status === 'ACTIVO' || body.status === 'MANTENIMIENTO' || body.status === 'FUERA_SERVICIO'
          ? body.status
          : undefined,
      active: typeof body.active === 'boolean' ? body.active : undefined,
    }),
  );
});

// Viajes diarios, generación automática, suspensiones y reemplazos
transportesRoutes.get('/traslados', async (c) => c.json(await listTraslados(c.req.query('fecha'))));
transportesRoutes.post('/traslados/generar', async (c) => {
  const parsed = z.object({ fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Formato de fecha inválido (YYYY-MM-DD).');
  return c.json(await generarTrasladosParaFecha(parsed.data.fecha));
});
transportesRoutes.post('/traslados/:id/suspender', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z.object({ motivo: z.string().min(3).max(240) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Ingresa un motivo válido.');
  return c.json(await suspendTraslado(id, parsed.data.motivo, c.get('authUser').username));
});
transportesRoutes.put('/traslados/:id/estado', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z.object({ estado: z.enum(['programado', 'en_curso', 'cerrado', 'cancelado', 'suspendido']) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Estado inválido.');
  return c.json(await updateTrasladoEstado(id, parsed.data.estado));
});
transportesRoutes.post('/traslados/:id/reemplazo', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z.object({
    nuevaUnidadId: z.coerce.number().int().positive(),
    descripcion: z.string().min(3).max(300),
  }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Datos inválidos para reemplazo.');
  return c.json(await replaceTrasladoUnidad(id, parsed.data.nuevaUnidadId, parsed.data.descripcion, c.get('authUser').username));
});

// GPS y Escáner
transportesRoutes.post('/posiciones', async (c) => {
  const parsed = posicionSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Posición inválida.');
  return c.json(await ingestPosicion(parsed.data));
});
transportesRoutes.post('/lecturas', async (c) => {
  const parsed = lecturaSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Lectura inválida.');
  return c.json(
    await registrarLectura({
      ...parsed.data,
      recordedBy: c.get('authUser').username,
    }),
  );
});

// Parámetros, avisos, propuestas y reportes
transportesRoutes.get('/parametros', async (c) => c.json(await getParametros()));
transportesRoutes.put('/parametros/:key', async (c) => {
  const parsed = z.object({ value: z.string().min(1).max(160) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Valor inválido.');
  return c.json(await updateParametro(c.req.param('key'), parsed.data.value));
});
transportesRoutes.get('/avisos', async (c) => c.json(await listAvisos()));
transportesRoutes.post('/avisos', async (c) => {
  const parsed = z.object({
    rutaId: z.coerce.number().int().positive().nullable().optional(),
    titulo: z.string().min(3).max(140),
    mensaje: z.string().min(3).max(1000),
    severidad: z.enum(['INFO', 'ALERTA', 'URGENTE']).optional(),
  }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Aviso inválido.');
  return c.json(await createAviso({ ...parsed.data, createdBy: c.get('authUser').username }), 201);
});
transportesRoutes.get('/propuestas', async (c) => c.json(await listPropuestasParadero()));
transportesRoutes.get('/reportes/resumen', async (c) => c.json(await getReportesResumen()));
transportesRoutes.get('/centro-control/feed', async (c) => c.json(await getCentroControlFeed()));

// Gestión de usuarios y permisos Transportes (`core.role_grant`)
transportesRoutes.get('/usuarios', requireTransportesAdmin, async (c) => c.json(await listTransportesUsuarios()));
transportesRoutes.post('/usuarios', requireTransportesAdmin, async (c) => {
  const parsed = z
    .object({
      username: z.string().trim().min(3).max(40),
      nombre: z.string().trim().min(2).max(80),
      apellido: z.string().trim().min(2).max(80),
      roleCode: z.enum(['ADMIN_TRANSPORTES', 'OPERADOR_TRANSPORTES', 'CONDUCTOR']).default('OPERADOR_TRANSPORTES'),
      password: z.string().optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  return c.json(await createTransportesUsuario(parsed.data), 201);
});
transportesRoutes.put('/usuarios/:username/permiso', requireTransportesAdmin, async (c) => {
  const parsed = z
    .object({
      roleCode: z.enum(['ADMIN_TRANSPORTES', 'OPERADOR_TRANSPORTES', 'CONDUCTOR']).nullable().optional(),
      active: z.boolean(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Datos de permiso inválidos.');
  return c.json(
    await updateTransportesPermiso(c.req.param('username'), {
      roleCode: parsed.data.roleCode ?? null,
      active: parsed.data.active,
    }),
  );
});
