import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import {
  autoSizeWorksheet,
  cellText,
  parseMultipartWorkbook,
  sendXlsxBuffer,
  styleDataRow,
  styleHeaderRow,
  workbookToBuffer,
} from '../../lib/excel.js';
import { todayLima, toLimaParts } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import {
  calcularDiasSemana,
  contarConDerechoPorAreas,
  obtenerAreasProgramadasNormales,
  redistribuirRacionesPorPL,
} from '../programacion/pl-redistribucion.js';

export const pasesLibresRoutes = new Hono();
pasesLibresRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

function formatIsoLocalDateTime(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  return s.includes('T') ? s.slice(0, 19) : s.replace(' ', 'T').slice(0, 19);
}

async function actualizarProgramacionesFuturasPorTipoServicio(idTipoServicio: number): Promise<number> {
  const sql = getSql();
  const hoy = todayLima();
  const futuras = await sql`
    SELECT id, TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion"
    FROM public.programacion_servicio
    WHERE id_tipo_servicio = ${idTipoServicio}
      AND fecha_programacion >= ${hoy}::date
  `;

  let actualizados = 0;
  for (const prog of futuras) {
    try {
      const progId = toNum(prog.id);
      const areas = await obtenerAreasProgramadasNormales(progId, sql);
      const conDerecho = await contarConDerechoPorAreas(
        idTipoServicio,
        areas.map((a) => a.id),
        String(prog.fechaProgramacion),
        sql,
      );
      await redistribuirRacionesPorPL(progId, conDerecho);
      actualizados++;
    } catch {
      // Skip silently so redistribution edge limits never block PL CRUD
    }
  }
  return actualizados;
}

pasesLibresRoutes.post('/asignar', async (c) => {
  const sql = getSql();
  const query = c.req.query();
  const body: Record<string, unknown> = await c.req
    .json<Record<string, unknown>>()
    .catch(() => ({}));

  const codigoAlumno = String(query.codigoAlumno ?? body.codigoAlumno ?? '').trim().toUpperCase();
  const idArea = Number(query.idArea ?? body.idArea);
  const motivoRaw = query.motivo ?? body.motivo;
  const motivo = motivoRaw !== undefined && motivoRaw !== null ? String(motivoRaw) : '';
  const idTipoServicio = Number(query.idTipoServicio ?? body.idTipoServicio);
  const diasRaw = query.diasSemana ?? body.diasSemana;
  const diasSemana = calcularDiasSemana(diasRaw ? String(diasRaw) : null);

  if (!codigoAlumno || !Number.isInteger(idArea) || !Number.isInteger(idTipoServicio)) {
    return c.json({ exito: false, mensaje: 'Parámetros inválidos para asignar pase libre.' }, 400);
  }

  const [alumnoRow] = await sql`
    SELECT id, cod_alumno AS "codAlumno" FROM public.alumno WHERE cod_alumno = ${codigoAlumno} LIMIT 1
  `;
  if (!alumnoRow) {
    return c.json({ exito: false, mensaje: 'Alumno no encontrado.' }, 400);
  }

  const [tsRow] = await sql`
    SELECT id, nombre FROM public.tipo_servicio WHERE id = ${idTipoServicio} LIMIT 1
  `;
  if (!tsRow) {
    return c.json({ exito: false, mensaje: 'Tipo de servicio no encontrado.' }, 400);
  }

  const [existing] = await sql`
    SELECT id FROM public.pase_libre
    WHERE cod_alumno = ${codigoAlumno} AND id_tipo_servicio = ${idTipoServicio}
    LIMIT 1
  `;
  if (existing) {
    return c.json(
      { exito: false, mensaje: 'El alumno ya tiene un pase libre asignado para este servicio.' },
      400,
    );
  }

  const [areaRow] = await sql`
    SELECT id FROM public.area_recepcion WHERE id = ${idArea} LIMIT 1
  `;
  if (!areaRow) {
    return c.json({ exito: false, mensaje: 'Área no encontrada.' }, 400);
  }

  const nowLima = toLimaParts().pgTimestamp;
  await sql`
    INSERT INTO public.pase_libre (
      cod_alumno, id_area, fecha_pase_libre, motivo, id_tipo_servicio, dias_semana
    ) VALUES (
      ${codigoAlumno}, ${idArea}, ${nowLima}::timestamp, ${motivo}, ${idTipoServicio}, ${diasSemana}
    )
  `;

  const actualizados = await actualizarProgramacionesFuturasPorTipoServicio(idTipoServicio);
  const response: Record<string, unknown> = {
    exito: true,
    mensaje: 'Pase libre asignado correctamente',
    programacionesActualizadas: actualizados,
  };

  const hoy = todayLima();
  const [progHoy] = await sql`
    SELECT id, TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion", raciones_prog_libre AS "racionesProgLibre"
    FROM public.programacion_servicio
    WHERE fecha_programacion = ${hoy}::date AND id_tipo_servicio = ${idTipoServicio}
    LIMIT 1
  `;
  if (progHoy) {
    const areasHoy = await obtenerAreasProgramadasNormales(toNum(progHoy.id), sql);
    const conDerechoHoy = await contarConDerechoPorAreas(
      idTipoServicio,
      areasHoy.map((a) => a.id),
      String(progHoy.fechaProgramacion),
      sql,
    );
    const slots = toNum(progHoy.racionesProgLibre, 0);
    if (conDerechoHoy > slots) {
      response.advertencia =
        `Hay ${conDerechoHoy} alumno(s) con Pase Libre de ${String(tsRow.nombre)}, ` +
        `pero la programación de hoy solo tiene ${slots} slot(s). ` +
        `Actualiza los Pases Libres en Servicios Programados.`;
    }
  }

  return c.json(response);
});

pasesLibresRoutes.delete('/quitar/:codigoAlumno', async (c) => {
  const sql = getSql();
  const codigo = c.req.param('codigoAlumno').trim().toUpperCase();
  const idTipoServicio = Number(c.req.query('idTipoServicio'));

  const [alumnoRow] = await sql`
    SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1
  `;
  if (!alumnoRow) {
    return c.text('Alumno no encontrado.', 404);
  }

  const [tsRow] = await sql`
    SELECT id FROM public.tipo_servicio WHERE id = ${idTipoServicio} LIMIT 1
  `;
  if (!tsRow) {
    return c.text('Tipo de servicio no encontrado.', 404);
  }

  await sql`
    DELETE FROM public.pase_libre
    WHERE cod_alumno = ${codigo} AND id_tipo_servicio = ${idTipoServicio}
  `;
  await actualizarProgramacionesFuturasPorTipoServicio(idTipoServicio);
  return c.body(null, 204);
});

pasesLibresRoutes.delete('/by-id/:id', async (c) => {
  const sql = getSql();
  const id = Number(c.req.param('id'));
  const [pase] = await sql`
    SELECT id, id_tipo_servicio AS "idTipoServicio"
    FROM public.pase_libre
    WHERE id = ${id}
    LIMIT 1
  `;
  if (!pase) {
    return c.text(`Pase libre con id ${id} no encontrado.`, 404);
  }

  await sql`DELETE FROM public.pase_libre WHERE id = ${id}`;
  const actualizados = await actualizarProgramacionesFuturasPorTipoServicio(toNum(pase.idTipoServicio));

  return c.json({
    exito: true,
    mensaje: 'Pase libre eliminado correctamente.',
    programacionesActualizadas: actualizados,
  });
});

pasesLibresRoutes.delete('/quitar-todos/:codigoAlumno', async (c) => {
  const sql = getSql();
  const codigo = c.req.param('codigoAlumno').trim().toUpperCase();
  const [alumnoRow] = await sql`
    SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1
  `;
  if (!alumnoRow) {
    return c.text('Alumno no encontrado.', 404);
  }

  await sql`DELETE FROM public.pase_libre WHERE cod_alumno = ${codigo}`;
  return c.json({
    mensaje: 'Se eliminaron todos los pases libres del alumno.',
    aviso:
      'Se eliminaron todos los pases libres del alumno. Las programaciones futuras no fueron actualizadas — revíselas manualmente si el alumno tenía PL activos.',
  });
});

pasesLibresRoutes.delete('/restablecer', async (c) => {
  const sql = getSql();
  await sql`DELETE FROM public.pase_libre`;
  return c.json({
    mensaje: 'Todos los pases libres fueron eliminados.',
    aviso:
      'Todos los pases libres fueron eliminados. Las programaciones futuras conservan sus slots de PL — actualícelas manualmente o vuelva a asignar pases libres.',
  });
});

pasesLibresRoutes.get('/listar', async (c) => {
  const sql = getSql();
  const rows = await sql`
    SELECT
      p.cod_alumno AS "codigoAlumno",
      a.nombre AS "nombreAlumno",
      a.apellido AS "apellidoAlumno",
      f.nombre AS facultad,
      e.especialidad AS especialidad,
      p.id_area AS area,
      TO_CHAR(p.fecha_pase_libre, 'YYYY-MM-DD"T"HH24:MI:SS') AS "fechaRegistro",
      COALESCE(p.motivo, '-') AS motivo,
      ts.id AS "idTipoServicio",
      ts.nombre AS "tipoServicio"
    FROM public.pase_libre p
    JOIN public.alumno a ON a.cod_alumno = p.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.especialidad e ON e.id = a.id_especialidad
    JOIN public.tipo_servicio ts ON ts.id = p.id_tipo_servicio
    ORDER BY p.id ASC
  `;

  return c.json(
    rows.map((r) => ({
      codigoAlumno: String(r.codigoAlumno),
      nombreAlumno: String(r.nombreAlumno),
      apellidoAlumno: String(r.apellidoAlumno),
      facultad: String(r.facultad),
      especialidad: String(r.especialidad),
      area: toNum(r.area),
      fechaRegistro: formatIsoLocalDateTime(r.fechaRegistro),
      motivo: String(r.motivo ?? '-'),
      idTipoServicio: toNum(r.idTipoServicio),
      tipoServicio: String(r.tipoServicio),
    })),
  );
});

pasesLibresRoutes.get('/listar-agrupado', async (c) => {
  const sql = getSql();
  const rows = await sql`
    SELECT
      p.id AS "plId",
      p.cod_alumno AS "codigoAlumno",
      a.nombre AS "nombreAlumno",
      a.apellido AS "apellidoAlumno",
      f.nombre AS facultad,
      e.especialidad AS especialidad,
      p.id_area AS "idArea",
      ar.area AS "nombreArea",
      TO_CHAR(p.fecha_pase_libre, 'YYYY-MM-DD"T"HH24:MI:SS') AS "fechaRegistro",
      p.motivo AS motivo,
      p.dias_semana AS "diasSemana",
      ts.id AS "idTipoServicio",
      ts.nombre AS "tipoServicio"
    FROM public.pase_libre p
    JOIN public.alumno a ON a.cod_alumno = p.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.especialidad e ON e.id = a.id_especialidad
    JOIN public.area_recepcion ar ON ar.id = p.id_area
    JOIN public.tipo_servicio ts ON ts.id = p.id_tipo_servicio
    ORDER BY p.id ASC
  `;

  const grouped = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const cod = String(r.codigoAlumno);
    let entry = grouped.get(cod);
    if (!entry) {
      entry = {
        codigoAlumno: cod,
        nombreAlumno: String(r.nombreAlumno),
        apellidoAlumno: String(r.apellidoAlumno),
        facultad: String(r.facultad),
        especialidad: String(r.especialidad),
        area: toNum(r.idArea),
        fechaRegistro: formatIsoLocalDateTime(r.fechaRegistro),
        motivo: r.motivo ? String(r.motivo) : '-',
        servicios: [] as Record<string, unknown>[],
      };
      grouped.set(cod, entry);
    }
    const servicios = entry.servicios as Record<string, unknown>[];
    servicios.push({
      plId: toNum(r.plId),
      id: toNum(r.idTipoServicio),
      nombre: String(r.tipoServicio),
      idArea: toNum(r.idArea),
      nombreArea: String(r.nombreArea),
      diasSemana: r.diasSemana ? String(r.diasSemana) : null,
      motivo: r.motivo ? String(r.motivo) : '',
    });
  }

  return c.json([...grouped.values()]);
});

pasesLibresRoutes.get('/verificar/:codigoAlumno', async (c) => {
  const sql = getSql();
  const codigo = c.req.param('codigoAlumno').trim().toUpperCase();
  const idTipoServicio = Number(c.req.query('idTipoServicio'));

  const [alumnoRow] = await sql`
    SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1
  `;
  if (!alumnoRow) {
    return c.text('Alumno no encontrado.', 404);
  }
  const [tsRow] = await sql`
    SELECT id FROM public.tipo_servicio WHERE id = ${idTipoServicio} LIMIT 1
  `;
  if (!tsRow) {
    return c.text('Tipo de servicio no encontrado.', 404);
  }

  const [pl] = await sql`
    SELECT 1 FROM public.pase_libre
    WHERE cod_alumno = ${codigo} AND id_tipo_servicio = ${idTipoServicio}
    LIMIT 1
  `;
  return c.json(Boolean(pl));
});

pasesLibresRoutes.get('/verificar-general/:codigoAlumno', async (c) => {
  const sql = getSql();
  const codigo = c.req.param('codigoAlumno').trim().toUpperCase();

  const [alumnoRow] = await sql`
    SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1
  `;
  if (!alumnoRow) {
    return c.text('Alumno no encontrado.', 404);
  }

  const [pl] = await sql`
    SELECT 1 FROM public.pase_libre WHERE cod_alumno = ${codigo} LIMIT 1
  `;
  return c.json(Boolean(pl));
});

pasesLibresRoutes.put('/actualizar_area', async (c) => {
  const sql = getSql();
  const idTipoServicio = Number(c.req.query('idTipoServicio'));
  const body = await c.req.json<{ codigoAlumno?: string; idArea?: number }>().catch(() => null);
  const codigo = String(body?.codigoAlumno ?? '').trim().toUpperCase();
  const idArea = Number(body?.idArea);

  if (!codigo || !Number.isInteger(idArea) || !Number.isInteger(idTipoServicio)) {
    return c.text('Parámetros inválidos', 400);
  }

  const [alumnoRow] = await sql`SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1`;
  if (!alumnoRow) return c.text('Alumno no encontrado', 400);

  const [tsRow] = await sql`SELECT id FROM public.tipo_servicio WHERE id = ${idTipoServicio} LIMIT 1`;
  if (!tsRow) return c.text('Tipo de servicio no encontrado', 400);

  const [areaRow] = await sql`SELECT id FROM public.area_recepcion WHERE id = ${idArea} LIMIT 1`;
  if (!areaRow) return c.text('Área no encontrada', 400);

  const updated = await sql`
    UPDATE public.pase_libre
    SET id_area = ${idArea}
    WHERE cod_alumno = ${codigo} AND id_tipo_servicio = ${idTipoServicio}
    RETURNING id
  `;
  if (updated.length === 0) {
    return c.text(`No existe pase libre para el alumno ${codigo} en el servicio indicado`, 400);
  }

  await actualizarProgramacionesFuturasPorTipoServicio(idTipoServicio);
  return c.body(null, 200);
});

pasesLibresRoutes.put('/actualizar_motivo', async (c) => {
  const sql = getSql();
  const codigo = String(c.req.query('codigoAlumno') ?? '').trim().toUpperCase();
  const motivo = String(c.req.query('motivo') ?? '');
  const idTipoServicio = Number(c.req.query('idTipoServicio') ?? '0');

  const [alumnoRow] = await sql`SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1`;
  if (!alumnoRow) return c.text('Alumno no encontrado', 400);

  if (idTipoServicio === 0) {
    await sql`
      UPDATE public.pase_libre SET motivo = ${motivo} WHERE cod_alumno = ${codigo}
    `;
  } else {
    const [tsRow] = await sql`SELECT id FROM public.tipo_servicio WHERE id = ${idTipoServicio} LIMIT 1`;
    if (!tsRow) return c.text('Tipo de servicio no encontrado', 400);

    const updated = await sql`
      UPDATE public.pase_libre
      SET motivo = ${motivo}
      WHERE cod_alumno = ${codigo} AND id_tipo_servicio = ${idTipoServicio}
      RETURNING id
    `;
    if (updated.length === 0) {
      return c.text(`No existe pase libre para el alumno ${codigo} en el servicio indicado`, 400);
    }
  }
  return c.body(null, 200);
});

pasesLibresRoutes.put('/actualizar_dias', async (c) => {
  const sql = getSql();
  const codigo = String(c.req.query('codigoAlumno') ?? '').trim().toUpperCase();
  const idTipoServicio = Number(c.req.query('idTipoServicio'));
  const diasRaw = c.req.query('diasSemana');
  const diasNormalized = diasRaw && diasRaw.trim().length > 0 ? diasRaw.trim().toUpperCase() : null;

  const [alumnoRow] = await sql`SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1`;
  if (!alumnoRow) return c.text('Alumno no encontrado', 400);

  const [tsRow] = await sql`SELECT id FROM public.tipo_servicio WHERE id = ${idTipoServicio} LIMIT 1`;
  if (!tsRow) return c.text('Tipo de servicio no encontrado', 400);

  const updated = await sql`
    UPDATE public.pase_libre
    SET dias_semana = ${diasNormalized}
    WHERE cod_alumno = ${codigo} AND id_tipo_servicio = ${idTipoServicio}
    RETURNING id
  `;
  if (updated.length === 0) {
    return c.text(`No existe pase libre para el alumno ${codigo} en el servicio indicado`, 400);
  }

  await actualizarProgramacionesFuturasPorTipoServicio(idTipoServicio);
  return c.body(null, 200);
});

pasesLibresRoutes.get('/contar', async (c) => {
  const sql = getSql();
  const [row] = await sql`
    SELECT COUNT(DISTINCT cod_alumno)::int AS total FROM public.pase_libre
  `;
  return c.json(toNum(row?.total, 0));
});

pasesLibresRoutes.get('/count', async (c) => {
  const sql = getSql();
  const idTipoServicio = Number(c.req.query('idTipoServicio'));
  const areasParam = c.req.query('areasIds');
  const fechaParam = c.req.query('fecha');
  const fechaFiltro = fechaParam && fechaParam.trim().length > 0 ? fechaParam.trim() : todayLima();

  const areasIds = areasParam
    ? areasParam
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .map(Number)
        .filter((n) => Number.isInteger(n))
    : null;

  const count = await contarConDerechoPorAreas(idTipoServicio, areasIds, fechaFiltro, sql);
  return c.json(count);
});

pasesLibresRoutes.get('/estado-hoy', async (c) => {
  const sql = getSql();
  const hoy = todayLima();
  const servicios = await sql`
    SELECT id, nombre FROM public.tipo_servicio ORDER BY id ASC
  `;

  const resultado: Array<Record<string, unknown>> = [];
  for (const ts of servicios) {
    const idTipoServicio = toNum(ts.id);
    const [prog] = await sql`
      SELECT
        id,
        TO_CHAR(fecha_programacion, 'YYYY-MM-DD') AS "fechaProgramacion",
        raciones_prog_libre AS "racionesProgLibre"
      FROM public.programacion_servicio
      WHERE fecha_programacion = ${hoy}::date
        AND id_tipo_servicio = ${idTipoServicio}
      LIMIT 1
    `;

    let alumnosConPL = 0;
    if (prog) {
      const areas = await obtenerAreasProgramadasNormales(toNum(prog.id), sql);
      alumnosConPL = await contarConDerechoPorAreas(
        idTipoServicio,
        areas.map((a) => a.id),
        String(prog.fechaProgramacion),
        sql,
      );
    } else {
      const [cnt] = await sql`
        SELECT COUNT(*)::int AS total
        FROM public.pase_libre
        WHERE id_tipo_servicio = ${idTipoServicio}
      `;
      alumnosConPL = toNum(cnt?.total, 0);
    }

    resultado.push({
      idTipoServicio,
      nombreServicio: String(ts.nombre),
      alumnosConPL,
      slotsProgHoy: prog ? toNum(prog.racionesProgLibre, 0) : 0,
      hayProgramacionHoy: Boolean(prog),
    });
  }

  return c.json(resultado);
});

function normalizarNombreServicio(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

function formatDdMmYyyy(isoRaw: unknown): string {
  const s = String(isoRaw ?? '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '-';
}

pasesLibresRoutes.get('/descargar_plantilla', async (c) => {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('CargarPasesLibres');
  const headers = ['CÓDIGO', 'MOTIVO', 'ÁREA', 'SERVICIO', 'DIAS'];
  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length, { bgArgb: 'FFD9E1F2', fontArgb: 'FF000080' });

  sheet.addRow(['COD-EJEMPLO', 'Asistencia regular', '2', 'ALMUERZO', 'LUN,MAR,MIE,JUE,VIE']);
  sheet.addRow(['COD-EJEMPLO', 'Asistencia regular', '1', 'CENA', 'LUN,MAR,MIE,JUE,VIE,SAB,DOM']);

  const instrucciones = [
    '→ El código debe tener 8 dígitos + 1 letra (ej. COD-EJEMPLO)',
    '→ El motivo es una observación opcional (puede estar vacío)',
    '→ El área debe coincidir con el nombre registrado en el sistema',
    '→ Una fila por servicio. El mismo alumno puede aparecer varias veces con distintas áreas y servicios',
    '→ NO usar "/" para múltiples servicios — usar filas separadas',
    '→ DIAS: días separados por coma. Ej: LUN,MAR,MIE,JUE,VIE',
    '→ Valores válidos: LUN MAR MIE JUE VIE SAB DOM',
    '→ Si está vacío → se asignan todos los días (LUN,MAR,MIE,JUE,VIE,SAB,DOM)',
  ];
  for (let i = 0; i < instrucciones.length; i++) {
    sheet.getRow(i + 1).getCell(6).value = instrucciones[i];
  }

  autoSizeWorksheet(sheet, 6);
  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'plantilla_pases_libres.xlsx');
});

pasesLibresRoutes.post('/cargar_excel', async (c) => {
  const { worksheet } = await parseMultipartWorkbook(c);
  const expected = ['CÓDIGO', 'MOTIVO', 'ÁREA', 'SERVICIO'];
  const headerRow = worksheet.getRow(1);
  const fallidos: Array<Record<string, unknown>> = [];

  if (headerRow.cellCount < expected.length) {
    fallidos.push({ cod_alumno: '-', fila_excel: 1, motivo: 'Formato de archivo incorrecto: faltan columnas.' });
    return c.json({ procesados: 0, fallidos });
  }
  for (let i = 0; i < expected.length; i++) {
    const val = cellText(headerRow.getCell(i + 1));
    if (val.toUpperCase() !== expected[i]) {
      fallidos.push({
        cod_alumno: '-',
        fila_excel: 1,
        motivo: `Encabezado inválido en columna ${i + 1}: se esperaba "${expected[i]}"`,
      });
      return c.json({ procesados: 0, fallidos });
    }
  }

  const sql = getSql();
  const [servicios, areas] = await Promise.all([
    sql`SELECT id, nombre FROM public.tipo_servicio ORDER BY id ASC`,
    sql`SELECT id, area FROM public.area_recepcion ORDER BY id ASC`,
  ]);

  const areasByLower = new Map<string, number>();
  for (const a of areas) {
    areasByLower.set(String(a.area).toLowerCase(), toNum(a.id));
  }

  let procesados = 0;
  const nowLima = toLimaParts().pgTimestamp;

  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    const codigo = cellText(row.getCell(1)).toUpperCase();
    const motivoTexto = cellText(row.getCell(2));
    const areaTexto = cellText(row.getCell(3));
    const servicioTexto = cellText(row.getCell(4));

    if (!codigo || !areaTexto || !servicioTexto) continue;

    if (!/^(\d{8}[A-Za-z]|II\d{7})$/.test(codigo)) {
      fallidos.push({
        cod_alumno: codigo,
        fila_excel: r,
        motivo: 'Formato inválido (se esperaba 8 dígitos + letra, o II + 7 dígitos)',
      });
      continue;
    }

    const [alumno] = await sql`SELECT cod_alumno FROM public.alumno WHERE UPPER(cod_alumno) = ${codigo} LIMIT 1`;
    if (!alumno) {
      fallidos.push({ cod_alumno: codigo, fila_excel: r, motivo: 'No encontrado en BD' });
      continue;
    }

    const areaId = areasByLower.get(areaTexto.toLowerCase());
    if (!areaId) {
      fallidos.push({ cod_alumno: codigo, fila_excel: r, motivo: `Área no encontrada: ${areaTexto}` });
      continue;
    }

    const svcNorm = normalizarNombreServicio(servicioTexto);
    let servicioMatch = servicios.find((s) => normalizarNombreServicio(String(s.nombre)) === svcNorm);
    if (!servicioMatch && /^\d+$/.test(servicioTexto)) {
      const idNum = Number(servicioTexto);
      servicioMatch = servicios.find((s) => toNum(s.id) === idNum);
    }
    if (!servicioMatch) {
      const hint = servicioTexto.includes('/') ? ' — use una fila por servicio' : '';
      fallidos.push({ cod_alumno: codigo, fila_excel: r, motivo: `Servicio no encontrado: ${servicioTexto}${hint}` });
      continue;
    }

    const idTipoServicio = toNum(servicioMatch.id);
    const [existing] = await sql`
      SELECT id FROM public.pase_libre WHERE UPPER(cod_alumno) = ${codigo} AND id_tipo_servicio = ${idTipoServicio} LIMIT 1
    `;
    if (existing) continue;

    const diasSemana = calcularDiasSemana(cellText(row.getCell(5)));
    await sql`
      INSERT INTO public.pase_libre (
        cod_alumno, id_area, fecha_pase_libre, motivo, id_tipo_servicio, dias_semana
      ) VALUES (
        ${String(alumno.cod_alumno)}, ${areaId}, ${nowLima}::timestamp, ${motivoTexto}, ${idTipoServicio}, ${diasSemana}
      )
    `;
    procesados++;
  }

  return c.json({
    procesados,
    fallidos,
    aviso:
      'Carga completada. Las programaciones futuras no fueron actualizadas automáticamente — use Editar Servicio para sincronizar los slots de PL.',
  });
});

pasesLibresRoutes.get('/exportar_excel', async (c) => {
  const sql = getSql();
  const [lista, asistencia] = await Promise.all([
    sql`
      SELECT p.cod_alumno, a.nombre, a.apellido, f.nombre AS facultad, e.especialidad,
             COALESCE(sa.situacion, '-') AS situacion, ar.area, ts.nombre AS servicio,
             COALESCE(p.motivo, '-') AS motivo,
             TO_CHAR(p.fecha_pase_libre, 'DD/MM/YYYY') AS fecha_asig,
             TO_CHAR(p.fecha_pase_libre, 'HH24:MI:SS') AS hora_asig,
             COALESCE(p.dias_semana, '') AS dias_semana
      FROM public.pase_libre p
      JOIN public.alumno a ON a.cod_alumno = p.cod_alumno
      JOIN public.facultad f ON f.id = a.id_facultad
      JOIN public.especialidad e ON e.id = a.id_especialidad
      LEFT JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
      JOIN public.area_recepcion ar ON ar.id = p.id_area
      JOIN public.tipo_servicio ts ON ts.id = p.id_tipo_servicio
      ORDER BY p.id ASC
    `,
    sql`
      SELECT pl.cod_alumno, a.nombre AS nombres, a.apellido AS apellidos, f.nombre AS facultad,
             ts.nombre AS servicio, ar.area, DATE(pl.fecha_pase_libre)::text AS fecha_asignacion,
             COUNT(DISTINCT ps.id)::int AS dias_programados,
             COUNT(DISTINCT CASE WHEN ta.id IS NOT NULL AND ta.id_estado IN (5, 6) THEN ps.id END)::int AS dias_asistio,
             (COUNT(DISTINCT ps.id) - COUNT(DISTINCT CASE WHEN ta.id IS NOT NULL AND ta.id_estado IN (5, 6) THEN ps.id END))::int AS dias_no_asistio
      FROM public.pase_libre pl
      JOIN public.alumno a ON a.cod_alumno = pl.cod_alumno
      JOIN public.facultad f ON f.id = a.id_facultad
      JOIN public.tipo_servicio ts ON ts.id = pl.id_tipo_servicio
      JOIN public.area_recepcion ar ON ar.id = pl.id_area
      JOIN public.programacion_servicio ps
        ON ps.id_tipo_servicio = pl.id_tipo_servicio
       AND ps.raciones_prog_libre > 0
       AND ps.fecha_programacion >= DATE(pl.fecha_pase_libre)
       AND pl.dias_semana IS NOT NULL AND pl.dias_semana <> ''
       AND (
         (EXTRACT(DOW FROM ps.fecha_programacion) = 1 AND pl.dias_semana LIKE '%LUN%') OR
         (EXTRACT(DOW FROM ps.fecha_programacion) = 2 AND pl.dias_semana LIKE '%MAR%') OR
         (EXTRACT(DOW FROM ps.fecha_programacion) = 3 AND pl.dias_semana LIKE '%MIE%') OR
         (EXTRACT(DOW FROM ps.fecha_programacion) = 4 AND pl.dias_semana LIKE '%JUE%') OR
         (EXTRACT(DOW FROM ps.fecha_programacion) = 5 AND pl.dias_semana LIKE '%VIE%') OR
         (EXTRACT(DOW FROM ps.fecha_programacion) = 6 AND pl.dias_semana LIKE '%SAB%') OR
         (EXTRACT(DOW FROM ps.fecha_programacion) = 0 AND pl.dias_semana LIKE '%DOM%')
       )
      JOIN public.programacion_area pa ON pa.id_programacion = ps.id AND pa.id_area = pl.id_area
      LEFT JOIN public.ticket_alumno ta
        ON ta.id_alumno = a.id AND ta.id_programacion = ps.id AND ta.id_area = pl.id_area AND ta.id_estado IN (5, 6)
      GROUP BY pl.id, pl.cod_alumno, a.nombre, a.apellido, f.nombre, ts.nombre, ar.area, DATE(pl.fecha_pase_libre)
      ORDER BY ts.nombre, ar.area, a.apellido, a.nombre, DATE(pl.fecha_pase_libre)
    `,
  ]);

  const wb = new ExcelJS.Workbook();
  const now = toLimaParts();
  const nowStr = `${now.date.slice(8, 10)}/${now.date.slice(5, 7)}/${now.date.slice(0, 4)} ${now.time}`;

  const s1 = wb.addWorksheet('Pases Libres');
  s1.getRow(1).getCell(2).value = 'REPORTE DE PASES LIBRES';
  s1.getRow(2).getCell(2).value = `FECHA Y HORA: ${nowStr}`;
  s1.getRow(3).getCell(2).value = 'UNIVERSIDAD NACIONAL DE INGENIERÍA';
  s1.getRow(4).getCell(2).value = 'LIMA, PERÚ';

  const cols1 = [
    'N°', 'Código Alumno', 'Año Ingreso', 'Nombres', 'Apellidos', 'Facultad',
    'Especialidad', 'Situación', 'Área', 'Servicio', 'Motivo', 'Fecha asignación', 'Hora asignación', 'Días',
  ];
  const h1 = s1.getRow(5);
  cols1.forEach((col, i) => { h1.getCell(i + 1).value = col; });
  styleHeaderRow(h1, cols1.length, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });

  lista.forEach((p, idx) => {
    const cod = String(p.cod_alumno);
    const anioIngreso = cod.startsWith('II') ? (cod.length >= 6 ? cod.slice(2, 6) : cod) : (cod.length >= 4 ? cod.slice(0, 4) : cod);
    const row = s1.getRow(6 + idx);
    const vals = [
      idx + 1, cod, anioIngreso, String(p.nombre), String(p.apellido), String(p.facultad),
      String(p.especialidad), String(p.situacion), String(p.area), String(p.servicio).toUpperCase(),
      String(p.motivo), String(p.fecha_asig), String(p.hora_asig), String(p.dias_semana),
    ];
    vals.forEach((v, cIdx) => { row.getCell(cIdx + 1).value = v; });
    styleDataRow(row, cols1.length);
  });
  autoSizeWorksheet(s1, cols1.length);

  const s2 = wb.addWorksheet('Asistencia PL');
  s2.getRow(1).getCell(2).value = 'REPORTE DE ASISTENCIA - PASES LIBRES';
  s2.getRow(2).getCell(2).value = `FECHA Y HORA: ${nowStr}`;
  s2.getRow(3).getCell(2).value = 'UNIVERSIDAD NACIONAL DE INGENIERÍA';
  s2.getRow(4).getCell(2).value = 'LIMA, PERÚ';

  const cols2 = [
    'N°', 'Código Alumno', 'Nombres', 'Apellidos', 'Facultad', 'Servicio',
    'Área', 'Fecha asignación PL', 'Días Programados desde asignación', 'Días Asistió con PL', 'Días No Asistió',
  ];
  const h2 = s2.getRow(5);
  cols2.forEach((col, i) => { h2.getCell(i + 1).value = col; });
  styleHeaderRow(h2, cols2.length, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });

  asistencia.forEach((a, idx) => {
    const row = s2.getRow(6 + idx);
    const vals = [
      idx + 1, String(a.cod_alumno), String(a.nombres), String(a.apellidos), String(a.facultad),
      String(a.servicio), String(a.area), formatDdMmYyyy(a.fecha_asignacion),
      toNum(a.dias_programados), toNum(a.dias_asistio), toNum(a.dias_no_asistio),
    ];
    vals.forEach((v, cIdx) => { row.getCell(cIdx + 1).value = v; });
    styleDataRow(row, cols2.length);
  });
  autoSizeWorksheet(s2, cols2.length);

  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'pases_libres.xlsx');
});
