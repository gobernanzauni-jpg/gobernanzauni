import { Hono } from 'hono';
import { z } from 'zod';
import { BadRequestError } from '../../db/errors.js';
import { requireStudentAuth } from '../../middleware/studentAuth.js';
import {
  cancelMobileTicket,
  changeMobileTicketSlot,
  enterWaitingRoom,
  getAvisosComedor,
  getComedorHoy,
  getDisponibilidadProgramacion,
  getMenuSemana,
  getMiAsistencia,
  getWaitingRoomStatus,
  leaveWaitingRoom,
  reserveMobileTicket,
} from './mobile-comedor.service.js';

const reserveSchema = z.object({
  idProgramacion: z.coerce.number().int().positive(),
  idArea: z.coerce.number().int().positive(),
  idTurnoProgramado: z.coerce.number().int().positive(),
  leaseToken: z.string().min(1, 'Debes contar con un turno activo en la sala de espera.'),
});

const changeSlotSchema = z.object({
  newAreaId: z.coerce.number().int().positive(),
  newTurnoProgramadoId: z.coerce.number().int().positive(),
});

export const mobileComedorRoutes = new Hono();
mobileComedorRoutes.use('*', requireStudentAuth);

mobileComedorRoutes.get('/hoy', async (c) => {
  const student = c.get('studentAuth');
  const period = c.req.query('period');
  const fecha = c.req.query('fecha');
  return c.json(await getComedorHoy(student.codAlumno, period, fecha, student.id));
});

mobileComedorRoutes.get('/menu/semana', async (c) => {
  const inicio = c.req.query('inicio');
  return c.json(await getMenuSemana(inicio));
});

mobileComedorRoutes.post('/sala/:idProgramacion/entrar', async (c) => {
  const student = c.get('studentAuth');
  const idProgramacion = Number(c.req.param('idProgramacion'));
  if (!Number.isInteger(idProgramacion) || idProgramacion <= 0) {
    throw new BadRequestError('Programación inválida.');
  }
  return c.json(await enterWaitingRoom(student.codAlumno, idProgramacion));
});

mobileComedorRoutes.get('/sala/:idProgramacion/estado', async (c) => {
  const student = c.get('studentAuth');
  const idProgramacion = Number(c.req.param('idProgramacion'));
  if (!Number.isInteger(idProgramacion) || idProgramacion <= 0) {
    throw new BadRequestError('Programación inválida.');
  }
  return c.json(await getWaitingRoomStatus(student.id, idProgramacion));
});

mobileComedorRoutes.post('/sala/:idProgramacion/salir', async (c) => {
  const student = c.get('studentAuth');
  const idProgramacion = Number(c.req.param('idProgramacion'));
  if (!Number.isInteger(idProgramacion) || idProgramacion <= 0) {
    throw new BadRequestError('Programación inválida.');
  }
  return c.json(await leaveWaitingRoom(student.id, idProgramacion));
});

mobileComedorRoutes.get('/disponibilidad/:idProgramacion', async (c) => {
  const idProgramacion = Number(c.req.param('idProgramacion'));
  if (!Number.isInteger(idProgramacion) || idProgramacion <= 0) {
    throw new BadRequestError('Programación inválida.');
  }
  return c.json(await getDisponibilidadProgramacion(idProgramacion));
});

mobileComedorRoutes.post('/reservar', async (c) => {
  const student = c.get('studentAuth');
  const parsed = reserveSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos de reserva inválidos.');
  }
  const idempotencyKey = c.req.header('Idempotency-Key') ?? null;
  const ticket = await reserveMobileTicket(student.codAlumno, {
    ...parsed.data,
    idempotencyKey,
  });
  return c.json(ticket, 201);
});

mobileComedorRoutes.put('/ticket/:id/cambiar-turno', async (c) => {
  const student = c.get('studentAuth');
  const ticketId = Number(c.req.param('id'));
  const parsed = changeSlotSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success || !Number.isInteger(ticketId) || ticketId <= 0) {
    throw new BadRequestError('Datos inválidos para cambiar de turno.');
  }
  return c.json(await changeMobileTicketSlot(student.id, ticketId, parsed.data));
});

mobileComedorRoutes.post('/ticket/:id/cancelar', async (c) => {
  const student = c.get('studentAuth');
  const ticketId = Number(c.req.param('id'));
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    throw new BadRequestError('Ticket inválido.');
  }
  return c.json(await cancelMobileTicket(student.id, ticketId));
});

mobileComedorRoutes.get('/mi-asistencia', async (c) => {
  const student = c.get('studentAuth');
  const period = c.req.query('period');
  return c.json(await getMiAsistencia(student.codAlumno, period));
});

mobileComedorRoutes.get('/avisos', async (c) => {
  const student = c.get('studentAuth');
  return c.json(await getAvisosComedor(student.codAlumno));
});
