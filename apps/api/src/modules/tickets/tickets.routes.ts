import { Hono, type Context } from 'hono';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, NotFoundError } from '../../db/errors.js';
import {
  autoSizeWorksheet,
  cellText,
  parseMultipartWorkbook,
  sendXlsxBuffer,
  styleHeaderRow,
  workbookToBuffer,
} from '../../lib/excel.js';
import { publishProgramacionEvent } from '../../lib/realtime.js';
import { todayLima, toLimaParts } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import { aplicaEnFecha } from '../programacion/pl-redistribucion.js';
import {
  actualizarTotalesWS,
  actualizarTotalesWSPorServicio,
  primerTurnoDisponible,
  registrarIngresoUnitario,
  sumCupoRealPorArea,
} from '../raciones/raciones.service.js';
import {
  AlumnoNoEncontradoError,
  AlumnoSancionadoError,
  deshacerInscripcion,
  ESTADO_CONSUMIDO,
  ESTADO_DOBLETEADO,
  ESTADO_NO_REGISTRADO,
  ESTADO_PL_CONSUMIDO,
  ESTADO_PL_DOBLETEADO,
  ESTADO_SIN_CONSUMIR,
  ESTADO_TRIPLETEADO,
  HorarioEmisionError,
  obtenerUltimosTickets,
  primerMensaje,
  procesarIngresoAlumno,
  procesarTicket,
  TicketAlreadyExistsError,
  TicketVirtualPendienteError,
} from './tickets.service.js';

export const ticketsRoutes = new Hono();
ticketsRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

async function resolveProgMeta(idProgramacion: number) {
  const sql = getSql();
  const [prog] = await sql`
    SELECT
      id,
      id_tipo_servicio AS "idTipoServicio",
      TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion"
    FROM public.programacion_servicio
    WHERE id = ${idProgramacion}
    LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }
  return {
    id: toNum(prog.id),
    idTipoServicio: toNum(prog.idTipoServicio),
    fechaProgramacion: String(prog.fechaProgramacion),
  };
}

async function resolveProgMetaByServicioFecha(serviceId: number, fecha?: string | null) {
  const sql = getSql();
  const fechaBusqueda = fecha?.trim() || todayLima();
  const [prog] = await sql`
    SELECT
      id,
      id_tipo_servicio AS "idTipoServicio",
      TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion"
    FROM public.programacion_servicio
    WHERE fecha_programacion = ${fechaBusqueda}::date
      AND id_tipo_servicio = ${serviceId}
    LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }
  return {
    id: toNum(prog.id),
    idTipoServicio: toNum(prog.idTipoServicio),
    fechaProgramacion: String(prog.fechaProgramacion),
  };
}

ticketsRoutes.get('/obtenerTodos', async (c) => {
  const rows = await getSql()`SELECT * FROM public.ticket_alumno ORDER BY id DESC LIMIT 500`;
  return c.json(rows);
});

const getByIdHandler = async (c: Context) => {
  const id = Number(c.req.param('id'));
  const [row] = await getSql()`SELECT * FROM public.ticket_alumno WHERE id = ${id} LIMIT 1`;
  if (!row) return c.body(null, 404);
  return c.json(row);
};
ticketsRoutes.get('/obtenerPorID/:id', getByIdHandler);
ticketsRoutes.post('/obtenerPorID/:id', getByIdHandler);

ticketsRoutes.post('/crear', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const nowLima = toLimaParts().pgTimestamp;
  const [row] = await getSql()`
    INSERT INTO public.ticket_alumno (
      fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
    ) VALUES (
      ${String(body.fechaGeneracion ?? nowLima)}::timestamp,
      ${String(body.modalidad ?? 'PRESENCIAL')},
      ${Number(body.idAlumno)},
      ${Number(body.idProgramacion)},
      ${Number(body.idArea)},
      ${Number(body.idEstado)},
      ${Number(body.idTurnoProgramado)}
    )
    RETURNING *
  `;
  return c.json(row);
});

ticketsRoutes.put('/actualizar/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json<Record<string, unknown>>();
  const [row] = await getSql()`
    UPDATE public.ticket_alumno
    SET
      modalidad = COALESCE(${body.modalidad !== undefined ? String(body.modalidad) : null}, modalidad),
      id_estado = COALESCE(${body.idEstado !== undefined ? Number(body.idEstado) : null}, id_estado),
      id_area = COALESCE(${body.idArea !== undefined ? Number(body.idArea) : null}, id_area),
      id_turno_programado = COALESCE(${body.idTurnoProgramado !== undefined ? Number(body.idTurnoProgramado) : null}, id_turno_programado)
    WHERE id = ${id}
    RETURNING *
  `;
  if (!row) return c.body(null, 404);
  return c.json(row);
});

ticketsRoutes.delete('/eliminar/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const sql = getSql();
  const [row] = await sql`SELECT id FROM public.ticket_alumno WHERE id = ${id} LIMIT 1`;
  if (!row) return c.body(null, 404);
  await sql`DELETE FROM public.historial_ticket WHERE id_ticket = ${id}`;
  await sql`DELETE FROM public.ticket_alumno WHERE id = ${id}`;
  return c.body(null, 204);
});

ticketsRoutes.post('/ingreso', async (c) => {
  const body = await c.req.json<{
    codigoAlumno: string;
    idProgramacion: number;
    idArea: number;
    permitirDobleteo?: boolean;
    permitirSinTicket?: boolean;
    turnoLimite?: number;
  }>();

  const response = await procesarIngresoAlumno({
    codigoAlumno: body.codigoAlumno,
    idProgramacion: Number(body.idProgramacion),
    idArea: Number(body.idArea),
    permitirDobleteo: Boolean(body.permitirDobleteo),
    permitirSinTicket: Boolean(body.permitirSinTicket),
    turnoLimite: Number(body.turnoLimite ?? 99),
  });

  const prog = await resolveProgMeta(Number(body.idProgramacion));
  const [totales, updateMessage] = await Promise.all([
    actualizarTotalesWS(prog.id),
    primerMensaje(prog.idTipoServicio, prog.fechaProgramacion),
  ]);

  await Promise.all([
    publishProgramacionEvent(prog, 'raciones', 'TOTALES', totales),
    publishProgramacionEvent(prog, 'updates', 'ACTUALIZACION_CUPOS', updateMessage),
  ]);

  return c.json(response);
});

ticketsRoutes.post('/procesar', async (c) => {
  const body = await c.req.json<{
    codigo: string;
    area: number;
    servicioId: number;
    turnoVal?: number | null;
    ingresoAutomatico?: boolean | null;
    fecha?: string | null;
  }>();

  try {
    const result = await procesarTicket({
      codigo: body.codigo,
      area: Number(body.area),
      servicioId: Number(body.servicioId),
      turnoVal: body.turnoVal !== undefined && body.turnoVal !== null ? Number(body.turnoVal) : null,
      ingresoAutomatico: Boolean(body.ingresoAutomatico),
      fecha: body.fecha ?? null,
    });

    const progMeta = {
      id: result.programacionId,
      idTipoServicio: result.servicioId,
      fechaProgramacion: result.fechaProgramacion,
    };

    const [totales, ultimos] = await Promise.all([
      actualizarTotalesWS(result.programacionId),
      obtenerUltimosTickets(result.servicioId, result.fechaProgramacion),
    ]);

    await Promise.all([
      publishProgramacionEvent(progMeta, 'updates', 'ACTUALIZACION_CUPOS', result.updatemessage),
      publishProgramacionEvent(progMeta, 'raciones', 'TOTALES', totales),
      publishProgramacionEvent(progMeta, 'ultimosTickets', 'ULTIMOS_TICKETS', ultimos),
    ]);

    return c.json(result.alumnoResponse);
  } catch (err: unknown) {
    if (err instanceof TicketAlreadyExistsError) {
      return c.text(err.message, 409);
    }
    if (err instanceof AlumnoSancionadoError) {
      return c.json({ error: err.message, motivo: err.motivo }, 409);
    }
    if (err instanceof AlumnoNoEncontradoError) {
      return c.text(err.message, 404);
    }
    if (err instanceof HorarioEmisionError || err instanceof TicketVirtualPendienteError) {
      return c.json({ message: err.message }, 400);
    }
    throw err;
  }
});

ticketsRoutes.get('/websocket-data/:serviceId', async (c) => {
  const serviceId = Number(c.req.param('serviceId'));
  const fecha = c.req.query('fecha') ?? null;

  const prog = await resolveProgMetaByServicioFecha(serviceId, fecha);
  const [updates, raciones, ultimosTickets] = await Promise.all([
    primerMensaje(serviceId, prog.fechaProgramacion),
    actualizarTotalesWSPorServicio(serviceId, prog.fechaProgramacion),
    obtenerUltimosTickets(serviceId, prog.fechaProgramacion),
  ]);

  return c.json({
    idProgramacion: prog.id,
    updates,
    raciones,
    ultimosTickets,
  });
});

ticketsRoutes.get('/ultimos/:servicioId', async (c) => {
  const servicioId = Number(c.req.param('servicioId'));
  const fecha = c.req.query('fecha') ?? null;
  const rows = await obtenerUltimosTickets(servicioId, fecha);
  return c.json(rows);
});

ticketsRoutes.delete('/deshacer/:idTicket', async (c) => {
  const idTicket = Number(c.req.param('idTicket'));
  const progInfo = await deshacerInscripcion(idTicket);

  const progMeta = {
    id: progInfo.idProgramacion,
    idTipoServicio: progInfo.idTipoServicio,
    fechaProgramacion: progInfo.fechaProgramacion,
  };

  const [message, totales, ultimos] = await Promise.all([
    primerMensaje(progInfo.idTipoServicio, progInfo.fechaProgramacion),
    actualizarTotalesWS(progInfo.idProgramacion),
    obtenerUltimosTickets(progInfo.idTipoServicio, progInfo.fechaProgramacion),
  ]);

  await Promise.all([
    publishProgramacionEvent(progMeta, 'updates', 'ACTUALIZACION_CUPOS', message),
    publishProgramacionEvent(progMeta, 'raciones', 'TOTALES', totales),
    publishProgramacionEvent(progMeta, 'ultimosTickets', 'ULTIMOS_TICKETS', ultimos),
  ]);

  return c.text('Inscripción deshecha correctamente');
});

ticketsRoutes.get('/descargar_plantilla_registro', requireRoles('ADMINISTRADOR'), async (c) => {
  const tipoServicioRaw = c.req.query('tipoServicio') ?? 'Servicio';
  const tipoServicio = tipoServicioRaw.replace(/[^a-zA-Z0-9_-]/g, '');
  const fechaHoy = todayLima().replace(/-/g, '');

  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('PlantillaRegistro');
  const headerRow = sheet.addRow(['CODIGO_ALUMNO']);
  styleHeaderRow(headerRow, 1, { bgArgb: 'FFD9E1F2', fontArgb: 'FF000080' });
  autoSizeWorksheet(sheet, 1);

  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, `${tipoServicio}-${fechaHoy}.xlsx`);
});

function isAvailabilityError(msg: string): boolean {
  return (
    msg.includes('Sin cupos presenciales') ||
    msg.includes('No hay cupos presenciales') ||
    msg.includes('No hay cupos disponibles') ||
    msg.includes('Sin cupos disponibles') ||
    msg.includes('Turno solicitado no encontrado') ||
    msg.includes('No hay turnos disponibles')
  );
}

ticketsRoutes.post('/cargar_tickets_excel', requireRoles('ADMINISTRADOR'), async (c) => {
  const { worksheet } = await parseMultipartWorkbook(c);
  const servicioId = Number(c.req.query('servicioId'));
  const areaRaw = c.req.query('areaId');
  const areaId = areaRaw ? Number(areaRaw) : null;
  const fechaParam = c.req.query('fecha') ?? null;
  const fechaObjetivo = fechaParam?.trim() || todayLima();

  if (!areaId || !Number.isInteger(areaId)) {
    throw new BadRequestError('Debe seleccionar un área para cargar el Excel.');
  }

  const sql = getSql();
  const [programacion] = await sql`
    SELECT id FROM public.programacion_servicio
    WHERE fecha_programacion = ${fechaObjetivo}::date AND id_tipo_servicio = ${servicioId}
    LIMIT 1
  `;
  if (!programacion) {
    throw new NotFoundError('Programación no encontrada');
  }

  const progId = toNum(programacion.id);
  const [areaValida] = await sql`
    SELECT 1 FROM public.programacion_area
    WHERE id_programacion = ${progId} AND id_area = ${areaId}
    LIMIT 1
  `;
  if (!areaValida) {
    throw new BadRequestError('El área seleccionada no pertenece a la programación del servicio.');
  }

  let exitos = 0;
  const errores: string[] = [];

  for (let r = 2; r <= worksheet.rowCount; r++) {
    const codigo = cellText(worksheet.getRow(r).getCell(1)).toUpperCase();
    if (!codigo) continue;

    try {
      await procesarTicket(
        {
          codigo,
          area: areaId,
          servicioId,
          turnoVal: null,
          ingresoAutomatico: false,
          fecha: fechaObjetivo,
        },
        { omitirValidacionHorario: true },
      );
      exitos++;
    } catch (err: unknown) {
      const rawMsg = err instanceof Error && err.message.trim() ? err.message.trim() : 'Error desconocido';
      const normalized = isAvailabilityError(rawMsg)
        ? 'Sin cupos disponibles en el área seleccionada.'
        : rawMsg;
      errores.push(`${codigo}: ${normalized}`);
    }
  }

  const progMeta = { id: progId, idTipoServicio: servicioId, fechaProgramacion: fechaObjetivo };
  const [message, totalizadores, ultimos] = await Promise.all([
    primerMensaje(servicioId, fechaObjetivo),
    actualizarTotalesWSPorServicio(servicioId, fechaObjetivo),
    obtenerUltimosTickets(servicioId, fechaObjetivo),
  ]);

  await Promise.all([
    publishProgramacionEvent(progMeta, 'updates', 'ACTUALIZACION_CUPOS', message),
    publishProgramacionEvent(progMeta, 'raciones', 'TOTALES', totalizadores),
    publishProgramacionEvent(progMeta, 'ultimosTickets', 'ULTIMOS_TICKETS', ultimos),
  ]);

  return c.json({ exitos, errores });
});

function normalizarCodigoIngreso(codigo: string): string {
  const norm = codigo.trim().toUpperCase();
  if (/^\d{6}[A-Z]$/.test(norm)) return `20${norm}`;
  if (/^\d{8}[A-Z]$/.test(norm) || /^II\d{7}$/.test(norm)) return norm;
  throw new BadRequestError('Error de formato de código.');
}

async function procesarFilaIngresoExcel(
  codigoNormalizado: string,
  idProgramacion: number,
  areaId: number,
  permitirOpcional: boolean,
): Promise<void> {
  await getSql().begin(async (tx) => {
    const [alumno] = await tx`
      SELECT id FROM public.alumno WHERE UPPER(cod_alumno) = ${codigoNormalizado} LIMIT 1
    `;
    if (!alumno) throw new NotFoundError('Alumno no existe.');
    const alumnoId = toNum(alumno.id);

    const [prog] = await tx`
      SELECT id, id_tipo_servicio AS "idTipoServicio", TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProg"
      FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
    `;
    if (!prog) throw new NotFoundError('Programación no encontrada.');

    const [areaRow] = await tx`SELECT id FROM public.area_recepcion WHERE id = ${areaId} LIMIT 1`;
    if (!areaRow) throw new NotFoundError('Área no encontrada.');

    if ((await sumCupoRealPorArea(idProgramacion, areaId, tx)) <= 0) {
      throw new BadRequestError('Raciones agotadas para esta área.');
    }

    const [ticketRow] = await tx`
      SELECT t.id, t.id_area AS "idArea", t.id_estado AS "idEstado", et.estado AS "estadoNombre",
             t.id_turno_programado AS "idTurno", tp.numero AS "turnoNum", t.modalidad
      FROM public.ticket_alumno t
      JOIN public.estado_ticket et ON et.id = t.id_estado
      JOIN public.turno_programado tp ON tp.id = t.id_turno_programado
      WHERE t.id_alumno = ${alumnoId} AND t.id_programacion = ${idProgramacion}
      LIMIT 1
    `;

    const [plRow] = await tx`
      SELECT id_area AS "idArea", dias_semana AS "diasSemana"
      FROM public.pase_libre
      WHERE UPPER(cod_alumno) = ${codigoNormalizado}
        AND id_tipo_servicio = ${toNum(prog.idTipoServicio)}
      LIMIT 1
    `;

    const nowLima = toLimaParts().pgTimestamp;

    if (plRow && aplicaEnFecha(plRow.diasSemana ? String(plRow.diasSemana) : null, String(prog.fechaProg))) {
      const areaPL = toNum(plRow.idArea);
      const turnoReal = await primerTurnoDisponible(idProgramacion, areaPL, tx);
      const estadoActualId = ticketRow ? toNum(ticketRow.idEstado) : 0;

      if (estadoActualId === ESTADO_PL_DOBLETEADO) {
        throw new BadRequestError('PL ya dobleteado.');
      }

      if (estadoActualId === ESTADO_PL_CONSUMIDO) {
        const ticketId = toNum(ticketRow.id);
        await tx`
          UPDATE public.ticket_alumno
          SET id_area = ${areaPL}, id_turno_programado = ${turnoReal.id}, id_estado = ${ESTADO_PL_DOBLETEADO}, modalidad = 'PRESENCIAL'
          WHERE id = ${ticketId}
        `;
        await tx`
          INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
          VALUES (${ticketId}, ${ESTADO_PL_DOBLETEADO}, ${areaPL}, ${nowLima}::timestamp)
        `;
        await registrarIngresoUnitario(idProgramacion, areaPL, turnoReal.numero, false, tx);
        return;
      }

      let ticketId: number;
      if (!ticketRow) {
        const [ins] = await tx`
          INSERT INTO public.ticket_alumno (
            fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
          ) VALUES (
            ${nowLima}::timestamp, 'PRESENCIAL', ${alumnoId}, ${idProgramacion}, ${areaPL}, ${ESTADO_PL_CONSUMIDO}, ${turnoReal.id}
          )
          RETURNING id
        `;
        ticketId = toNum(ins.id);
      } else {
        ticketId = toNum(ticketRow.id);
        await tx`
          UPDATE public.ticket_alumno
          SET id_area = ${areaPL}, id_turno_programado = ${turnoReal.id}, id_estado = ${ESTADO_PL_CONSUMIDO}, modalidad = 'PRESENCIAL'
          WHERE id = ${ticketId}
        `;
      }
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${ticketId}, ${ESTADO_PL_CONSUMIDO}, ${areaPL}, ${nowLima}::timestamp)
      `;
      await registrarIngresoUnitario(idProgramacion, areaPL, turnoReal.numero, false, tx);
      await tx`
        UPDATE public.programacion_servicio
        SET raciones_dispon_libre = GREATEST(COALESCE(raciones_dispon_libre, 0) - 1, 0)
        WHERE id = ${idProgramacion}
      `;
      return;
    }

    if (!ticketRow) {
      if (!permitirOpcional) {
        throw new BadRequestError('El alumno no tiene ticket para esta programación.');
      }
      const turnoDisp = await primerTurnoDisponible(idProgramacion, areaId, tx);
      const [ins] = await tx`
        INSERT INTO public.ticket_alumno (
          fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
        ) VALUES (
          ${nowLima}::timestamp, 'PRESENCIAL', ${alumnoId}, ${idProgramacion}, ${areaId}, ${ESTADO_CONSUMIDO}, ${turnoDisp.id}
        )
        RETURNING id
      `;
      await tx`
        INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
        VALUES (${toNum(ins.id)}, ${ESTADO_CONSUMIDO}, ${areaId}, ${nowLima}::timestamp)
      `;
      await registrarIngresoUnitario(idProgramacion, areaId, turnoDisp.numero, true, tx);
      const dec = await tx`
        UPDATE public.racion
        SET cant_registro_presencial = cant_registro_presencial - 1
        WHERE id_programacion = ${idProgramacion} AND id_area = ${areaId} AND id_turno_programado = ${turnoDisp.id}
          AND cant_registro_presencial > 0
        RETURNING id
      `;
      if (dec.length === 0) {
        await tx`
          UPDATE public.racion
          SET cant_registro_presencial = cant_registro_presencial - 1
          WHERE id = (
            SELECT id FROM public.racion
            WHERE id_programacion = ${idProgramacion} AND id_area = ${areaId} AND cant_registro_presencial > 0
            ORDER BY id_turno_programado ASC
            LIMIT 1
          )
        `;
      }
      return;
    }

    const ticketAreaId = toNum(ticketRow.idArea);
    if (ticketAreaId !== areaId) {
      throw new BadRequestError(`El ticket pertenece al área ${ticketAreaId}, no al área seleccionada ${areaId}.`);
    }

    const estadoActual = toNum(ticketRow.idEstado);
    let estadoObjetivo: number;
    if (estadoActual === ESTADO_SIN_CONSUMIR) estadoObjetivo = ESTADO_CONSUMIDO;
    else if (estadoActual === ESTADO_CONSUMIDO || estadoActual === ESTADO_NO_REGISTRADO) estadoObjetivo = ESTADO_DOBLETEADO;
    else if (estadoActual === ESTADO_DOBLETEADO) {
      throw new BadRequestError('El alumno ya tiene dobleteo registrado. Tripleteo no permitido en carga masiva.');
    } else if (estadoActual === ESTADO_TRIPLETEADO) {
      throw new BadRequestError('Ya tiene tripleteo registrado.');
    } else if (estadoActual === ESTADO_PL_CONSUMIDO) {
      throw new BadRequestError('El ticket corresponde a pase libre consumido y no aplica a esta carga.');
    } else if (estadoActual === ESTADO_PL_DOBLETEADO) {
      throw new BadRequestError('El ticket corresponde a pase libre dobleteado y no aplica a esta carga.');
    } else {
      throw new BadRequestError(`Estado no permitido para ingreso: ${String(ticketRow.estadoNombre ?? '')}.`);
    }

    const ticketId = toNum(ticketRow.id);
    const updated = await tx`
      UPDATE public.ticket_alumno
      SET id_estado = ${estadoObjetivo}
      WHERE id = ${ticketId} AND id_estado = ${estadoActual}
      RETURNING id
    `;
    if (updated.length === 0) {
      throw new BadRequestError('El ticket fue modificado concurrentemente por otra operación.');
    }

    await tx`
      INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
      VALUES (${ticketId}, ${estadoObjetivo}, ${areaId}, ${nowLima}::timestamp)
    `;
    await registrarIngresoUnitario(idProgramacion, ticketAreaId, toNum(ticketRow.turnoNum), permitirOpcional, tx);
  });
}

ticketsRoutes.post('/cargar_ingresos_excel', requireRoles('ADMINISTRADOR'), async (c) => {
  const { worksheet } = await parseMultipartWorkbook(c);
  const idProgramacion = Number(c.req.query('idProgramacion'));
  const areaId = Number(c.req.query('areaId'));
  const permitirOpcional = c.req.query('permitirOpcional') === 'true';

  const sql = getSql();
  const [progRow] = await sql`
    SELECT id, id_tipo_servicio AS "idTipoServicio", TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion"
    FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
  `;
  if (!progRow) throw new NotFoundError('Programación no encontrada.');
  const [areaRow] = await sql`SELECT id FROM public.area_recepcion WHERE id = ${areaId} LIMIT 1`;
  if (!areaRow) throw new NotFoundError('Área no encontrada.');

  const errores: Array<{ fila: number; codigo: string; motivo: string }> = [];
  const codigosVistos = new Set<string>();
  let totalFilas = 0;
  let procesados = 0;

  for (let r = 2; r <= worksheet.rowCount; r++) {
    totalFilas++;
    const codigoVisible = cellText(worksheet.getRow(r).getCell(1)).toUpperCase();
    if (!codigoVisible) {
      errores.push({ fila: r, codigo: '', motivo: 'Código vacío.' });
      continue;
    }

    let codigoNormalizado: string;
    try {
      codigoNormalizado = normalizarCodigoIngreso(codigoVisible);
    } catch (err: unknown) {
      errores.push({
        fila: r,
        codigo: codigoVisible,
        motivo: err instanceof Error ? err.message : 'Error de formato de código.',
      });
      continue;
    }

    if (codigosVistos.has(codigoNormalizado)) {
      errores.push({ fila: r, codigo: codigoNormalizado, motivo: 'Código duplicado dentro del Excel.' });
      continue;
    }
    codigosVistos.add(codigoNormalizado);

    if ((await sumCupoRealPorArea(idProgramacion, areaId, sql)) <= 0) {
      errores.push({ fila: r, codigo: codigoNormalizado, motivo: 'Raciones agotadas para esta área.' });
      continue;
    }

    try {
      await procesarFilaIngresoExcel(codigoNormalizado, idProgramacion, areaId, permitirOpcional);
      procesados++;
    } catch (err: unknown) {
      const msg = err instanceof Error && err.message.trim() ? err.message.trim() : 'Error inesperado controlado.';
      errores.push({ fila: r, codigo: codigoNormalizado, motivo: msg });
    }
  }

  if (procesados > 0) {
    const totales = await actualizarTotalesWS(idProgramacion);
    await publishProgramacionEvent(
      {
        id: idProgramacion,
        idTipoServicio: toNum(progRow.idTipoServicio),
        fechaProgramacion: String(progRow.fechaProgramacion),
      },
      'raciones',
      'TOTALES',
      totales,
    );
  }

  return c.json({
    totalFilas,
    procesados,
    fallidos: errores.length,
    errores,
  });
});
