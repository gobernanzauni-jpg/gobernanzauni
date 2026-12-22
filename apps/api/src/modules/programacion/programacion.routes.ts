import { Hono } from 'hono';
import { getSql, toNum } from '../../db/client.js';
import { ConflictError, NotFoundError } from '../../db/errors.js';
import { publishProgramacionEvent } from '../../lib/realtime.js';
import { normalizeTimeString, timeToSeconds, toLimaParts } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import { actualizarTotalesWS } from '../raciones/raciones.service.js';
import { primerMensaje } from '../tickets/tickets.service.js';
import {
  ajustarCapacidadYDistribucionRespetandoTickets,
  calcularCabeceraNormales,
  calcularTotalFisico,
  contarConDerechoPorAreas,
  contarPasesLibresConDerechoProgramacion,
  contarPasesLibresPorAreaOnDate,
  editarRaciones,
  insertMatrixRaciones,
  normalizarNuevoPL,
  obtenerAreasProgramadasNormales,
  RacionesConflictError,
  reemplazarTurnosYDistribuirRaciones,
  sincronizarPasesLibresPorArea,
  validarReduccionRaciones,
  type EditarTurnoInput,
  type SqlLike,
} from './pl-redistribucion.js';

export const programacionRoutes = new Hono();
programacionRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

function formatJavaLocalTime(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (/^\d{2}:\d{2}:00$/.test(s)) return s.slice(0, 5);
  return s;
}

async function fetchTurnosActuales(
  idProgramacion: number,
  sqlClient: SqlLike = getSql(),
): Promise<EditarTurnoInput[]> {
  const rows = await sqlClient`
    SELECT numero, hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
    FROM public.turno_programado
    WHERE id_programacion = ${idProgramacion}
    ORDER BY numero ASC, id ASC
  `;
  return rows.map((r) => ({
    numero: toNum(r.numero),
    horaInicio: String(r.horaInicio),
    horaFin: String(r.horaFin),
  }));
}

async function tieneConsumoReal(idProgramacion: number): Promise<boolean> {
  const sql = getSql();
  const [ticketCons] = await sql`
    SELECT 1 FROM public.ticket_alumno
    WHERE id_programacion = ${idProgramacion} AND id_estado IN (2, 3, 4, 5, 6, 7)
    LIMIT 1
  `;
  if (ticketCons) return true;

  const [histCons] = await sql`
    SELECT 1
    FROM public.historial_ticket ht
    JOIN public.ticket_alumno ta ON ta.id = ht.id_ticket
    WHERE ta.id_programacion = ${idProgramacion} AND ht.id_estado IN (2, 3, 4, 5, 6, 7)
    LIMIT 1
  `;
  if (histCons) return true;

  const [recRow] = await sql`
    SELECT 1 FROM public.racion WHERE id_programacion = ${idProgramacion} AND cant_recepcion > 0 LIMIT 1
  `;
  if (recRow) return true;

  const [plRow] = await sql`
    SELECT raciones_prog_libre, raciones_dispon_libre
    FROM public.programacion_servicio
    WHERE id = ${idProgramacion}
    LIMIT 1
  `;
  if (!plRow) return false;
  return toNum(plRow.raciones_dispon_libre) < toNum(plRow.raciones_prog_libre);
}

programacionRoutes.get('/obtenerTodos', async (c) => {
  const rows = await getSql()`
    SELECT * FROM public.programacion_servicio ORDER BY fecha_programacion DESC, id DESC
  `;
  return c.json(rows);
});

programacionRoutes.get('/obtenerPorID/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const [row] = await getSql()`SELECT * FROM public.programacion_servicio WHERE id = ${id} LIMIT 1`;
  if (!row) return c.body(null, 404);
  return c.json(row);
});

programacionRoutes.post('/crear', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const nowLima = toLimaParts().pgTimestamp;
  const [row] = await getSql()`
    INSERT INTO public.programacion_servicio (
      fecha_programacion, fecha_creacion, id_tipo_servicio, id_menu,
      raciones_presencial, raciones_virtual, raciones_prog_libre, raciones_dispon_libre
    ) VALUES (
      ${String(body.fechaProgramacion ?? body.fecha_programacion)}::date,
      ${String(body.fechaCreacion ?? nowLima)}::timestamp,
      ${Number(body.idTipoServicio ?? body.id_tipo_servicio)},
      ${body.idMenu !== undefined ? Number(body.idMenu) : null},
      ${Number(body.racionesPresencial ?? body.raciones_presencial ?? 0)},
      ${Number(body.racionesVirtual ?? body.raciones_virtual ?? 0)},
      ${Number(body.racionesProgLibre ?? body.raciones_pase_libre ?? 0)},
      ${Number(body.racionesDisponLibre ?? body.raciones_pase_libre ?? 0)}
    )
    RETURNING *
  `;
  return c.json(row);
});

programacionRoutes.put('/actualizar/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json<Record<string, unknown>>();
  const [row] = await getSql()`
    UPDATE public.programacion_servicio
    SET
      fecha_programacion = COALESCE(${body.fechaProgramacion ? String(body.fechaProgramacion) : null}::date, fecha_programacion),
      raciones_presencial = COALESCE(${body.racionesPresencial !== undefined ? Number(body.racionesPresencial) : null}, raciones_presencial),
      raciones_virtual = COALESCE(${body.racionesVirtual !== undefined ? Number(body.racionesVirtual) : null}, raciones_virtual),
      raciones_prog_libre = COALESCE(${body.racionesProgLibre !== undefined ? Number(body.racionesProgLibre) : null}, raciones_prog_libre),
      raciones_dispon_libre = COALESCE(${body.racionesDisponLibre !== undefined ? Number(body.racionesDisponLibre) : null}, raciones_dispon_libre)
    WHERE id = ${id}
    RETURNING *
  `;
  if (!row) return c.body(null, 404);
  return c.json(row);
});

programacionRoutes.delete('/eliminar/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const sql = getSql();
  const [exists] = await sql`SELECT id FROM public.programacion_servicio WHERE id = ${id} LIMIT 1`;
  if (!exists) return c.body(null, 404);

  if (await tieneConsumoReal(id)) {
    return c.json(
      { error: 'No se puede eliminar la programación porque ya registra consumo o movimientos históricos.' },
      409,
    );
  }

  await sql.begin(async (tx) => {
    await tx`
      DELETE FROM public.historial_ticket
      WHERE id_ticket IN (SELECT id FROM public.ticket_alumno WHERE id_programacion = ${id})
    `;
    await tx`DELETE FROM public.ticket_alumno WHERE id_programacion = ${id}`;
    await tx`DELETE FROM public.racion WHERE id_programacion = ${id}`;
    await tx`DELETE FROM public.turno_programado WHERE id_programacion = ${id}`;
    await tx`DELETE FROM public.programacion_area WHERE id_programacion = ${id}`;
    await tx`DELETE FROM public.programacion_servicio WHERE id = ${id}`;
  });

  return c.body(null, 204);
});

programacionRoutes.post('/programar', requireRoles('ADMINISTRADOR'), async (c) => {
  const req = await c.req.json<{
    fecha_programacion: string;
    id_tipo_servicio: number;
    raciones_presencial: number;
    raciones_pase_libre: number;
    nombre_plato: string;
    raciones_virtual: number;
    cant_recepcion?: number;
    areas_ids?: number[] | null;
    energia: number;
    proteinas: number;
    lipidos: number;
    carbohidratos: number;
  }>();

  const resultMsg = await getSql().begin(async (tx) => {
    const [dup] = await tx`
      SELECT id FROM public.programacion_servicio
      WHERE fecha_programacion = ${req.fecha_programacion}::date
        AND id_tipo_servicio = ${req.id_tipo_servicio}
      LIMIT 1
    `;
    if (dup) {
      return 'Ya tienes una programación registrada para esa fecha y tipo de servicio.';
    }

    const [menu] = await tx`
      INSERT INTO public.menu_diario (nombre_plato, energia, proteinas, lipidos, carbohidratos)
      VALUES (${req.nombre_plato}, ${req.energia}, ${req.proteinas}, ${req.lipidos}, ${req.carbohidratos})
      RETURNING id
    `;

    const [ts] = await tx`
      SELECT id FROM public.tipo_servicio WHERE id = ${req.id_tipo_servicio} LIMIT 1
    `;
    if (!ts) {
      throw new NotFoundError('Tipo de servicio no encontrado');
    }

    let areasSelectedIds: number[];
    if (req.areas_ids && req.areas_ids.length > 0) {
      areasSelectedIds = req.areas_ids.map(Number);
    } else {
      const activos = await tx`
        SELECT id FROM public.area_recepcion WHERE activo = true AND LOWER(area) <> 'libre' ORDER BY id ASC
      `;
      areasSelectedIds = activos.map((a) => toNum(a.id));
    }

    const plTotal =
      req.raciones_pase_libre > 0
        ? await contarConDerechoPorAreas(req.id_tipo_servicio, areasSelectedIds, req.fecha_programacion, tx)
        : 0;

    const nowLima = toLimaParts().pgTimestamp;
    const pBruto = Math.round(Number(req.raciones_presencial));
    const vTotal = Math.round(Number(req.raciones_virtual));

    const [prog] = await tx`
      INSERT INTO public.programacion_servicio (
        fecha_programacion, fecha_creacion, raciones_presencial, raciones_virtual,
        raciones_prog_libre, raciones_dispon_libre, id_tipo_servicio, id_menu
      ) VALUES (
        ${req.fecha_programacion}::date,
        ${nowLima}::timestamp,
        ${pBruto - plTotal},
        ${vTotal},
        ${plTotal},
        ${plTotal},
        ${req.id_tipo_servicio},
        ${toNum(menu.id)}
      )
      RETURNING id
    `;
    const idProg = toNum(prog.id);

    const turnosBase = await tx`
      SELECT numero, hora_inicio, hora_fin
      FROM public.turno
      WHERE id_tipo_servicio = ${req.id_tipo_servicio}
      ORDER BY numero ASC, id ASC
    `;
    if (turnosBase.length === 0) {
      throw new NotFoundError('No hay turnos base para este servicio');
    }

    const turnosProg: Array<{ id: number; numero: number }> = [];
    for (const tb of turnosBase) {
      const [tp] = await tx`
        INSERT INTO public.turno_programado (numero, hora_inicio, hora_fin, id_programacion)
        VALUES (${toNum(tb.numero)}, ${String(tb.hora_inicio)}, ${String(tb.hora_fin)}, ${idProg})
        RETURNING id, numero
      `;
      turnosProg.push({ id: toNum(tp.id), numero: toNum(tp.numero) });
    }

    const plPorAreaId = new Map<number, number>();
    if (plTotal > 0) {
      for (const areaId of areasSelectedIds) {
        const count = await contarPasesLibresPorAreaOnDate(
          req.id_tipo_servicio,
          areaId,
          req.fecha_programacion,
          tx,
        );
        if (count > 0) plPorAreaId.set(areaId, count);
      }
    }

    const rawAreas =
      areasSelectedIds.length > 0
        ? await tx.unsafe<{ id: number; area: string; capacidad: number | null; activo: boolean | null }[]>(
            `SELECT id, area, capacidad, activo FROM public.area_recepcion
             WHERE id = ANY($1::int[]) AND LOWER(area) <> 'libre' ORDER BY id ASC`,
            [areasSelectedIds],
          )
        : await tx`
            SELECT id, area, capacidad, activo FROM public.area_recepcion
            WHERE activo = true AND LOWER(area) <> 'libre' ORDER BY id ASC
          `;

    const areaRows = rawAreas.map((a) => ({
      id: toNum(a.id),
      area: String(a.area),
      capacidad: a.capacidad === null || a.capacidad === undefined ? null : toNum(a.capacidad),
      activo: a.activo === null || a.activo === undefined ? null : Boolean(a.activo),
    }));

    if (areaRows.length === 0) {
      return 'Programación realizada, no hay áreas normales para distribuir raciones.';
    }

    await insertMatrixRaciones(idProg, pBruto, vTotal, areaRows, turnosProg, plPorAreaId, tx);

    for (const area of areaRows) {
      await tx`
        INSERT INTO public.programacion_area (id_programacion, id_area)
        VALUES (${idProg}, ${toNum(area.id)})
      `;
    }

    return 'Programación realizada con éxito';
  });

  const status = resultMsg.includes('Ya tienes') ? 409 : 200;
  return c.json({ mensaje: resultMsg }, status);
});

programacionRoutes.get('/obtenerTiposDeServicio', async (c) => {
  const rows = await getSql()`SELECT id, nombre FROM public.tipo_servicio ORDER BY id ASC`;
  return c.json(rows);
});

programacionRoutes.get('/obtenerAreas', async (c) => {
  const rows = await getSql()`SELECT id, area, capacidad, activo FROM public.area_recepcion ORDER BY id ASC`;
  return c.json(rows);
});

programacionRoutes.get('/obtenerHorarios/:idTipoServicio', async (c) => {
  const idTipoServicio = Number(c.req.param('idTipoServicio'));
  const rows = await getSql()`
    SELECT hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
    FROM public.turno
    WHERE id_tipo_servicio = ${idTipoServicio}
    ORDER BY numero ASC, id ASC
  `;
  return c.json(rows.map((r) => `${formatJavaLocalTime(r.horaInicio)} - ${formatJavaLocalTime(r.horaFin)}`));
});

programacionRoutes.post('/buscarProgramacion', async (c) => {
  const req = await c.req.json<{ fecha_programacion: string; tipo_servicio: number; idTurno?: number }>();
  const [row] = await getSql()`
    SELECT id FROM public.programacion_servicio
    WHERE fecha_programacion = ${req.fecha_programacion}::date
      AND id_tipo_servicio = ${req.tipo_servicio}
    LIMIT 1
  `;
  if (!row) throw new NotFoundError('Programación no encontrada');
  return c.json(toNum(row.id));
});

programacionRoutes.get('/servicios-por-fecha', async (c) => {
  const fecha = c.req.query('fecha');
  if (!fecha) return c.json([]);
  const rows = await getSql()`
    SELECT id_tipo_servicio AS "idTipoServicio"
    FROM public.programacion_servicio
    WHERE fecha_programacion = ${fecha}::date
  `;
  return c.json(rows.map((r) => toNum(r.idTipoServicio)));
});

programacionRoutes.get('/listar', async (c) => {
  const sql = getSql();
  const progs = await sql`
    SELECT
      ps.id,
      ps.id_tipo_servicio AS "idTipoServicio",
      ts.nombre AS "tipoServicio",
      m.nombre_plato AS "nombrePlato",
      m.energia AS "energia",
      m.proteinas AS "proteinas",
      m.lipidos AS "lipidos",
      m.carbohidratos AS "carbohidratos",
      ps.raciones_presencial AS "racionesPresencial",
      ps.raciones_virtual AS "racionesVirtual",
      ps.raciones_prog_libre AS "racionesProgLibre",
      ps.raciones_dispon_libre AS "racionesDisponLibre",
      ps.raciones_turno_libre AS "racionesTurnoLibre",
      ps.turno_libre_activo AS "turnoLibreActivo",
      TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
      TO_CHAR(ps.fecha_creacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS "fechaCreacion"
    FROM public.programacion_servicio ps
    JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
    LEFT JOIN public.menu_diario m ON m.id = ps.id_menu
    ORDER BY ps.fecha_programacion DESC, ps.id DESC
  `;

  const allTurnos = await sql`
    SELECT id, numero, hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin", id_programacion AS "idProgramacion"
    FROM public.turno_programado
    ORDER BY numero ASC, id ASC
  `;

  const turnosByProg = new Map<number, Array<Record<string, unknown>>>();
  for (const t of allTurnos) {
    const pid = toNum(t.idProgramacion);
    const list = turnosByProg.get(pid) ?? [];
    list.push({
      id: toNum(t.id),
      numero: toNum(t.numero),
      horaInicio: formatJavaLocalTime(t.horaInicio),
      horaFin: formatJavaLocalTime(t.horaFin),
    });
    turnosByProg.set(pid, list);
  }

  return c.json(
    progs.map((p) => {
      const id = toNum(p.id);
      return {
        id,
        idTipoServicio: toNum(p.idTipoServicio),
        tipoServicio: String(p.tipoServicio),
        nombrePlato: p.nombrePlato ? String(p.nombrePlato) : '',
        energia: toNum(p.energia, 0),
        proteinas: toNum(p.proteinas, 0),
        lipidos: toNum(p.lipidos, 0),
        carbohidratos: toNum(p.carbohidratos, 0),
        racionesPresencial: toNum(p.racionesPresencial),
        racionesVirtual: toNum(p.racionesVirtual),
        racionesProgLibre: toNum(p.racionesProgLibre),
        racionesDisponLibre: toNum(p.racionesDisponLibre),
        racionesTurnoLibre: toNum(p.racionesTurnoLibre, 0),
        turnoLibreActivo: Boolean(p.turnoLibreActivo),
        fechaProgramacion: String(p.fechaProgramacion),
        fechaCreacion: String(p.fechaCreacion ?? ''),
        turnos: turnosByProg.get(id) ?? [],
      };
    }),
  );
});

programacionRoutes.get('/:id/tiene-tickets', async (c) => {
  const id = Number(c.req.param('id'));
  const [exists] = await getSql()`
    SELECT 1 FROM public.ticket_alumno WHERE id_programacion = ${id} LIMIT 1
  `;
  return c.json({ tieneTickets: Boolean(exists) });
});

programacionRoutes.put('/turno-programado/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const req = await c.req.json<{ numero: number; horaInicio: string; horaFin: string }>();

  const horaInicio = normalizeTimeString(req.horaInicio);
  const horaFin = normalizeTimeString(req.horaFin);
  if (!horaInicio || !horaFin) {
    return c.json({ error: 'Formato de hora inválido.' }, 400);
  }

  await getSql().begin(async (tx) => {
    const [turnoRow] = await tx`
      SELECT id, id_programacion AS "idProgramacion" FROM public.turno_programado WHERE id = ${id} LIMIT 1
    `;
    if (!turnoRow) throw new NotFoundError('Turno programado no encontrado');

    await tx`
      UPDATE public.turno_programado
      SET numero = ${Number(req.numero)}, hora_inicio = ${horaInicio}, hora_fin = ${horaFin}
      WHERE id = ${id}
    `;

    const idProg = toNum(turnoRow.idProgramacion);
    const [ps] = await tx`
      SELECT id, raciones_presencial AS "racionesPresencial", raciones_virtual AS "racionesVirtual"
      FROM public.programacion_servicio WHERE id = ${idProg} LIMIT 1
    `;
    if (!ps) throw new NotFoundError('Programación no encontrada');

    const [hasTickets] = await tx`
      SELECT 1 FROM public.ticket_alumno WHERE id_programacion = ${idProg} LIMIT 1
    `;
    if (hasTickets) {
      await ajustarCapacidadYDistribucionRespetandoTickets(
        {
          id: idProg,
          racionesPresencial: toNum(ps.racionesPresencial),
          racionesVirtual: toNum(ps.racionesVirtual),
        },
        tx,
      );
    } else {
      const actuales = await fetchTurnosActuales(idProg, tx);
      await reemplazarTurnosYDistribuirRaciones(idProg, actuales, tx);
    }
  });

  return c.text('Turno actualizado correctamente');
});

programacionRoutes.get('/turnos/:idProgramacion', async (c) => {
  const idProgramacion = Number(c.req.param('idProgramacion'));
  const rows = await getSql()`
    SELECT id, numero, hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
    FROM public.turno_programado
    WHERE id_programacion = ${idProgramacion}
    ORDER BY numero ASC, id ASC
  `;
  return c.json(
    rows.map((r) => ({
      id: toNum(r.id),
      numero: toNum(r.numero),
      horaInicio: formatJavaLocalTime(r.horaInicio),
      horaFin: formatJavaLocalTime(r.horaFin),
    })),
  );
});

programacionRoutes.post('/turno-programado', requireRoles('ADMINISTRADOR'), async (c) => {
  const req = await c.req.json<{ idProgramacion: number; horaInicio: string; horaFin: string }>();
  const horaInicio = normalizeTimeString(req.horaInicio);
  const horaFin = normalizeTimeString(req.horaFin);
  if (!horaInicio || !horaFin) {
    return c.json({ error: 'Formato de hora inválido' }, 400);
  }
  if ((timeToSeconds(horaInicio) ?? 0) >= (timeToSeconds(horaFin) ?? 0)) {
    return c.json({ error: 'La hora de inicio debe ser anterior a la hora fin' }, 400);
  }

  const created = await getSql().begin(async (tx) => {
    const [ps] = await tx`
      SELECT id, raciones_presencial AS "racionesPresencial", raciones_virtual AS "racionesVirtual"
      FROM public.programacion_servicio WHERE id = ${Number(req.idProgramacion)} LIMIT 1
    `;
    if (!ps) throw new NotFoundError('Programación no encontrada');
    const idProg = toNum(ps.id);

    const [maxRow] = await tx`
      SELECT COALESCE(MAX(numero), 0)::int AS "maxNum"
      FROM public.turno_programado WHERE id_programacion = ${idProg}
    `;
    const nuevoNumero = toNum(maxRow?.maxNum, 0) + 1;

    const [nuevo] = await tx`
      INSERT INTO public.turno_programado (numero, hora_inicio, hora_fin, id_programacion)
      VALUES (${nuevoNumero}, ${horaInicio}, ${horaFin}, ${idProg})
      RETURNING id, numero, hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
    `;

    const [hasTickets] = await tx`
      SELECT 1 FROM public.ticket_alumno WHERE id_programacion = ${idProg} LIMIT 1
    `;
    if (hasTickets) {
      const areasNormales = await obtenerAreasProgramadasNormales(idProg, tx);
      for (const area of areasNormales) {
        await tx`
          INSERT INTO public.racion (
            id_programacion, id_area, id_turno_programado,
            cant_registro_presencial, cant_registro_virtual, cant_pase_libre,
            cant_recepcion, cant_programado
          ) VALUES (${idProg}, ${area.id}, ${toNum(nuevo.id)}, 0, 0, 0, 0, 0)
        `;
      }
      await ajustarCapacidadYDistribucionRespetandoTickets(
        {
          id: idProg,
          racionesPresencial: toNum(ps.racionesPresencial),
          racionesVirtual: toNum(ps.racionesVirtual),
        },
        tx,
      );
    }

    return {
      id: toNum(nuevo.id),
      numero: toNum(nuevo.numero),
      horaInicio: formatJavaLocalTime(nuevo.horaInicio),
      horaFin: formatJavaLocalTime(nuevo.horaFin),
    };
  });

  return c.json(created);
});

programacionRoutes.delete('/turno-programado/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const sql = getSql();
  const [turnoRow] = await sql`SELECT id FROM public.turno_programado WHERE id = ${id} LIMIT 1`;
  if (!turnoRow) throw new NotFoundError('Turno no encontrado');

  const [hasTickets] = await sql`
    SELECT 1 FROM public.ticket_alumno WHERE id_turno_programado = ${id} LIMIT 1
  `;
  if (hasTickets) {
    throw new ConflictError('No se puede eliminar el turno porque tiene tickets generados.');
  }

  await sql.begin(async (tx) => {
    await tx`DELETE FROM public.racion WHERE id_turno_programado = ${id}`;
    await tx`DELETE FROM public.turno_programado WHERE id = ${id}`;
  });
  return c.body(null, 204);
});

programacionRoutes.put('/:id/reemplazar-turnos', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const nuevosTurnos = await c.req.json<EditarTurnoInput[]>();

  try {
    const progMeta = await getSql().begin(async (tx) => {
      await reemplazarTurnosYDistribuirRaciones(id, nuevosTurnos, tx);
      const [ps] = await tx`
        SELECT id, id_tipo_servicio AS "idTipoServicio", TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion"
        FROM public.programacion_servicio WHERE id = ${id} LIMIT 1
      `;
      if (!ps) throw new NotFoundError('Programación no encontrada');
      return {
        id: toNum(ps.id),
        idTipoServicio: toNum(ps.idTipoServicio),
        fechaProgramacion: String(ps.fechaProgramacion),
      };
    });

    const [message, totales] = await Promise.all([
      primerMensaje(progMeta.idTipoServicio, progMeta.fechaProgramacion),
      actualizarTotalesWS(id),
    ]);
    await Promise.all([
      publishProgramacionEvent(progMeta, 'updates', 'ACTUALIZACION_CUPOS', message),
      publishProgramacionEvent(progMeta, 'raciones', 'TOTALES', totales),
    ]);

    return c.json({ mensaje: 'Turnos y raciones actualizados correctamente.' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error al reemplazar turnos.';
    return c.json({ error: msg }, 409);
  }
});

programacionRoutes.put('/:id', requireRoles('ADMINISTRADOR'), async (c) => {
  const id = Number(c.req.param('id'));
  const req = await c.req.json<{
    fechaProgramacion?: string | null;
    nombreTipoServicio?: string | null;
    nombrePlato?: string | null;
    energia?: number | null;
    proteinas?: number | null;
    lipidos?: number | null;
    carbohidratos?: number | null;
    racionesPresencial?: number | null;
    racionesVirtual?: number | null;
    usarPaseLibre?: boolean | null;
  }>();

  try {
    const progMeta = await getSql().begin(async (tx) => {
      const [psRow] = await tx`
        SELECT
          id,
          id_tipo_servicio AS "idTipoServicio",
          id_menu AS "idMenu",
          TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
          raciones_presencial AS "racionesPresencial",
          raciones_virtual AS "racionesVirtual",
          raciones_prog_libre AS "racionesProgLibre",
          raciones_dispon_libre AS "racionesDisponLibre"
        FROM public.programacion_servicio
        WHERE id = ${id}
        FOR UPDATE
      `;
      if (!psRow) throw new NotFoundError('Programación no encontrada');

      let idTipoServicio = toNum(psRow.idTipoServicio);
      let fechaProgramacion = String(psRow.fechaProgramacion);
      let racionesPresencial = toNum(psRow.racionesPresencial);
      let racionesVirtual = toNum(psRow.racionesVirtual);
      let racionesProgLibre = toNum(psRow.racionesProgLibre);
      let racionesDisponLibre = toNum(psRow.racionesDisponLibre);
      let requiereRedistribucion = false;

      const totalFisicoActual = calcularTotalFisico({
        racionesPresencial,
        racionesVirtual,
        racionesProgLibre,
      });
      const yaUsadosPL = racionesProgLibre - racionesDisponLibre;

      if (req.nombreTipoServicio != null) {
        const [ts] = await tx`
          SELECT id FROM public.tipo_servicio WHERE LOWER(nombre) = LOWER(${req.nombreTipoServicio}) LIMIT 1
        `;
        if (!ts) throw new NotFoundError(`Tipo de servicio '${req.nombreTipoServicio}' no encontrado`);
        idTipoServicio = toNum(ts.id);
        requiereRedistribucion = true;
      }

      if (req.fechaProgramacion != null) {
        fechaProgramacion = req.fechaProgramacion;
      }

      const cambiandoP = req.racionesPresencial != null;
      const cambiandoV = req.racionesVirtual != null;
      const cambiandoPL = req.usarPaseLibre != null;

      if (cambiandoP || cambiandoV || cambiandoPL) {
        const virtualPreferido = cambiandoV ? Number(req.racionesVirtual) : racionesVirtual;
        let totalFisicoObjetivo = totalFisicoActual;

        if (cambiandoP || cambiandoV) {
          const pBrutoObj = cambiandoP
            ? Number(req.racionesPresencial)
            : racionesPresencial + racionesProgLibre;
          totalFisicoObjetivo = pBrutoObj + virtualPreferido;
        }

        let nuevoPL = racionesProgLibre;
        if (cambiandoPL) {
          if (req.usarPaseLibre) {
            const conDerecho = await contarPasesLibresConDerechoProgramacion(
              id,
              idTipoServicio,
              fechaProgramacion,
              tx,
            );
            if (conDerecho < yaUsadosPL) {
              throw new ConflictError(
                `No se puede actualizar: ya se consumieron ${yaUsadosPL} pases pero solo hay ${conDerecho} alumnos registrados.`,
              );
            }
            nuevoPL = conDerecho;
          } else {
            if (yaUsadosPL > 0) {
              throw new ConflictError(
                `No se puede desactivar el Pase Libre: ya se consumieron ${yaUsadosPL} pase(s) en este servicio.`,
              );
            }
            nuevoPL = 0;
          }
        }

        nuevoPL = normalizarNuevoPL(totalFisicoObjetivo, nuevoPL, yaUsadosPL);
        const { nuevoPresencial, nuevoVirtual } = calcularCabeceraNormales(
          totalFisicoObjetivo,
          nuevoPL,
          virtualPreferido,
        );

        const [hasTickets] = await tx`
          SELECT 1 FROM public.ticket_alumno WHERE id_programacion = ${id} LIMIT 1
        `;
        if (hasTickets) {
          await validarReduccionRaciones(
            { id, racionesPresencial, racionesVirtual },
            nuevoPresencial + nuevoPL,
            nuevoVirtual,
            nuevoPL,
            tx,
          );
        }

        racionesPresencial = nuevoPresencial;
        racionesVirtual = nuevoVirtual;
        if (cambiandoPL) {
          racionesProgLibre = nuevoPL;
          racionesDisponLibre = nuevoPL - yaUsadosPL;
        }
        requiereRedistribucion = true;
      }

      if (psRow.idMenu != null) {
        const idMenu = toNum(psRow.idMenu);
        await tx`
          UPDATE public.menu_diario
          SET
            nombre_plato = COALESCE(${req.nombrePlato ?? null}, nombre_plato),
            energia = COALESCE(${req.energia ?? null}, energia),
            proteinas = COALESCE(${req.proteinas ?? null}, proteinas),
            lipidos = COALESCE(${req.lipidos ?? null}, lipidos),
            carbohidratos = COALESCE(${req.carbohidratos ?? null}, carbohidratos)
          WHERE id = ${idMenu}
        `;
      }

      await tx`
        UPDATE public.programacion_servicio
        SET
          id_tipo_servicio = ${idTipoServicio},
          fecha_programacion = ${fechaProgramacion}::date,
          raciones_presencial = ${racionesPresencial},
          raciones_virtual = ${racionesVirtual},
          raciones_prog_libre = ${racionesProgLibre},
          raciones_dispon_libre = ${racionesDisponLibre}
        WHERE id = ${id}
      `;

      if (requiereRedistribucion) {
        const [hasTickets] = await tx`
          SELECT 1 FROM public.ticket_alumno WHERE id_programacion = ${id} LIMIT 1
        `;
        if (hasTickets) {
          await editarRaciones(id, racionesPresencial, racionesVirtual, tx);
          if (req.usarPaseLibre != null) {
            await sincronizarPasesLibresPorArea(
              { id, idTipoServicio, fechaProgramacion, racionesProgLibre },
              tx,
            );
          }
        } else {
          const actuales = await fetchTurnosActuales(id, tx);
          await reemplazarTurnosYDistribuirRaciones(id, actuales, tx);
        }
      }

      return { id, idTipoServicio, fechaProgramacion };
    });

    const [message, totales] = await Promise.all([
      primerMensaje(progMeta.idTipoServicio, progMeta.fechaProgramacion),
      actualizarTotalesWS(id),
    ]);
    await Promise.all([
      publishProgramacionEvent(progMeta, 'updates', 'ACTUALIZACION_CUPOS', message),
      publishProgramacionEvent(progMeta, 'raciones', 'TOTALES', totales),
    ]);

    return c.json({ mensaje: 'Programación actualizada correctamente' });
  } catch (err: unknown) {
    if (err instanceof RacionesConflictError) {
      return c.json(
        {
          error: err.message,
          minimo_presencial: err.minimoPresencial,
          minimo_virtual: err.minimoVirtual,
        },
        409,
      );
    }
    const msg = err instanceof Error ? err.message : 'Error al actualizar programación.';
    return c.json({ error: msg }, 409);
  }
});
