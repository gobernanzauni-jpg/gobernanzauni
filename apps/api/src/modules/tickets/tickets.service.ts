import { getSql, toNum } from '../../db/client.js';
import { AppError, BadRequestError, ConflictError, getPgErrorCode, NotFoundError } from '../../db/errors.js';
import { normalizeTimeString, timeToSeconds, todayLima, toLimaParts } from '../../lib/time.js';
import { aplicaEnFecha, toDiaAbreviatura, type SqlLike } from '../programacion/pl-redistribucion.js';
import { primerTurnoDisponible, reducirRaciones, registrarIngresoUnitario, sumCupoRealPorArea } from '../raciones/raciones.service.js';

export const ESTADO_SIN_CONSUMIR = 1;
export const ESTADO_CONSUMIDO = 2;
export const ESTADO_DOBLETEADO = 3;
export const ESTADO_NO_REGISTRADO = 4;
export const ESTADO_PL_CONSUMIDO = 5;
export const ESTADO_PL_DOBLETEADO = 6;
export const ESTADO_TRIPLETEADO = 7;

export class TicketAlreadyExistsError extends ConflictError {
  constructor(message: string) {
    super(message, 'TICKET_ALREADY_EXISTS');
  }
}

export class AlumnoSancionadoError extends ConflictError {
  public readonly motivo: string;

  constructor(message: string, motivo: string) {
    super(message, 'ALUMNO_SANCIONADO', { motivo });
    this.motivo = motivo;
  }
}

export class AlumnoNoEncontradoError extends NotFoundError {
  constructor(message: string) {
    super(message, 'ALUMNO_NO_ENCONTRADO');
  }
}

export class HorarioEmisionError extends BadRequestError {
  constructor(message: string) {
    super(message, 'HORARIO_EMISION');
  }
}

export class TicketVirtualPendienteError extends BadRequestError {
  constructor(message: string) {
    super(message, 'TICKET_VIRTUAL_PENDIENTE');
  }
}

export interface AlumnoResponseDto {
  fullname: string | null;
  especialidad: string | null;
  codigo: string | null;
  estado: string | null;
  turno: number;
  facultad: string | null;
  ticketId: number | null;
}

export interface UpdateMessageDto {
  cantidadAreas: number[][];
  turnoAreas: number[];
}

export interface UltimoTicketDto {
  ticketId: number;
  codAlumno: string;
  nombreCompleto: string;
  area: string;
  turno: number;
  horaRegistro: string;
}

export interface IngresoAlumnoInput {
  codigoAlumno: string;
  idProgramacion: number;
  idArea: number;
  permitirDobleteo: boolean;
  permitirSinTicket: boolean;
  turnoLimite: number;
}

export interface IngresoResponseDto {
  mensaje: string;
  ticket_alumno: Record<string, unknown> | null;
  codigo_ingreso: number;
  alumno: AlumnoResponseDto;
}

export interface CreacionTicketInput {
  codigo: string;
  area: number;
  servicioId: number;
  turnoVal?: number | null;
  ingresoAutomatico?: boolean | null;
  fecha?: string | null;
}

export interface ProcesarTicketResult {
  alumnoResponse: AlumnoResponseDto;
  updatemessage: UpdateMessageDto;
  programacionId: number;
  servicioId: number;
  fechaProgramacion: string;
}

interface AlumnoJoined {
  id: number;
  codAlumno: string;
  nombre: string;
  apellido: string;
  especialidad: string;
  situacion: string;
  facultad: string;
}

interface TicketJoined {
  id: number;
  idAlumno: number;
  idProgramacion: number;
  idArea: number;
  areaNombre: string;
  idEstado: number;
  estadoNombre: string;
  idTurnoProgramado: number;
  turnoNumero: number;
  modalidad: string;
  fechaGeneracion: string;
}

interface ProgInfo {
  id: number;
  idTipoServicio: number;
  tipoServicioNombre: string;
  fechaProgramacion: string;
  racionesPresencial: number;
  racionesDisponLibre: number;
}

function emptyAlumnoResponse(turno = 1): AlumnoResponseDto {
  return {
    fullname: null,
    especialidad: null,
    codigo: null,
    estado: null,
    turno,
    facultad: null,
    ticketId: null,
  };
}

function toAlumnoResponse(
  a: AlumnoJoined,
  turno: number,
  ticketId: number | null = null,
): AlumnoResponseDto {
  return {
    fullname: `${a.nombre} ${a.apellido}`,
    especialidad: a.especialidad,
    codigo: a.codAlumno,
    estado: a.situacion,
    turno,
    facultad: a.facultad,
    ticketId,
  };
}

function formatTicketSummary(t: TicketJoined | null): Record<string, unknown> | null {
  if (!t) return null;
  return {
    id: t.id,
    modalidad: t.modalidad,
    fechaGeneracion: t.fechaGeneracion.replace(' ', 'T').slice(0, 19),
    area: { id: t.idArea, area: t.areaNombre },
    estado: { id: t.idEstado, estado: t.estadoNombre },
    turnoProgramado: { id: t.idTurnoProgramado, numero: t.turnoNumero },
  };
}

async function fetchAlumnoByCodigo(codigo: string, sqlClient: SqlLike): Promise<AlumnoJoined | null> {
  const [row] = await sqlClient`
    SELECT
      a.id,
      a.cod_alumno AS "codAlumno",
      a.nombre,
      a.apellido,
      e.especialidad,
      s.situacion,
      f.nombre AS facultad
    FROM public.alumno a
    JOIN public.especialidad e ON e.id = a.id_especialidad
    JOIN public.situacion_alumno s ON s.id = a.id_situacion
    JOIN public.facultad f ON f.id = a.id_facultad
    WHERE UPPER(a.cod_alumno) = ${codigo.trim().toUpperCase()}
    LIMIT 1
  `;
  if (!row) return null;
  return {
    id: toNum(row.id),
    codAlumno: String(row.codAlumno),
    nombre: String(row.nombre),
    apellido: String(row.apellido),
    especialidad: String(row.especialidad),
    situacion: String(row.situacion),
    facultad: String(row.facultad),
  };
}

async function fetchProgById(idProgramacion: number, sqlClient: SqlLike): Promise<ProgInfo> {
  const [row] = await sqlClient`
    SELECT
      ps.id,
      ps.id_tipo_servicio AS "idTipoServicio",
      ts.nombre AS "tipoServicioNombre",
      TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
      ps.raciones_presencial AS "racionesPresencial",
      ps.raciones_dispon_libre AS "racionesDisponLibre"
    FROM public.programacion_servicio ps
    JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
    WHERE ps.id = ${idProgramacion}
    LIMIT 1
  `;
  if (!row) {
    throw new NotFoundError('Programación no encontrada');
  }
  return {
    id: toNum(row.id),
    idTipoServicio: toNum(row.idTipoServicio),
    tipoServicioNombre: String(row.tipoServicioNombre),
    fechaProgramacion: String(row.fechaProgramacion),
    racionesPresencial: toNum(row.racionesPresencial),
    racionesDisponLibre: toNum(row.racionesDisponLibre),
  };
}

async function fetchTicketByProgAndAlumno(
  idProgramacion: number,
  idAlumno: number,
  idArea: number | null,
  sqlClient: SqlLike,
): Promise<TicketJoined | null> {
  const rows =
    idArea !== null
      ? await sqlClient`
          SELECT
            t.id, t.id_alumno AS "idAlumno", t.id_programacion AS "idProgramacion",
            t.id_area AS "idArea", ar.area AS "areaNombre",
            t.id_estado AS "idEstado", et.estado AS "estadoNombre",
            t.id_turno_programado AS "idTurnoProgramado", tp.numero AS "turnoNumero",
            t.modalidad, TO_CHAR(t.fecha_generacion, 'YYYY-MM-DD HH24:MI:SS') AS "fechaGeneracion"
          FROM public.ticket_alumno t
          JOIN public.area_recepcion ar ON ar.id = t.id_area
          JOIN public.estado_ticket et ON et.id = t.id_estado
          JOIN public.turno_programado tp ON tp.id = t.id_turno_programado
          WHERE t.id_programacion = ${idProgramacion}
            AND t.id_alumno = ${idAlumno}
            AND t.id_area = ${idArea}
          LIMIT 1
        `
      : await sqlClient`
          SELECT
            t.id, t.id_alumno AS "idAlumno", t.id_programacion AS "idProgramacion",
            t.id_area AS "idArea", ar.area AS "areaNombre",
            t.id_estado AS "idEstado", et.estado AS "estadoNombre",
            t.id_turno_programado AS "idTurnoProgramado", tp.numero AS "turnoNumero",
            t.modalidad, TO_CHAR(t.fecha_generacion, 'YYYY-MM-DD HH24:MI:SS') AS "fechaGeneracion"
          FROM public.ticket_alumno t
          JOIN public.area_recepcion ar ON ar.id = t.id_area
          JOIN public.estado_ticket et ON et.id = t.id_estado
          JOIN public.turno_programado tp ON tp.id = t.id_turno_programado
          WHERE t.id_programacion = ${idProgramacion}
            AND t.id_alumno = ${idAlumno}
          LIMIT 1
        `;

  const r = rows[0];
  if (!r) return null;
  return {
    id: toNum(r.id),
    idAlumno: toNum(r.idAlumno),
    idProgramacion: toNum(r.idProgramacion),
    idArea: toNum(r.idArea),
    areaNombre: String(r.areaNombre),
    idEstado: toNum(r.idEstado),
    estadoNombre: String(r.estadoNombre),
    idTurnoProgramado: toNum(r.idTurnoProgramado),
    turnoNumero: toNum(r.turnoNumero),
    modalidad: String(r.modalidad),
    fechaGeneracion: String(r.fechaGeneracion),
  };
}

async function horaUltimoHistorial(idTicket: number, sqlClient: SqlLike): Promise<string> {
  const [row] = await sqlClient`
    SELECT TO_CHAR(fecha_generacion, 'HH24:MI') AS hora
    FROM public.historial_ticket
    WHERE id_ticket = ${idTicket}
    ORDER BY fecha_generacion DESC, id DESC
    LIMIT 1
  `;
  return row?.hora ? ` a las ${String(row.hora)}` : '';
}

async function guardarHistorial(
  idTicket: number,
  idEstado: number,
  idArea: number,
  sqlClient: SqlLike,
): Promise<void> {
  const nowLima = toLimaParts().pgTimestamp;
  await sqlClient`
    INSERT INTO public.historial_ticket (id_ticket, id_estado, id_area, fecha_generacion)
    VALUES (${idTicket}, ${idEstado}, ${idArea}, ${nowLima}::timestamp)
  `;
}

async function resolveActiveSancion(
  codAlumno: string,
  sqlClient: SqlLike,
): Promise<{ fechaFinal: string; descripcion: string } | null> {
  const [row] = await sqlClient`
    SELECT TO_CHAR(s.fecha_final, 'YYYY-MM-DD') AS "fechaFinal", s.descripcion
    FROM public.sanciones s
    JOIN public.estado_sanciones es ON es.id = s.id_estado
    WHERE UPPER(s.cod_alumno) = ${codAlumno.toUpperCase()}
      AND LOWER(es.estado) = 'activa'
    ORDER BY s.fecha_final DESC, s.id DESC
    LIMIT 1
  `;
  if (!row) return null;
  return {
    fechaFinal: String(row.fechaFinal),
    descripcion: String(row.descripcion ?? ''),
  };
}

async function resolverPaseLibreVigente(
  codAlumno: string,
  idArea: number,
  idTipoServicio: number,
  fechaProg: string,
  sqlClient: SqlLike,
): Promise<{ id: number; idArea: number; diasSemana: string | null } | null> {
  const [row] = await sqlClient`
    SELECT id, id_area AS "idArea", dias_semana AS "diasSemana"
    FROM public.pase_libre
    WHERE UPPER(cod_alumno) = ${codAlumno.toUpperCase()}
      AND id_area = ${idArea}
      AND id_tipo_servicio = ${idTipoServicio}
    LIMIT 1
  `;
  if (!row) return null;
  const dias = row.diasSemana ? String(row.diasSemana) : null;
  if (!aplicaEnFecha(dias, fechaProg)) return null;
  return { id: toNum(row.id), idArea: toNum(row.idArea), diasSemana: dias };
}

async function mensajePLEnOtraArea(
  codAlumno: string,
  prog: ProgInfo,
  sqlClient: SqlLike,
): Promise<string | null> {
  const rows = await sqlClient`
    SELECT p.dias_semana AS "diasSemana", a.area
    FROM public.pase_libre p
    JOIN public.area_recepcion a ON a.id = p.id_area
    WHERE UPPER(p.cod_alumno) = ${codAlumno.toUpperCase()}
      AND p.id_tipo_servicio = ${prog.idTipoServicio}
  `;
  const areas = [
    ...new Set(
      rows
        .filter((r) => aplicaEnFecha(r.diasSemana ? String(r.diasSemana) : null, prog.fechaProgramacion))
        .map((r) => String(r.area)),
    ),
  ];
  if (areas.length === 0) return null;
  const sufijo = areas.length > 1 ? 'por una de esas áreas' : 'por esa área';
  return `El alumno tiene Pase Libre para ${prog.tipoServicioNombre} en ${areas.join(', ')}. Debe ingresar ${sufijo}.`;
}

async function buscarPaseLibreParaOpcional(
  codAlumno: string,
  idAreaActual: number,
  prog: ProgInfo,
  sqlClient: SqlLike,
): Promise<{ idArea: number } | null> {
  const exact = await resolverPaseLibreVigente(
    codAlumno,
    idAreaActual,
    prog.idTipoServicio,
    prog.fechaProgramacion,
    sqlClient,
  );
  if (exact) return { idArea: exact.idArea };

  const [alt] = await sqlClient`
    SELECT id_area AS "idArea", dias_semana AS "diasSemana"
    FROM public.pase_libre
    WHERE UPPER(cod_alumno) = ${codAlumno.toUpperCase()}
      AND id_tipo_servicio = ${prog.idTipoServicio}
    LIMIT 1
  `;
  if (!alt) return null;
  return aplicaEnFecha(alt.diasSemana ? String(alt.diasSemana) : null, prog.fechaProgramacion)
    ? { idArea: toNum(alt.idArea) }
    : null;
}

async function gestionPaseLibre(
  alumno: AlumnoJoined,
  prog: ProgInfo,
  idArea: number,
  targetEstadoId: number,
  sqlClient: SqlLike,
): Promise<IngresoResponseDto> {
  const alumnoResp = toAlumnoResponse(alumno, 1);
  const [plRow] = await sqlClient`
    SELECT id, dias_semana AS "diasSemana"
    FROM public.pase_libre
    WHERE UPPER(cod_alumno) = ${alumno.codAlumno.toUpperCase()}
      AND id_area = ${idArea}
      AND id_tipo_servicio = ${prog.idTipoServicio}
    LIMIT 1
  `;
  if (!plRow) {
    const msg =
      (await mensajePLEnOtraArea(alumno.codAlumno, prog, sqlClient)) ??
      'No tiene pase libre para este servicio.';
    return { mensaje: msg, ticket_alumno: {}, codigo_ingreso: 0, alumno: alumnoResp };
  }

  const dias = plRow.diasSemana ? String(plRow.diasSemana) : null;
  if (!aplicaEnFecha(dias, prog.fechaProgramacion)) {
    return {
      mensaje: `El pase libre no aplica para el día ${toDiaAbreviatura(prog.fechaProgramacion)}.`,
      ticket_alumno: {},
      codigo_ingreso: 0,
      alumno: alumnoResp,
    };
  }

  const turno = await primerTurnoDisponible(prog.id, idArea, sqlClient);
  const nowLima = toLimaParts().pgTimestamp;

  if (targetEstadoId === ESTADO_PL_CONSUMIDO) {
    const existing = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, sqlClient);
    let ticketId: number;
    if (!existing) {
      const [inserted] = await sqlClient`
        INSERT INTO public.ticket_alumno (
          fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
        ) VALUES (
          ${nowLima}::timestamp, 'PRESENCIAL', ${alumno.id}, ${prog.id}, ${idArea}, ${ESTADO_PL_CONSUMIDO}, ${turno.id}
        )
        RETURNING id
      `;
      ticketId = toNum(inserted.id);
    } else {
      ticketId = existing.id;
      await sqlClient`
        UPDATE public.ticket_alumno
        SET id_area = ${idArea}, id_turno_programado = ${turno.id}, modalidad = 'PRESENCIAL', id_estado = ${ESTADO_PL_CONSUMIDO}
        WHERE id = ${ticketId}
      `;
    }

    await guardarHistorial(ticketId, ESTADO_PL_CONSUMIDO, idArea, sqlClient);
    await registrarIngresoUnitario(prog.id, idArea, turno.numero, false, sqlClient);
    await sqlClient`
      UPDATE public.programacion_servicio
      SET raciones_dispon_libre = GREATEST(COALESCE(raciones_dispon_libre, 0) - 1, 0)
      WHERE id = ${prog.id}
    `;
    const refreshed = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, sqlClient);
    return {
      mensaje: 'Ingreso permitido.',
      ticket_alumno: formatTicketSummary(refreshed),
      codigo_ingreso: 3,
      alumno: alumnoResp,
    };
  }

  if (targetEstadoId === ESTADO_PL_DOBLETEADO) {
    const existing = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, sqlClient);
    if (!existing) {
      throw new NotFoundError('Ticket no encontrado');
    }
    if (existing.idEstado === ESTADO_PL_DOBLETEADO) {
      const info = ` (Área ${existing.areaNombre} - Turno ${existing.turnoNumero})`;
      const hora = await horaUltimoHistorial(existing.id, sqlClient);
      return {
        mensaje: `Límite alcanzado: el Pase Libre permite máximo 2 consumos.${info}${hora}`,
        ticket_alumno: formatTicketSummary(existing),
        codigo_ingreso: 0,
        alumno: alumnoResp,
      };
    }

    await sqlClient`
      UPDATE public.ticket_alumno
      SET id_area = ${idArea}, id_turno_programado = ${turno.id}, id_estado = ${ESTADO_PL_DOBLETEADO}, modalidad = 'PRESENCIAL'
      WHERE id = ${existing.id}
    `;
    await guardarHistorial(existing.id, ESTADO_PL_DOBLETEADO, idArea, sqlClient);
    await registrarIngresoUnitario(prog.id, idArea, turno.numero, false, sqlClient);
    const refreshed = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, sqlClient);
    return {
      mensaje: 'Ingreso permitido.',
      ticket_alumno: formatTicketSummary(refreshed),
      codigo_ingreso: 2,
      alumno: alumnoResp,
    };
  }

  return {
    mensaje: 'Ocurrió un error al procesar el estado.',
    ticket_alumno: {},
    codigo_ingreso: 0,
    alumno: alumnoResp,
  };
}

async function consumeTicketAndRecord(
  ticket: TicketJoined,
  newEstadoId: number,
  targetAreaId: number,
  idProgramacion: number,
  bypassOpcional: boolean,
  sqlClient: SqlLike,
): Promise<TicketJoined | null> {
  await sqlClient`
    UPDATE public.ticket_alumno
    SET id_area = ${targetAreaId}, id_estado = ${newEstadoId}
    WHERE id = ${ticket.id}
  `;
  await guardarHistorial(ticket.id, newEstadoId, targetAreaId, sqlClient);
  if (bypassOpcional) {
    await registrarIngresoUnitario(idProgramacion, targetAreaId, ticket.turnoNumero, true, sqlClient);
  } else {
    await reducirRaciones(idProgramacion, targetAreaId, ticket.turnoNumero, sqlClient);
  }
  return fetchTicketByProgAndAlumno(idProgramacion, ticket.idAlumno, null, sqlClient);
}

export async function procesarIngresoAlumno(
  request: IngresoAlumnoInput,
  outerSql?: SqlLike,
): Promise<IngresoResponseDto> {
  const run = async (tx: SqlLike): Promise<IngresoResponseDto> => {
    const prog = await fetchProgById(request.idProgramacion, tx);
    const [areaRow] = await tx`
      SELECT id, area FROM public.area_recepcion WHERE id = ${request.idArea} LIMIT 1
    `;
    if (!areaRow) {
      throw new NotFoundError('Área no encontrada');
    }

    const cupoReal = await sumCupoRealPorArea(prog.id, request.idArea, tx);
    if (cupoReal <= 0) {
      return {
        mensaje: 'Área bloqueada. El área no tiene raciones disponibles para este servicio.',
        ticket_alumno: null,
        codigo_ingreso: 0,
        alumno: emptyAlumnoResponse(1),
      };
    }

    const alumno = await fetchAlumnoByCodigo(request.codigoAlumno, tx);
    if (!alumno) {
      return {
        mensaje: 'Alumno no encontrado',
        ticket_alumno: null,
        codigo_ingreso: 0,
        alumno: emptyAlumnoResponse(1),
      };
    }

    const ticketOpt = await fetchTicketByProgAndAlumno(prog.id, alumno.id, request.idArea, tx);
    const ticketDelDia = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, tx);

    let alumnoResp: AlumnoResponseDto;
    if (ticketOpt) {
      alumnoResp = toAlumnoResponse(alumno, ticketOpt.turnoNumero);
      if (!request.permitirSinTicket && ticketOpt.turnoNumero > request.turnoLimite) {
        return {
          mensaje: `Ingreso denegado: Pertenece al Área ${ticketOpt.areaNombre} - Turno ${ticketOpt.turnoNumero}`,
          ticket_alumno: formatTicketSummary(ticketOpt),
          codigo_ingreso: 0,
          alumno: alumnoResp,
        };
      }
    } else {
      if (ticketDelDia && ticketDelDia.idArea !== request.idArea && !request.permitirSinTicket) {
        return {
          mensaje: `Este ticket es del Área ${ticketDelDia.areaNombre}. El alumno debe presentarse en esa área, o marcar 'Permitir Opcional' para reasignar.`,
          ticket_alumno: formatTicketSummary(ticketDelDia),
          codigo_ingreso: 0,
          alumno: emptyAlumnoResponse(0),
        };
      }
      alumnoResp = toAlumnoResponse(alumno, 1);
    }

    const sancion = await resolveActiveSancion(alumno.codAlumno, tx);
    if (sancion) {
      return {
        mensaje: `Alumno sancionado hasta: ${sancion.fechaFinal}`,
        ticket_alumno: {},
        codigo_ingreso: 0,
        alumno: alumnoResp,
      };
    }

    const plVigente = await resolverPaseLibreVigente(
      alumno.codAlumno,
      request.idArea,
      prog.idTipoServicio,
      prog.fechaProgramacion,
      tx,
    );

    if (!request.permitirDobleteo && !request.permitirSinTicket) {
      if (ticketOpt) {
        if (ticketOpt.idEstado === ESTADO_SIN_CONSUMIR) {
          const updated = await consumeTicketAndRecord(ticketOpt, ESTADO_CONSUMIDO, request.idArea, prog.id, false, tx);
          return { mensaje: 'Ingreso Exitoso (Primer Consumo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 1, alumno: alumnoResp };
        }
        const info = ` (Área ${ticketOpt.areaNombre} - Turno ${ticketOpt.turnoNumero})`;
        const hora = await horaUltimoHistorial(ticketOpt.id, tx);
        const msg = ticketOpt.idEstado === ESTADO_TRIPLETEADO ? `Límite de consumos alcanzado${info}${hora}` : `Ya consumió su ración${info}${hora}`;
        return { mensaje: msg, ticket_alumno: formatTicketSummary(ticketOpt), codigo_ingreso: 0, alumno: alumnoResp };
      }
      if (plVigente) return gestionPaseLibre(alumno, prog, request.idArea, ESTADO_PL_CONSUMIDO, tx);
      const msgOtra = await mensajePLEnOtraArea(alumno.codAlumno, prog, tx);
      return {
        mensaje: msgOtra ?? 'Ingreso denegado: No tiene ticket válido.',
        ticket_alumno: null,
        codigo_ingreso: 0,
        alumno: alumnoResp,
      };
    }

    if (request.permitirDobleteo && !request.permitirSinTicket) {
      if (ticketOpt) {
        if (plVigente) return gestionPaseLibre(alumno, prog, request.idArea, ESTADO_PL_DOBLETEADO, tx);
        if (ticketOpt.idEstado === ESTADO_SIN_CONSUMIR) {
          const updated = await consumeTicketAndRecord(ticketOpt, ESTADO_CONSUMIDO, request.idArea, prog.id, false, tx);
          return { mensaje: 'Ingreso Exitoso (Primer Consumo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 1, alumno: alumnoResp };
        }
        if (ticketOpt.idEstado === ESTADO_CONSUMIDO || ticketOpt.idEstado === ESTADO_NO_REGISTRADO) {
          const updated = await consumeTicketAndRecord(ticketOpt, ESTADO_DOBLETEADO, request.idArea, prog.id, false, tx);
          return { mensaje: 'Ingreso Exitoso (Dobleteo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 2, alumno: alumnoResp };
        }
        const info = ` (Área ${ticketOpt.areaNombre} - Turno ${ticketOpt.turnoNumero})`;
        const hora = await horaUltimoHistorial(ticketOpt.id, tx);
        return { mensaje: `Límite de consumos alcanzado${info}${hora}`, ticket_alumno: formatTicketSummary(ticketOpt), codigo_ingreso: 0, alumno: alumnoResp };
      }
      if (plVigente) return gestionPaseLibre(alumno, prog, request.idArea, ESTADO_PL_CONSUMIDO, tx);
      const msgOtra = await mensajePLEnOtraArea(alumno.codAlumno, prog, tx);
      return {
        mensaje: msgOtra ?? 'Ingreso denegado: No tiene ticket válido.',
        ticket_alumno: null,
        codigo_ingreso: 0,
        alumno: alumnoResp,
      };
    }

    const turnoDisp = await primerTurnoDisponible(prog.id, request.idArea, tx);
    const nowLima = toLimaParts().pgTimestamp;

    if (request.permitirSinTicket && !request.permitirDobleteo) {
      if (ticketDelDia && ticketDelDia.idEstado !== ESTADO_SIN_CONSUMIR) {
        const info = ` (Área ${ticketDelDia.areaNombre} - Turno ${ticketDelDia.turnoNumero})`;
        const hora = await horaUltimoHistorial(ticketDelDia.id, tx);
        return { mensaje: `Ya consumió su ración${info}${hora}`, ticket_alumno: formatTicketSummary(ticketDelDia), codigo_ingreso: 0, alumno: alumnoResp };
      }
      if (plVigente) return gestionPaseLibre(alumno, prog, request.idArea, ESTADO_PL_CONSUMIDO, tx);
      const plAlt = await buscarPaseLibreParaOpcional(alumno.codAlumno, request.idArea, prog, tx);
      if (plAlt) return gestionPaseLibre(alumno, prog, plAlt.idArea, ESTADO_PL_CONSUMIDO, tx);

      if (ticketDelDia) {
        if (ticketDelDia.modalidad.toUpperCase() === 'VIRTUAL' && ticketDelDia.idEstado === ESTADO_SIN_CONSUMIR) {
          await tx`UPDATE public.ticket_alumno SET id_estado = ${ESTADO_NO_REGISTRADO} WHERE id = ${ticketDelDia.id}`;
          await guardarHistorial(ticketDelDia.id, ESTADO_NO_REGISTRADO, ticketDelDia.idArea, tx);
          const refreshed = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, tx);
          return {
            mensaje: 'Ticket virtual invalidado (No registrado). El alumno no consumió su ración virtual.',
            ticket_alumno: formatTicketSummary(refreshed),
            codigo_ingreso: 0,
            alumno: alumnoResp,
          };
        }
        const updated = await consumeTicketAndRecord(ticketDelDia, ESTADO_CONSUMIDO, request.idArea, prog.id, true, tx);
        return { mensaje: 'Ingreso Exitoso (Primer Consumo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 1, alumno: alumnoResp };
      }

      const [nuevo] = await tx`
        INSERT INTO public.ticket_alumno (
          fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
        ) VALUES (
          ${nowLima}::timestamp, 'PRESENCIAL', ${alumno.id}, ${prog.id}, ${request.idArea}, ${ESTADO_NO_REGISTRADO}, ${turnoDisp.id}
        )
        RETURNING id
      `;
      await guardarHistorial(toNum(nuevo.id), ESTADO_NO_REGISTRADO, request.idArea, tx);
      await registrarIngresoUnitario(prog.id, request.idArea, turnoDisp.numero, true, tx);
      const created = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, tx);
      return { mensaje: 'Ingreso permitido (Opcional).', ticket_alumno: formatTicketSummary(created), codigo_ingreso: 4, alumno: alumnoResp };
    }

    if (plVigente) {
      const estadoTarget = ticketDelDia && ticketDelDia.idEstado !== ESTADO_SIN_CONSUMIR ? ESTADO_PL_DOBLETEADO : ESTADO_PL_CONSUMIDO;
      return gestionPaseLibre(alumno, prog, request.idArea, estadoTarget, tx);
    }
    const plAlt = await buscarPaseLibreParaOpcional(alumno.codAlumno, request.idArea, prog, tx);
    if (plAlt) {
      const estadoTarget = ticketDelDia && ticketDelDia.idEstado !== ESTADO_SIN_CONSUMIR ? ESTADO_PL_DOBLETEADO : ESTADO_PL_CONSUMIDO;
      return gestionPaseLibre(alumno, prog, plAlt.idArea, estadoTarget, tx);
    }

    if (ticketDelDia) {
      if (ticketDelDia.idEstado === ESTADO_SIN_CONSUMIR) {
        const updated = await consumeTicketAndRecord(ticketDelDia, ESTADO_CONSUMIDO, request.idArea, prog.id, true, tx);
        return { mensaje: 'Ingreso Exitoso (Primer Consumo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 1, alumno: alumnoResp };
      }
      if (ticketDelDia.idEstado === ESTADO_CONSUMIDO || ticketDelDia.idEstado === ESTADO_NO_REGISTRADO) {
        const updated = await consumeTicketAndRecord(ticketDelDia, ESTADO_DOBLETEADO, request.idArea, prog.id, true, tx);
        return { mensaje: 'Ingreso Exitoso (Dobleteo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 2, alumno: alumnoResp };
      }
      if (ticketDelDia.idEstado === ESTADO_DOBLETEADO) {
        const updated = await consumeTicketAndRecord(ticketDelDia, ESTADO_TRIPLETEADO, request.idArea, prog.id, true, tx);
        return { mensaje: 'Ingreso Exitoso (Tripleteo)', ticket_alumno: formatTicketSummary(updated), codigo_ingreso: 5, alumno: alumnoResp };
      }
      const info = ` (Área ${ticketDelDia.areaNombre} - Turno ${ticketDelDia.turnoNumero})`;
      const hora = await horaUltimoHistorial(ticketDelDia.id, tx);
      return { mensaje: `Límite de consumos alcanzado${info}${hora}`, ticket_alumno: formatTicketSummary(ticketDelDia), codigo_ingreso: 0, alumno: alumnoResp };
    }

    const [nuevo] = await tx`
      INSERT INTO public.ticket_alumno (
        fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
      ) VALUES (
        ${nowLima}::timestamp, 'PRESENCIAL', ${alumno.id}, ${prog.id}, ${request.idArea}, ${ESTADO_CONSUMIDO}, ${turnoDisp.id}
      )
      RETURNING id
    `;
    await guardarHistorial(toNum(nuevo.id), ESTADO_CONSUMIDO, request.idArea, tx);
    await registrarIngresoUnitario(prog.id, request.idArea, turnoDisp.numero, true, tx);
    const created = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, tx);
    return { mensaje: 'Ingreso permitido (Opcional).', ticket_alumno: formatTicketSummary(created), codigo_ingreso: 4, alumno: alumnoResp };
  };

  return outerSql ? run(outerSql) : getSql().begin(run);
}

async function validarHorarioEmisionPresencial(idTipoServicio: number, sqlClient: SqlLike): Promise<void> {
  const [cfg] = await sqlClient`
    SELECT hora_inicio_emision::text AS "horaInicio", hora_fin_emision::text AS "horaFin", activo
    FROM public.config_emision_ticket
    WHERE id_tipo_servicio = ${idTipoServicio} AND UPPER(modalidad) = 'PRESENCIAL'
    LIMIT 1
  `;
  if (!cfg) {
    throw new NotFoundError('No hay configuración de emisión presencial para este servicio');
  }
  if (!cfg.activo) {
    throw new HorarioEmisionError('La emisión presencial está desactivada para este servicio');
  }

  const ahoraSecs = timeToSeconds(toLimaParts().time) ?? 0;
  const startNorm = normalizeTimeString(String(cfg.horaInicio)) ?? '00:00:00';
  const endNorm = normalizeTimeString(String(cfg.horaFin)) ?? '23:59:59';
  const startSecs = timeToSeconds(startNorm) ?? 0;
  const endSecs = timeToSeconds(endNorm) ?? 86399;

  if (ahoraSecs < startSecs || ahoraSecs > endSecs) {
    throw new HorarioEmisionError(
      `Fuera del horario de emisión presencial (${startNorm.slice(0, 5)} - ${endNorm.slice(0, 5)})`,
    );
  }
}

export async function buildUpdateMessage(
  idProgramacion: number,
  idTipoServicio: number,
  racionesPresencial: number,
  sqlClient: SqlLike = getSql(),
): Promise<UpdateMessageDto> {
  const [turnosCountRow] = await sqlClient`
    SELECT COUNT(*)::int AS total FROM public.turno WHERE id_tipo_servicio = ${idTipoServicio}
  `;
  const numTurnos = toNum(turnosCountRow?.total, 0);
  if (numTurnos === 0) {
    throw new AppError(400, 'No hay turnos disponibles para el tipo de servicio');
  }

  const [areasCountRow] = await sqlClient`SELECT COUNT(*)::int AS total FROM public.area_recepcion`;
  const areasCount = toNum(areasCountRow?.total, 0);

  const raciones = await sqlClient`
    SELECT r.id_area AS "idArea", r.cant_registro_presencial AS "cantRegPres", tp.numero AS "turnoNum"
    FROM public.racion r
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion}
    ORDER BY r.id_area ASC, tp.numero ASC, r.id ASC
  `;

  const numRacionesPresenciales =
    areasCount * numTurnos > 0 ? Math.trunc(racionesPresencial / (areasCount * numTurnos)) : 0;

  const cantidadAreas: number[][] = [];
  const turnoAreas: number[] = [];

  for (let i = 1; i <= areasCount; i++) {
    const racionesArea = raciones.filter((r) => toNum(r.idArea) === i);
    const disponList: number[] = [];
    let pointer = 1;
    for (const r of racionesArea) {
      const regP = toNum(r.cantRegPres, 0);
      if (regP === 0) pointer++;
      disponList.push(numRacionesPresenciales - regP);
    }
    cantidadAreas.push(disponList);
    turnoAreas.push(pointer);
  }

  return { cantidadAreas, turnoAreas };
}

export async function procesarTicket(
  ticketRequest: CreacionTicketInput,
  options: { omitirValidacionHorario?: boolean } = {},
  outerSql?: SqlLike,
): Promise<ProcesarTicketResult> {
  const run = async (tx: SqlLike): Promise<ProcesarTicketResult> => {
    const fechaActual = ticketRequest.fecha?.trim() || todayLima();
    const alumno = await fetchAlumnoByCodigo(ticketRequest.codigo, tx);
    if (!alumno) {
      throw new AlumnoNoEncontradoError('El alumno no fue encontrado');
    }

    const [progRow] = await tx`
      SELECT
        ps.id,
        ps.id_tipo_servicio AS "idTipoServicio",
        ts.nombre AS "tipoServicioNombre",
        TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
        ps.raciones_presencial AS "racionesPresencial",
        ps.raciones_dispon_libre AS "racionesDisponLibre"
      FROM public.programacion_servicio ps
      JOIN public.tipo_servicio ts ON ts.id = ps.id_tipo_servicio
      WHERE ps.fecha_programacion = ${fechaActual}::date
        AND ps.id_tipo_servicio = ${ticketRequest.servicioId}
      LIMIT 1
    `;
    if (!progRow) {
      throw new NotFoundError('Programación no encontrada');
    }
    const prog: ProgInfo = {
      id: toNum(progRow.id),
      idTipoServicio: toNum(progRow.idTipoServicio),
      tipoServicioNombre: String(progRow.tipoServicioNombre),
      fechaProgramacion: String(progRow.fechaProgramacion),
      racionesPresencial: toNum(progRow.racionesPresencial),
      racionesDisponLibre: toNum(progRow.racionesDisponLibre),
    };

    const [areaRow] = await tx`
      SELECT id, area FROM public.area_recepcion WHERE id = ${ticketRequest.area} LIMIT 1
    `;
    if (!areaRow) {
      throw new NotFoundError('Área no encontrada');
    }

    if (!options.omitirValidacionHorario) {
      await validarHorarioEmisionPresencial(prog.idTipoServicio, tx);
    }

    const sancion = await resolveActiveSancion(alumno.codAlumno, tx);
    if (sancion) {
      throw new AlumnoSancionadoError('Este alumno se encuentra sancionado', sancion.descripcion);
    }

    const [virtualPend] = await tx`
      SELECT 1
      FROM public.ticket_alumno t
      JOIN public.programacion_servicio ps ON ps.id = t.id_programacion
      WHERE t.id_alumno = ${alumno.id}
        AND UPPER(t.modalidad) = 'VIRTUAL'
        AND t.id_estado = 1
        AND ps.fecha_programacion = ${fechaActual}::date
      LIMIT 1
    `;
    if (virtualPend) {
      throw new TicketVirtualPendienteError(
        'El alumno tiene un ticket virtual pendiente de consumir. Debe presentarse al comedor antes de inscribirse nuevamente.',
      );
    }

    const [plRow] = await tx`
      SELECT dias_semana AS "diasSemana"
      FROM public.pase_libre
      WHERE UPPER(cod_alumno) = ${alumno.codAlumno.toUpperCase()}
        AND id_tipo_servicio = ${prog.idTipoServicio}
      LIMIT 1
    `;
    if (plRow && aplicaEnFecha(plRow.diasSemana ? String(plRow.diasSemana) : null, fechaActual)) {
      throw new BadRequestError('Este alumno tiene Pase Libre para este servicio. No requiere ticket.');
    }

    const existingTicket = await fetchTicketByProgAndAlumno(prog.id, alumno.id, null, tx);
    if (existingTicket) {
      throw new TicketAlreadyExistsError(
        `Este alumno ya tiene un ticket para esta programación, Área ${existingTicket.areaNombre}, Turno ${existingTicket.turnoNumero}.`,
      );
    }

    const racionesArea = await tx`
      SELECT
        r.id, r.id_turno_programado AS "idTurno", tp.numero AS "turnoNum",
        r.cant_recepcion AS "cantRecep", r.cant_programado AS "cantProg", r.cant_pase_libre AS "cantPL"
      FROM public.racion r
      JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
      WHERE r.id_programacion = ${prog.id} AND r.id_area = ${ticketRequest.area}
      ORDER BY tp.numero ASC, r.id ASC
    `;
    const sumRecep = racionesArea.reduce((a, r) => a + toNum(r.cantRecep), 0);
    const sumProg = racionesArea.reduce((a, r) => a + toNum(r.cantProg), 0);
    const sumPL = racionesArea.reduce((a, r) => a + toNum(r.cantPL), 0);
    if (sumRecep >= sumProg + sumPL) {
      throw new BadRequestError('No hay raciones disponibles en esta área. El servicio está agotado.');
    }

    let turnoTicketId: number | null = null;
    let turnoTicketNum: number | null = null;

    if (ticketRequest.turnoVal === null || ticketRequest.turnoVal === undefined) {
      for (const r of racionesArea) {
        const updated = await tx`
          UPDATE public.racion
          SET cant_registro_presencial = cant_registro_presencial - 1
          WHERE id_programacion = ${prog.id}
            AND id_area = ${ticketRequest.area}
            AND id_turno_programado = ${toNum(r.idTurno)}
            AND cant_registro_presencial > 0
          RETURNING id_turno_programado AS "idTurno"
        `;
        if (updated.length > 0) {
          turnoTicketId = toNum(r.idTurno);
          turnoTicketNum = toNum(r.turnoNum);
          break;
        }
      }
      if (turnoTicketId === null) {
        const fallback = await tx`
          UPDATE public.racion
          SET cant_registro_presencial = cant_registro_presencial - 1
          WHERE id = (
            SELECT id FROM public.racion
            WHERE id_programacion = ${prog.id}
              AND id_area = ${ticketRequest.area}
              AND cant_registro_presencial > 0
            ORDER BY id_turno_programado ASC
            LIMIT 1
          )
          RETURNING id_turno_programado AS "idTurno"
        `;
        if (fallback.length === 0) {
          throw new BadRequestError('No hay cupos presenciales disponibles en el área.');
        }
        turnoTicketId = toNum(fallback[0].idTurno);
        turnoTicketNum = racionesArea[0] ? toNum(racionesArea[0].turnoNum) : 1;
      }
    } else {
      const target = racionesArea.find((r) => toNum(r.turnoNum) === ticketRequest.turnoVal);
      if (!target) {
        throw new NotFoundError('Turno solicitado no encontrado');
      }
      const updated = await tx`
        UPDATE public.racion
        SET cant_registro_presencial = cant_registro_presencial - 1
        WHERE id_programacion = ${prog.id}
          AND id_area = ${ticketRequest.area}
          AND id_turno_programado = ${toNum(target.idTurno)}
          AND cant_registro_presencial > 0
        RETURNING id
      `;
      if (updated.length === 0) {
        throw new BadRequestError('Sin cupos presenciales en el turno solicitado.');
      }
      turnoTicketId = toNum(target.idTurno);
      turnoTicketNum = toNum(target.turnoNum);
    }

    const estadoId = ticketRequest.ingresoAutomatico ? ESTADO_CONSUMIDO : ESTADO_SIN_CONSUMIR;
    const nowLima = toLimaParts().pgTimestamp;

    let nuevoTicketId: number;
    try {
      const [inserted] = await tx`
        INSERT INTO public.ticket_alumno (
          fecha_generacion, modalidad, id_alumno, id_programacion, id_area, id_estado, id_turno_programado
        ) VALUES (
          ${nowLima}::timestamp, 'PRESENCIAL', ${alumno.id}, ${prog.id}, ${ticketRequest.area}, ${estadoId}, ${turnoTicketId}
        )
        RETURNING id
      `;
      nuevoTicketId = toNum(inserted.id);
    } catch (err: unknown) {
      if (getPgErrorCode(err) === '23505') {
        throw new TicketAlreadyExistsError('Este alumno ya tiene un ticket para esta programación.');
      }
      throw err;
    }

    await guardarHistorial(nuevoTicketId, estadoId, ticketRequest.area, tx);

    if (ticketRequest.ingresoAutomatico) {
      await reducirRaciones(prog.id, ticketRequest.area, turnoTicketNum ?? 1, tx);
    }

    const updatemessage = await buildUpdateMessage(
      prog.id,
      prog.idTipoServicio,
      prog.racionesPresencial,
      tx,
    );

    return {
      alumnoResponse: toAlumnoResponse(alumno, 1, nuevoTicketId),
      updatemessage,
      programacionId: prog.id,
      servicioId: prog.idTipoServicio,
      fechaProgramacion: prog.fechaProgramacion,
    };
  };

  return outerSql ? run(outerSql) : getSql().begin(run);
}

export async function deshacerInscripcion(idTicket: number): Promise<{
  idProgramacion: number;
  idTipoServicio: number;
  fechaProgramacion: string;
}> {
  return getSql().begin(async (tx) => {
    const [ticket] = await tx`
      SELECT
        t.id,
        t.id_programacion AS "idProgramacion",
        t.id_area AS "idArea",
        t.id_turno_programado AS "idTurnoProgramado",
        TO_CHAR(t.fecha_generacion, 'YYYY-MM-DD') AS "fechaGenDate",
        ps.id_tipo_servicio AS "idTipoServicio",
        TO_CHAR(ps.fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion"
      FROM public.ticket_alumno t
      JOIN public.programacion_servicio ps ON ps.id = t.id_programacion
      WHERE t.id = ${idTicket}
      LIMIT 1
    `;
    if (!ticket) {
      throw new NotFoundError('Ticket no encontrado');
    }

    const hoy = todayLima();
    if (String(ticket.fechaGenDate) !== hoy) {
      throw new BadRequestError('Solo se puede deshacer tickets creados hoy');
    }

    await tx`
      UPDATE public.racion
      SET cant_registro_presencial = cant_registro_presencial + 1
      WHERE id_programacion = ${toNum(ticket.idProgramacion)}
        AND id_area = ${toNum(ticket.idArea)}
        AND id_turno_programado = ${toNum(ticket.idTurnoProgramado)}
    `;
    await tx`DELETE FROM public.historial_ticket WHERE id_ticket = ${idTicket}`;
    await tx`DELETE FROM public.ticket_alumno WHERE id = ${idTicket}`;

    return {
      idProgramacion: toNum(ticket.idProgramacion),
      idTipoServicio: toNum(ticket.idTipoServicio),
      fechaProgramacion: String(ticket.fechaProgramacion),
    };
  });
}

export async function primerMensaje(
  servicioId: number,
  fecha?: string | null,
  sqlClient: SqlLike = getSql(),
): Promise<UpdateMessageDto> {
  const fechaBusqueda = fecha?.trim() || todayLima();
  const [prog] = await sqlClient`
    SELECT id, raciones_presencial AS "racionesPresencial"
    FROM public.programacion_servicio
    WHERE fecha_programacion = ${fechaBusqueda}::date
      AND id_tipo_servicio = ${servicioId}
    LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }
  return buildUpdateMessage(toNum(prog.id), servicioId, toNum(prog.racionesPresencial), sqlClient);
}

export async function obtenerUltimosTickets(
  servicioId: number,
  fecha?: string | null,
  sqlClient: SqlLike = getSql(),
): Promise<UltimoTicketDto[]> {
  const fechaBusqueda = fecha?.trim() || todayLima();
  const rows = await sqlClient`
    SELECT
      t.id AS "ticketId",
      a.cod_alumno AS "codAlumno",
      CONCAT(a.nombre, ' ', a.apellido) AS "nombreCompleto",
      ar.area AS area,
      tp.numero AS turno,
      TO_CHAR(t.fecha_generacion, 'HH24:MI:SS') AS "horaRegistro"
    FROM public.ticket_alumno t
    INNER JOIN public.alumno a ON t.id_alumno = a.id
    INNER JOIN public.area_recepcion ar ON t.id_area = ar.id
    INNER JOIN public.turno_programado tp ON t.id_turno_programado = tp.id
    INNER JOIN public.programacion_servicio ps ON t.id_programacion = ps.id
    WHERE ps.id_tipo_servicio = ${servicioId}
      AND ps.fecha_programacion = ${fechaBusqueda}::date
    ORDER BY t.fecha_generacion DESC
    LIMIT 10
  `;
  return rows.map((r) => ({
    ticketId: toNum(r.ticketId),
    codAlumno: String(r.codAlumno),
    nombreCompleto: String(r.nombreCompleto),
    area: String(r.area),
    turno: toNum(r.turno),
    horaRegistro: String(r.horaRegistro),
  }));
}
