import { Hono } from 'hono';
import { z } from 'zod';
import { BadRequestError } from '../../db/errors.js';
import { toLimaParts } from '../../lib/time.js';
import { requireStudentAuth } from '../../middleware/studentAuth.js';
import {
  createAvisoParadero,
  createPropuestaParadero,
  getLivePosicion,
  getRutasCatalogo,
  getStudentTransportProfile,
  getStudentViajes,
  issueBurraQrToken,
  listAvisos,
  listTraslados,
  markAvisoLeido,
  saveStudentPreferencias,
} from './transportes.service.js';

export const mobileTransportesRoutes = new Hono();
mobileTransportesRoutes.use('*', requireStudentAuth);

mobileTransportesRoutes.get('/me', async (c) => {
  const student = c.get('studentAuth');
  return c.json(await getStudentTransportProfile(student.codAlumno));
});

mobileTransportesRoutes.put('/me/preferencias', async (c) => {
  const student = c.get('studentAuth');
  const parsed = z.object({
    rutaId: z.coerce.number().int().positive().nullable().optional(),
    paraderoId: z.coerce.number().int().positive().nullable().optional(),
  }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError('Preferencias inválidas.');
  return c.json(await saveStudentPreferencias(student.id, parsed.data.rutaId ?? null, parsed.data.paraderoId ?? null));
});

mobileTransportesRoutes.get('/rutas', async (c) => {
  const data = await getRutasCatalogo(false);
  const etag = `"${data.versionTag}"`;
  if (c.req.header('If-None-Match') === etag) {
    return c.body(null, 304);
  }
  c.header('ETag', etag);
  c.header('Cache-Control', 'private, max-age=30');
  return c.json({ serverNow: toLimaParts().isoLocal, ...data });
});

mobileTransportesRoutes.get('/traslados', async (c) => {
  const fecha = c.req.query('fecha');
  return c.json({ serverNow: toLimaParts().isoLocal, traslados: await listTraslados(fecha) });
});

mobileTransportesRoutes.get('/traslados/:id/posicion', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new BadRequestError('Traslado inválido.');
  return c.json({ serverNow: toLimaParts().isoLocal, posicion: await getLivePosicion(id) });
});

mobileTransportesRoutes.post('/traslados/:id/aviso-paradero', async (c) => {
  const student = c.get('studentAuth');
  const id = Number(c.req.param('id'));
  const parsed = z.object({
    paraderoId: z.coerce.number().int().positive(),
    tipo: z.enum(['EN_PARADERO', 'POR_LLEGAR']).default('EN_PARADERO'),
  }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success || !Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Datos inválidos para avisar al conductor.');
  }
  return c.json(await createAvisoParadero(id, student.id, parsed.data.paraderoId, parsed.data.tipo));
});

mobileTransportesRoutes.get('/mi-codigo', async (c) => {
  const student = c.get('studentAuth');
  const tokenInfo = issueBurraQrToken(student.id, 120);
  return c.json({ serverNow: toLimaParts().isoLocal, ...tokenInfo });
});

mobileTransportesRoutes.get('/viajes', async (c) => {
  const student = c.get('studentAuth');
  return c.json({ serverNow: toLimaParts().isoLocal, viajes: await getStudentViajes(student.id) });
});

mobileTransportesRoutes.get('/avisos', async (c) => {
  const student = c.get('studentAuth');
  const rutaId = c.req.query('rutaId') ? Number(c.req.query('rutaId')) : null;
  return c.json({ serverNow: toLimaParts().isoLocal, avisos: await listAvisos(rutaId, student.id) });
});

mobileTransportesRoutes.post('/avisos/:id/leido', async (c) => {
  const student = c.get('studentAuth');
  return c.json(await markAvisoLeido(Number(c.req.param('id')), student.id));
});

mobileTransportesRoutes.post('/propuestas-paradero', async (c) => {
  const student = c.get('studentAuth');
  const parsed = z.object({
    rutaId: z.coerce.number().int().positive().nullable().optional(),
    nombre: z.string().min(2).max(120),
    referencia: z.string().max(240).nullable().optional(),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Propuesta inválida.');
  return c.json(await createPropuestaParadero(student.id, parsed.data), 201);
});
