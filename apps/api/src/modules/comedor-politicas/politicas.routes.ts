import { Hono } from 'hono';
import { z } from 'zod';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, NotFoundError } from '../../db/errors.js';
import { normalizeTimeString, timeToSeconds, todayLima } from '../../lib/time.js';
import { publishPoliticaUpdated } from '../../lib/realtime.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import {
  getAllServicePolicies,
  invalidateComedorCache,
  validarEscaneoPuerta,
} from '../mobile/mobile-comedor.service.js';

const policySchema = z.object({
  requiereReserva: z.boolean(),
  minutosAperturaSala: z.coerce.number().int().min(0).max(120),
  maxActivosSala: z.coerce.number().int().min(1).max(500),
  ttlSeleccionSeg: z.coerce.number().int().min(30).max(600),
  horaInicioReserva: z.string().min(4),
  horaFinReserva: z.string().min(4),
  horaInicioServicio: z.string().min(4),
  horaFinServicio: z.string().min(4),
  horaInicioCambio: z.string().min(4),
  horaFinCambio: z.string().min(4),
  horaInicioCancelacion: z.string().min(4),
  horaFinCancelacion: z.string().min(4),
  maxCambiosTurno: z.coerce.number().int().min(0).max(5),
  horaInicioTurnoLibre: z.string().nullable().optional(),
  habilitarSanciones: z.boolean().default(false),
});

const turnoLibreSchema = z.object({
  activo: z.boolean(),
});

const dayStatusSchema = z.object({
  estado: z.enum(['NORMAL', 'FERIADO', 'SIN_SERVICIO']),
  nota: z.string().max(300).nullable().optional(),
});

const menuItemSchema = z.object({
  tipo: z.string().min(1).max(32),
  nombre: z.string().min(1).max(180),
  porcion: z.string().max(80).default(''),
  kcal: z.coerce.number().int().min(0).default(0),
  alergenos: z.string().max(180).default(''),
});

const scanSchema = z.object({
  codigoEscaneado: z.string().trim().min(1),
  idProgramacion: z.coerce.number().int().positive(),
  idArea: z.coerce.number().int().positive(),
  turnoActualNumero: z.coerce.number().int().positive().nullable().optional(),
});

export const comedorPoliticasRoutes = new Hono();
comedorPoliticasRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

comedorPoliticasRoutes.get('/politicas', async (c) => {
  return c.json(await getAllServicePolicies());
});

comedorPoliticasRoutes.put('/politicas/:idTipoServicio', requireRoles('ADMINISTRADOR'), async (c) => {
  const idTipoServicio = Number(c.req.param('idTipoServicio'));
  const parsed = policySchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success || !Number.isInteger(idTipoServicio) || idTipoServicio <= 0) {
    throw new BadRequestError(parsed.success ? 'Servicio inválido.' : parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }
  const p = parsed.data;
  const iniRes = timeToSeconds(normalizeTimeString(p.horaInicioReserva));
  const finRes = timeToSeconds(normalizeTimeString(p.horaFinReserva));
  const iniSvc = timeToSeconds(normalizeTimeString(p.horaInicioServicio));
  const finSvc = timeToSeconds(normalizeTimeString(p.horaFinServicio));
  const iniCam = timeToSeconds(normalizeTimeString(p.horaInicioCambio));
  const finCam = timeToSeconds(normalizeTimeString(p.horaFinCambio));
  const iniCan = timeToSeconds(normalizeTimeString(p.horaInicioCancelacion));
  const finCan = timeToSeconds(normalizeTimeString(p.horaFinCancelacion));

  if (iniRes >= finRes) {
    throw new BadRequestError('La hora de inicio de reserva debe ser menor a la hora de fin.');
  }
  if (iniSvc >= finSvc) {
    throw new BadRequestError('La hora de inicio de servicio debe ser menor a la hora de fin.');
  }
  if (p.requiereReserva && finRes > iniSvc) {
    throw new BadRequestError('El cierre de reserva no puede ser posterior al inicio del servicio.');
  }
  if (iniCam > finCam) {
    throw new BadRequestError('La hora de inicio de cambio no puede ser mayor a la hora de fin.');
  }
  if (iniCan > finCan) {
    throw new BadRequestError('La hora de inicio de cancelación no puede ser mayor a la hora de fin.');
  }
  if (p.horaInicioTurnoLibre) {
    const tl = timeToSeconds(normalizeTimeString(p.horaInicioTurnoLibre));
    if (tl < iniSvc || tl > finSvc) {
      throw new BadRequestError('El inicio de Turno Libre debe estar dentro del horario del servicio.');
    }
  }

  const sql = getSql();
  const [updated] = await sql`
    UPDATE comedor.service_policy
    SET requiere_reserva = ${p.requiereReserva},
        minutos_apertura_sala = ${p.minutosAperturaSala},
        max_activos_sala = ${p.maxActivosSala},
        ttl_seleccion_seg = ${p.ttlSeleccionSeg},
        hora_inicio_reserva = ${normalizeTimeString(p.horaInicioReserva)}::time,
        hora_fin_reserva = ${normalizeTimeString(p.horaFinReserva)}::time,
        hora_inicio_servicio = ${normalizeTimeString(p.horaInicioServicio)}::time,
        hora_fin_servicio = ${normalizeTimeString(p.horaFinServicio)}::time,
        hora_inicio_cambio = ${normalizeTimeString(p.horaInicioCambio)}::time,
        hora_fin_cambio = ${normalizeTimeString(p.horaFinCambio)}::time,
        hora_inicio_cancelacion = ${normalizeTimeString(p.horaInicioCancelacion)}::time,
        hora_fin_cancelacion = ${normalizeTimeString(p.horaFinCancelacion)}::time,
        max_cambios_turno = ${p.maxCambiosTurno},
        hora_inicio_turno_libre = ${p.horaInicioTurnoLibre ? normalizeTimeString(p.horaInicioTurnoLibre) : null}::time,
        habilitar_sanciones = ${p.habilitarSanciones},
        updated_at = NOW()
    WHERE id_tipo_servicio = ${idTipoServicio}
    RETURNING id_tipo_servicio
  `;
  if (!updated) throw new NotFoundError('Política de servicio no encontrada.');
  invalidateComedorCache();
  const all = await getAllServicePolicies(sql);
  const policyOut = all.find((x) => x.idTipoServicio === idTipoServicio);
  await publishPoliticaUpdated(policyOut).catch(() => {});
  return c.json(policyOut);
});

/**
 * Evenly aligns existing `public.turno` templates and today's `public.turno_programado`
 * rows inside the policy's `[horaInicioServicio, horaFinServicio]` window, preserving IDs.
 */
comedorPoliticasRoutes.post('/politicas/:idTipoServicio/sincronizar-turnos', requireRoles('ADMINISTRADOR'), async (c) => {
  const idTipoServicio = Number(c.req.param('idTipoServicio'));
  if (!Number.isInteger(idTipoServicio) || idTipoServicio <= 0) {
    throw new BadRequestError('Servicio inválido.');
  }
  const sql = getSql();
  const all = await getAllServicePolicies(sql);
  const policy = all.find((x) => x.idTipoServicio === idTipoServicio);
  if (!policy) throw new NotFoundError('Política de servicio no encontrada.');

  const startSec = timeToSeconds(normalizeTimeString(policy.horaInicioServicio));
  const endSec = timeToSeconds(normalizeTimeString(policy.horaFinServicio));
  if (endSec <= startSec) {
    throw new BadRequestError('Horario de servicio inválido en la política.');
  }

  const fmtTime = (sec: number) => {
    const s = Math.round(sec);
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  };

  const hoy = todayLima();
  let updatedTemplates = 0;
  let updatedProgramados = 0;

  await sql.begin(async (tx) => {
    const tRows = await tx`
      SELECT id, numero FROM public.turno
      WHERE id_tipo_servicio = ${idTipoServicio}
      ORDER BY numero ASC, id ASC
    `;
    if (tRows.length > 0) {
      const span = endSec - startSec;
      for (let i = 0; i < tRows.length; i++) {
        const s = startSec + Math.floor((span * i) / tRows.length);
        const e = startSec + Math.floor((span * (i + 1)) / tRows.length);
        await tx`
          UPDATE public.turno
          SET hora_inicio = ${fmtTime(s)}::time, hora_fin = ${fmtTime(e)}::time
          WHERE id = ${toNum(tRows[i].id)}
        `;
      }
      updatedTemplates = tRows.length;
    }

    const progs = await tx`
      SELECT id FROM public.programacion_servicio
      WHERE id_tipo_servicio = ${idTipoServicio}
        AND fecha_programacion = ${hoy}::date
    `;
    for (const pr of progs) {
      const tpRows = await tx`
        SELECT id, numero FROM public.turno_programado
        WHERE id_programacion = ${toNum(pr.id)}
        ORDER BY numero ASC, id ASC
      `;
      if (tpRows.length > 0) {
        const span = endSec - startSec;
        for (let i = 0; i < tpRows.length; i++) {
          const s = startSec + Math.floor((span * i) / tpRows.length);
          const e = startSec + Math.floor((span * (i + 1)) / tpRows.length);
          await tx`
            UPDATE public.turno_programado
            SET hora_inicio = ${fmtTime(s)}::time, hora_fin = ${fmtTime(e)}::time
            WHERE id = ${toNum(tpRows[i].id)}
          `;
        }
        updatedProgramados += tpRows.length;
      }
    }
  });

  invalidateComedorCache();
  await publishPoliticaUpdated({ idTipoServicio, syncedTurnosHoy: true }).catch(() => {});
  return c.json({
    ok: true,
    fecha: hoy,
    rangoServicio: `${policy.horaInicioServicio} – ${policy.horaFinServicio}`,
    updatedTemplates,
    updatedProgramados,
  });
});

comedorPoliticasRoutes.get('/periodos', async (c) => {
  const rows = await getSql()`
    SELECT id, code, starts_on::text AS "startsOn", ends_on::text AS "endsOn", active
    FROM core.academic_period
    ORDER BY starts_on DESC
  `;
  return c.json(
    rows.map((r) => ({
      id: toNum(r.id),
      code: String(r.code),
      startsOn: String(r.startsOn),
      endsOn: String(r.endsOn),
      active: Boolean(r.active),
    })),
  );
});

comedorPoliticasRoutes.post('/periodos/:code/activar', requireRoles('ADMINISTRADOR'), async (c) => {
  const code = c.req.param('code').trim().toUpperCase();
  await getSql().begin(async (tx) => {
    const [target] = await tx`SELECT id FROM core.academic_period WHERE UPPER(code) = ${code} LIMIT 1`;
    if (!target) throw new NotFoundError('Periodo académico no encontrado.');
    await tx`UPDATE core.academic_period SET active = FALSE`;
    await tx`UPDATE core.academic_period SET active = TRUE WHERE id = ${toNum(target.id)}`;
  });
  invalidateComedorCache();
  return c.json({ ok: true, activePeriod: code });
});

comedorPoliticasRoutes.post('/programacion/:id/turno-libre', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = turnoLibreSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success || !Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Parámetros inválidos.');
  }
  const [updated] = await getSql()`
    UPDATE public.programacion_servicio
    SET turno_libre_activo = ${parsed.data.activo},
        turno_libre_activado_at = CASE WHEN ${parsed.data.activo} THEN NOW() ELSE turno_libre_activado_at END
    WHERE id = ${id}
    RETURNING id, turno_libre_activo AS "turnoLibreActivo", raciones_turno_libre AS "racionesTurnoLibre"
  `;
  if (!updated) throw new NotFoundError('Programación no encontrada.');
  invalidateComedorCache();
  return c.json({
    id: toNum(updated.id),
    turnoLibreActivo: Boolean(updated.turnoLibreActivo),
    racionesTurnoLibre: toNum(updated.racionesTurnoLibre, 0),
  });
});

comedorPoliticasRoutes.get('/dias', async (c) => {
  const inicio = c.req.query('inicio') ?? '';
  const fin = c.req.query('fin') ?? '';
  const rows = await getSql()`
    SELECT fecha::text AS fecha, estado, nota
    FROM comedor.service_day_status
    WHERE fecha BETWEEN ${inicio}::date AND ${fin}::date
    ORDER BY fecha ASC
  `;
  return c.json(rows);
});

comedorPoliticasRoutes.put('/dias/:fecha', requireRoles('ADMINISTRADOR'), async (c) => {
  const fecha = c.req.param('fecha');
  const parsed = dayStatusSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new BadRequestError('Fecha o estado inválidos.');
  }
  const sql = getSql();
  const [period] = await sql`SELECT id FROM core.academic_period WHERE active = TRUE LIMIT 1`;
  await sql`
    INSERT INTO comedor.service_day_status (fecha, period_id, estado, nota, updated_at)
    VALUES (${fecha}::date, ${period ? toNum(period.id) : null}, ${parsed.data.estado}, ${parsed.data.nota ?? null}, NOW())
    ON CONFLICT (fecha) DO UPDATE SET
      estado = EXCLUDED.estado,
      nota = EXCLUDED.nota,
      updated_at = NOW()
  `;
  invalidateComedorCache();
  return c.json({ fecha, estado: parsed.data.estado, nota: parsed.data.nota ?? null });
});

comedorPoliticasRoutes.get('/menu/:idMenu/items', async (c) => {
  const idMenu = Number(c.req.param('idMenu'));
  const rows = await getSql()`
    SELECT id, tipo, nombre, porcion, kcal, alergenos, orden
    FROM comedor.menu_item
    WHERE id_menu = ${idMenu}
    ORDER BY orden ASC, id ASC
  `;
  return c.json(rows);
});

comedorPoliticasRoutes.put('/menu/:idMenu/items', requireRoles('ADMINISTRADOR'), async (c) => {
  const idMenu = Number(c.req.param('idMenu'));
  const body = z.object({ items: z.array(menuItemSchema) }).safeParse(await c.req.json().catch(() => ({})));
  if (!body.success || !Number.isInteger(idMenu) || idMenu <= 0) {
    throw new BadRequestError('Ítems de menú inválidos.');
  }
  await getSql().begin(async (tx) => {
    await tx`DELETE FROM comedor.menu_item WHERE id_menu = ${idMenu}`;
    for (let i = 0; i < body.data.items.length; i++) {
      const it = body.data.items[i];
      await tx`
        INSERT INTO comedor.menu_item (id_menu, tipo, nombre, porcion, kcal, alergenos, orden)
        VALUES (${idMenu}, ${it.tipo}, ${it.nombre}, ${it.porcion}, ${it.kcal}, ${it.alergenos}, ${i + 1})
      `;
    }
    const totalKcal = body.data.items.reduce((acc, it) => acc + it.kcal, 0);
    const nombreResumen = body.data.items.map((it) => it.nombre).join(', ').slice(0, 200);
    await tx`
      UPDATE public.menu_diario
      SET energia = ${totalKcal}, nombre_plato = ${nombreResumen || 'Menú del día'}
      WHERE id = ${idMenu}
    `;
  });
  invalidateComedorCache();
  return c.json({ ok: true, idMenu });
});

comedorPoliticasRoutes.post('/escaner/validar', async (c) => {
  const parsed = scanSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new BadRequestError('Datos de escaneo inválidos.');
  }
  return c.json(await validarEscaneoPuerta(parsed.data));
});
