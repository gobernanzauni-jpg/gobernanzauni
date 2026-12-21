import type { Sql, TransactionSql } from 'postgres';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, NotFoundError } from '../../db/errors.js';
import { todayLima } from '../../lib/time.js';

export interface TotalizadorTurnoResponse {
  turnoNumero: number;
  consumidas: number;
  faltantes: number;
  total: number;
  disponibles: number;
}

export interface TotalizadorAreaResponse {
  nombre: string;
  consumidas: number;
  faltantes: number;
  total: number;
  turnos: TotalizadorTurnoResponse[];
  countDobleteado: number;
  countTripleteo: number;
  countOpcional: number;
}

export interface RacionesAreaDTO {
  idArea: number;
  nombreArea: string;
  racionesProgramadas: number;
  consumido: number;
}

export interface TotalizadorWSResponse {
  totalesAreas: TotalizadorAreaResponse[];
  totalRaciones: number;
  totalDisponible: number;
  totalProgramado: number;
  racionesPorArea: RacionesAreaDTO[];
}

export type SqlLike = Sql | TransactionSql;

export async function obtenerPasesManualles(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [row] = await sqlClient`
    SELECT cantidad
    FROM public.pase_manual_state
    WHERE id_programacion = ${idProgramacion} AND id_area = ${idArea}
    LIMIT 1
  `;
  return toNum(row?.cantidad, 0);
}

export async function incrementarPaseManual(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [row] = await sqlClient`
    INSERT INTO public.pase_manual_state (id_programacion, id_area, cantidad, updated_at)
    VALUES (${idProgramacion}, ${idArea}, 1, now())
    ON CONFLICT (id_programacion, id_area)
    DO UPDATE SET cantidad = public.pase_manual_state.cantidad + 1, updated_at = now()
    RETURNING cantidad
  `;
  return toNum(row?.cantidad, 0);
}

export async function decrementarPaseManual(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [row] = await sqlClient`
    INSERT INTO public.pase_manual_state (id_programacion, id_area, cantidad, updated_at)
    VALUES (${idProgramacion}, ${idArea}, 0, now())
    ON CONFLICT (id_programacion, id_area)
    DO UPDATE SET cantidad = GREATEST(0, public.pase_manual_state.cantidad - 1), updated_at = now()
    RETURNING cantidad
  `;
  return toNum(row?.cantidad, 0);
}

export async function sumTotalConPLPorArea(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [row] = await sqlClient`
    SELECT COALESCE(SUM(cant_programado + cant_pase_libre), 0)::int AS total
    FROM public.racion
    WHERE id_programacion = ${idProgramacion} AND id_area = ${idArea}
  `;
  return toNum(row?.total, 0);
}

export async function sumRecepcionPorArea(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [row] = await sqlClient`
    SELECT COALESCE(SUM(cant_recepcion), 0)::int AS total
    FROM public.racion
    WHERE id_programacion = ${idProgramacion} AND id_area = ${idArea}
  `;
  return toNum(row?.total, 0);
}

export async function sumCupoRealPorArea(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [row] = await sqlClient`
    SELECT COALESCE(SUM(GREATEST(0, cant_programado + cant_pase_libre - cant_recepcion)), 0)::int AS total
    FROM public.racion
    WHERE id_programacion = ${idProgramacion} AND id_area = ${idArea}
  `;
  return toNum(row?.total, 0);
}

export async function calcularConsumoRealArea(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [consumidas, pasesManuales] = await Promise.all([
    sumRecepcionPorArea(idProgramacion, idArea, sqlClient),
    obtenerPasesManualles(idProgramacion, idArea, sqlClient),
  ]);
  return consumidas + pasesManuales;
}

export async function calcularFaltantesArea(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<number> {
  const [totalRealArea, consumoReal] = await Promise.all([
    sumTotalConPLPorArea(idProgramacion, idArea, sqlClient),
    calcularConsumoRealArea(idProgramacion, idArea, sqlClient),
  ]);
  return Math.max(0, totalRealArea - consumoReal);
}

export async function primerTurnoDisponible(
  idProgramacion: number,
  idArea: number,
  sqlClient: SqlLike = getSql(),
): Promise<{ id: number; numero: number; horaInicio: string; horaFin: string }> {
  const rows = await sqlClient`
    SELECT r.cant_programado, r.cant_pase_libre, r.cant_recepcion,
           tp.id AS tp_id, tp.numero, tp.hora_inicio, tp.hora_fin
    FROM public.racion r
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion} AND r.id_area = ${idArea}
    ORDER BY tp.numero ASC, r.id ASC
  `;
  if (rows.length === 0) {
    throw new NotFoundError('No se pudo encontrar raciones programadas.');
  }
  for (const r of rows) {
    if (toNum(r.cant_recepcion) < toNum(r.cant_programado) + toNum(r.cant_pase_libre)) {
      return {
        id: toNum(r.tp_id),
        numero: toNum(r.numero),
        horaInicio: String(r.hora_inicio),
        horaFin: String(r.hora_fin),
      };
    }
  }
  const [fallback] = await sqlClient`
    SELECT id, numero, hora_inicio, hora_fin
    FROM public.turno_programado
    WHERE id_programacion = ${idProgramacion} AND numero = 1
    LIMIT 1
  `;
  if (!fallback) {
    throw new NotFoundError('No se pudo devolver el primer turno disponible.');
  }
  return {
    id: toNum(fallback.id),
    numero: toNum(fallback.numero),
    horaInicio: String(fallback.hora_inicio),
    horaFin: String(fallback.hora_fin),
  };
}

export async function reducirRaciones(
  idProgramacion: number,
  idArea: number,
  turnoNumero: number,
  sqlClient: SqlLike,
): Promise<void> {
  const updatedExact = await sqlClient`
    UPDATE public.racion r
    SET cant_recepcion = r.cant_recepcion + 1
    FROM public.turno_programado tp
    WHERE r.id_turno_programado = tp.id
      AND r.id_programacion = ${idProgramacion}
      AND r.id_area = ${idArea}
      AND tp.numero = ${turnoNumero}
      AND r.cant_recepcion < (r.cant_programado + r.cant_pase_libre)
    RETURNING r.id
  `;
  if (updatedExact.length > 0) {
    return;
  }

  const updatedFirst = await sqlClient`
    UPDATE public.racion
    SET cant_recepcion = cant_recepcion + 1
    WHERE id = (
      SELECT id FROM public.racion
      WHERE id_programacion = ${idProgramacion}
        AND id_area = ${idArea}
        AND cant_recepcion < (cant_programado + cant_pase_libre)
      ORDER BY id_turno_programado
      LIMIT 1
    )
    RETURNING id
  `;
  if (updatedFirst.length === 0) {
    throw new BadRequestError('Área agotada. No quedan raciones disponibles.');
  }
}

export async function registrarIngresoUnitario(
  idProgramacion: number,
  idArea: number,
  turnoNumero: number,
  bypassOpcional: boolean,
  sqlClient: SqlLike,
): Promise<void> {
  if (bypassOpcional) {
    const updatedBypass = await sqlClient`
      UPDATE public.racion r
      SET cant_recepcion = r.cant_recepcion + 1
      FROM public.turno_programado tp
      WHERE r.id_turno_programado = tp.id
        AND r.id_programacion = ${idProgramacion}
        AND r.id_area = ${idArea}
        AND tp.numero = ${turnoNumero}
      RETURNING r.id
    `;
    if (updatedBypass.length > 0) {
      return;
    }
    const fallbackBypass = await sqlClient`
      UPDATE public.racion
      SET cant_recepcion = cant_recepcion + 1
      WHERE id = (
        SELECT id FROM public.racion
        WHERE id_programacion = ${idProgramacion} AND id_area = ${idArea}
        ORDER BY id_turno_programado
        LIMIT 1
      )
      RETURNING id
    `;
    if (fallbackBypass.length === 0) {
      throw new NotFoundError(`No se encontró racion programada para el área (turno ${turnoNumero})`);
    }
    return;
  }

  const updatedStrict = await sqlClient`
    UPDATE public.racion r
    SET cant_recepcion = r.cant_recepcion + 1
    FROM public.turno_programado tp
    WHERE r.id_turno_programado = tp.id
      AND r.id_programacion = ${idProgramacion}
      AND r.id_area = ${idArea}
      AND tp.numero = ${turnoNumero}
      AND r.cant_recepcion < (r.cant_programado + r.cant_pase_libre)
    RETURNING r.id
  `;
  if (updatedStrict.length > 0) {
    return;
  }

  const [dispRow] = await sqlClient`
    SELECT (r.cant_programado + r.cant_pase_libre - r.cant_recepcion)::int AS disp
    FROM public.racion r
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion}
      AND r.id_area = ${idArea}
      AND tp.numero = ${turnoNumero}
    LIMIT 1
  `;
  if (dispRow) {
    throw new BadRequestError(`Turno ${turnoNumero} agotado. No quedan raciones en ese turno del área.`);
  }

  const fallbackStrict = await sqlClient`
    UPDATE public.racion
    SET cant_recepcion = cant_recepcion + 1
    WHERE id = (
      SELECT id FROM public.racion
      WHERE id_programacion = ${idProgramacion}
        AND id_area = ${idArea}
        AND cant_recepcion < (cant_programado + cant_pase_libre)
      ORDER BY id_turno_programado
      LIMIT 1
    )
    RETURNING id
  `;
  if (fallbackStrict.length === 0) {
    throw new BadRequestError(`Área agotada. No quedan raciones disponibles (turno ${turnoNumero}).`);
  }
}

export async function totalizarAreas(
  idProgramacion: number,
  sqlClient: SqlLike = getSql(),
): Promise<TotalizadorAreaResponse[]> {
  const [prog] = await sqlClient`
    SELECT id FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }

  const areas = await sqlClient`
    SELECT DISTINCT a.id, a.area
    FROM public.area_recepcion a
    JOIN public.racion r ON r.id_area = a.id
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE tp.id_programacion = ${idProgramacion}
    ORDER BY a.id
  `;
  if (areas.length === 0) {
    return [];
  }

  const [racionesRows, paseManualRows, histCountsRows] = await Promise.all([
    sqlClient`
      SELECT r.id, r.id_area, r.cant_programado, r.cant_pase_libre, r.cant_recepcion,
             r.cant_registro_presencial, r.cant_registro_virtual, tp.numero AS turno_numero
      FROM public.racion r
      JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
      WHERE r.id_programacion = ${idProgramacion}
      ORDER BY r.id ASC
    `,
    sqlClient`
      SELECT id_area, cantidad
      FROM public.pase_manual_state
      WHERE id_programacion = ${idProgramacion}
    `,
    sqlClient`
      SELECT t.id_area, ht.id_estado, COUNT(DISTINCT ht.id_ticket)::int AS cnt
      FROM public.historial_ticket ht
      JOIN public.ticket_alumno t ON ht.id_ticket = t.id
      WHERE t.id_programacion = ${idProgramacion}
        AND ht.id_estado IN (3, 4, 6, 7)
      GROUP BY t.id_area, ht.id_estado
    `,
  ]);

  const pmMap = new Map<number, number>();
  for (const pm of paseManualRows) {
    pmMap.set(toNum(pm.id_area), toNum(pm.cantidad));
  }

  const histMap = new Map<string, number>();
  for (const hc of histCountsRows) {
    histMap.set(`${toNum(hc.id_area)}:${toNum(hc.id_estado)}`, toNum(hc.cnt));
  }

  const result: TotalizadorAreaResponse[] = [];
  for (const area of areas) {
    const idArea = toNum(area.id);
    const filasArea = racionesRows.filter((r) => toNum(r.id_area) === idArea);

    let totalProgramado = 0;
    let sumRecepcion = 0;
    const turnos: TotalizadorTurnoResponse[] = filasArea.map((r) => {
      const totalTurno = toNum(r.cant_programado) + toNum(r.cant_pase_libre);
      const consumidasTurno = toNum(r.cant_recepcion);
      const faltantesTurno = Math.max(0, totalTurno - consumidasTurno);
      const disponiblesTurno = toNum(r.cant_registro_presencial) + toNum(r.cant_registro_virtual);
      totalProgramado += totalTurno;
      sumRecepcion += consumidasTurno;
      return {
        turnoNumero: toNum(r.turno_numero),
        consumidas: consumidasTurno,
        faltantes: faltantesTurno,
        total: totalTurno,
        disponibles: disponiblesTurno,
      };
    });

    const pasesManuales = pmMap.get(idArea) ?? 0;
    const consumidas = sumRecepcion + pasesManuales;
    const faltantes = Math.max(0, totalProgramado - consumidas);
    const cntDobl = (histMap.get(`${idArea}:3`) ?? 0) + (histMap.get(`${idArea}:6`) ?? 0);
    const cntTrip = histMap.get(`${idArea}:7`) ?? 0;
    const cntOpc = histMap.get(`${idArea}:4`) ?? 0;

    result.push({
      nombre: String(area.area),
      consumidas,
      faltantes,
      total: totalProgramado,
      turnos,
      countDobleteado: cntDobl,
      countTripleteo: cntTrip,
      countOpcional: cntOpc,
    });
  }

  return result;
}

export async function actualizarTotalesWS(
  idProgramacion: number,
  sqlClient: SqlLike = getSql(),
): Promise<TotalizadorWSResponse> {
  const [prog] = await sqlClient`
    SELECT id, raciones_presencial, raciones_virtual, raciones_prog_libre
    FROM public.programacion_servicio
    WHERE id = ${idProgramacion}
    LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }

  const [totalesAreas, availRow, areaProjRows, pmRows] = await Promise.all([
    totalizarAreas(idProgramacion, sqlClient),
    sqlClient`
      SELECT COALESCE(SUM(cant_registro_presencial + cant_registro_virtual), 0)::int AS total
      FROM public.racion
      WHERE id_programacion = ${idProgramacion}
    `,
    sqlClient`
      SELECT r.id_area, ar.area AS nombre_area,
             (SUM(r.cant_programado) + COALESCE(SUM(r.cant_pase_libre), 0))::int AS raciones_programadas,
             COALESCE(SUM(r.cant_recepcion), 0)::int AS consumido_recep
      FROM public.racion r
      JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
      JOIN public.area_recepcion ar ON ar.id = r.id_area
      WHERE tp.id_programacion = ${idProgramacion}
      GROUP BY r.id_area, ar.area
      ORDER BY r.id_area
    `,
    sqlClient`
      SELECT id_area, cantidad
      FROM public.pase_manual_state
      WHERE id_programacion = ${idProgramacion}
    `,
  ]);

  const pmMap = new Map<number, number>();
  for (const pm of pmRows) {
    pmMap.set(toNum(pm.id_area), toNum(pm.cantidad));
  }

  const totalRaciones = totalesAreas.reduce((acc, a) => acc + a.consumidas, 0);
  const totalDisponible = toNum(availRow[0]?.total, 0);
  const totalProgramado =
    toNum(prog.raciones_presencial) + toNum(prog.raciones_virtual) + toNum(prog.raciones_prog_libre);

  const racionesPorArea: RacionesAreaDTO[] = areaProjRows.map((p) => {
    const idArea = toNum(p.id_area);
    return {
      idArea,
      nombreArea: String(p.nombre_area),
      racionesProgramadas: toNum(p.raciones_programadas),
      consumido: toNum(p.consumido_recep) + (pmMap.get(idArea) ?? 0),
    };
  });

  return {
    totalesAreas,
    totalRaciones,
    totalDisponible,
    totalProgramado,
    racionesPorArea,
  };
}

export async function actualizarTotalesWSPorServicio(
  servicioId: number,
  fecha?: string,
  sqlClient: SqlLike = getSql(),
): Promise<TotalizadorWSResponse> {
  const fechaBusqueda = fecha || todayLima();
  const [prog] = await sqlClient`
    SELECT id FROM public.programacion_servicio
    WHERE fecha_programacion = ${fechaBusqueda}::date AND id_tipo_servicio = ${servicioId}
    LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError(`Programación no encontrada para el servicio ${servicioId}`);
  }
  return actualizarTotalesWS(toNum(prog.id), sqlClient);
}

export async function obtenerRacionesDisponInicio(idProgramacion: number, idArea: number) {
  const sqlClient = getSql();
  const [prog] = await sqlClient`
    SELECT id, raciones_presencial, raciones_virtual, raciones_prog_libre
    FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programacion no encontrada');
  }
  const [area] = await sqlClient`
    SELECT id FROM public.area_recepcion WHERE id = ${idArea} LIMIT 1
  `;
  if (!area) {
    throw new NotFoundError('Área no encontrada');
  }

  const raciones = await sqlClient`
    SELECT r.cant_programado, r.cant_pase_libre, r.cant_registro_presencial,
           r.cant_registro_virtual, r.cant_recepcion, tp.numero
    FROM public.racion r
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion} AND r.id_area = ${idArea}
    ORDER BY tp.numero ASC, r.id ASC
  `;
  if (raciones.length === 0) {
    throw new NotFoundError('No se pudo encontrar raciones programadas.');
  }

  const totalesAreas = await totalizarAreas(idProgramacion, sqlClient);
  const totalConsumidas = totalesAreas.reduce((acc, a) => acc + a.consumidas, 0);
  const totalProg =
    toNum(prog.raciones_presencial) + toNum(prog.raciones_virtual) + toNum(prog.raciones_prog_libre);

  let cantLibreProg = 0;
  let cantLibreDispon = 0;
  if (toNum(prog.raciones_prog_libre) > 0) {
    const [plRow] = await sqlClient`
      SELECT COALESCE(SUM(cant_pase_libre), 0)::int AS orig
      FROM public.racion
      WHERE id_area = ${idArea} AND id_programacion = ${idProgramacion}
    `;
    const [plConsRow] = await sqlClient`
      SELECT COUNT(*)::int AS consumidas
      FROM public.ticket_alumno
      WHERE id_programacion = ${idProgramacion} AND id_area = ${idArea} AND id_estado IN (5, 6)
    `;
    cantLibreProg = toNum(plRow?.orig, 0);
    cantLibreDispon = Math.max(0, cantLibreProg - toNum(plConsRow?.consumidas, 0));
  }

  return {
    listaNormalProg: raciones.map((r) => toNum(r.cant_programado) + toNum(r.cant_pase_libre)),
    listaNormalDispon: raciones.map(
      (r) => toNum(r.cant_registro_presencial) + toNum(r.cant_registro_virtual),
    ),
    listaNormalRecepcion: raciones.map((r) => toNum(r.cant_recepcion)),
    cantLibreProg,
    cantLibreDispon,
    totalesRaciones: [totalProg, totalConsumidas],
    totalesAreas,
  };
}

export async function obtenerRacionesDisponSimple(idProgramacion: number, idArea: number) {
  const sqlClient = getSql();
  const raciones = await sqlClient`
    SELECT r.cant_registro_presencial, r.cant_registro_virtual, r.cant_pase_libre
    FROM public.racion r
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE r.id_programacion = ${idProgramacion} AND r.id_area = ${idArea}
    ORDER BY tp.numero ASC, r.id ASC
  `;
  if (raciones.length === 0) {
    throw new NotFoundError('No se pudo encontrar raciones programadas.');
  }
  const cantLibreDispon = raciones.reduce((acc, r) => acc + toNum(r.cant_pase_libre), 0);
  return {
    listaNormalDispon: raciones.map(
      (r) => toNum(r.cant_registro_presencial) + toNum(r.cant_registro_virtual),
    ),
    cantLibreDispon,
  };
}

export async function verificarInvariantes(idProgramacion: number) {
  const sqlClient = getSql();
  const [prog] = await sqlClient`
    SELECT id FROM public.programacion_servicio WHERE id = ${idProgramacion} LIMIT 1
  `;
  if (!prog) {
    throw new NotFoundError('Programación no encontrada');
  }

  const areas = await sqlClient`
    SELECT DISTINCT a.id, a.area
    FROM public.area_recepcion a
    JOIN public.racion r ON r.id_area = a.id
    JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
    WHERE tp.id_programacion = ${idProgramacion}
    ORDER BY a.id
  `;

  const fallos: string[] = [];
  let totalServicio = 0;
  let consumidaServicio = 0;
  let disponibleServicio = 0;

  for (const area of areas) {
    const idArea = toNum(area.id);
    const areaNombre = String(area.area);
    const raciones = await sqlClient`
      SELECT r.cant_programado, r.cant_pase_libre, r.cant_recepcion, tp.numero
      FROM public.racion r
      JOIN public.turno_programado tp ON tp.id = r.id_turno_programado
      WHERE r.id_programacion = ${idProgramacion} AND r.id_area = ${idArea}
      ORDER BY r.id ASC
    `;

    let totalAreaTurnos = 0;
    let consumidaAreaTurnos = 0;
    let disponibleAreaTurnos = 0;

    for (const r of raciones) {
      const total = toNum(r.cant_programado) + toNum(r.cant_pase_libre);
      const consumida = toNum(r.cant_recepcion);
      const disponible = total - consumida;
      if (consumida + disponible !== total) {
        fallos.push(
          `Turno ${toNum(r.numero)} área ${areaNombre}: consumida(${consumida}) + disponible(${disponible}) != total(${total})`,
        );
      }
      totalAreaTurnos += total;
      consumidaAreaTurnos += consumida;
      disponibleAreaTurnos += disponible;
    }

    const [totalAreaQuery, consumidaAreaQuery] = await Promise.all([
      sumTotalConPLPorArea(idProgramacion, idArea, sqlClient),
      sumRecepcionPorArea(idProgramacion, idArea, sqlClient),
    ]);
    if (totalAreaQuery !== totalAreaTurnos) {
      fallos.push(`Área ${areaNombre}: total(query)=${totalAreaQuery} != Σ total(turnos)=${totalAreaTurnos}`);
    }
    if (consumidaAreaQuery !== consumidaAreaTurnos) {
      fallos.push(
        `Área ${areaNombre}: consumida(query)=${consumidaAreaQuery} != Σ consumida(turnos)=${consumidaAreaTurnos}`,
      );
    }

    totalServicio += totalAreaTurnos;
    consumidaServicio += consumidaAreaTurnos;
    disponibleServicio += disponibleAreaTurnos;
  }

  if (consumidaServicio + disponibleServicio !== totalServicio) {
    fallos.push(
      `Servicio: consumida(${consumidaServicio}) + disponible(${disponibleServicio}) != total(${totalServicio})`,
    );
  }

  return {
    idProgramacion,
    ok: fallos.length === 0,
    totalServicio,
    consumidaServicio,
    disponibleServicio,
    fallos,
  };
}
