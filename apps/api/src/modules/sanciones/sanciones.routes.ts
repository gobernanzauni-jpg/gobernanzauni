import { Hono } from 'hono';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, NotFoundError } from '../../db/errors.js';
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

const sancionSchema = z.object({
  fechaInicial: z.string().min(1),
  fechaFinal: z.string().min(1),
  descripcion: z.string().min(1),
  codigoAlumno: z.string().min(1),
  idEstado: z.coerce.number().int().optional().default(1),
});

function mapSancionRow(r: Record<string, unknown>) {
  return {
    id: toNum(r.id),
    fechaInicial: String(r.fecha_inicial),
    fechaFinal: String(r.fecha_final),
    descripcion: String(r.descripcion),
    codigoAlumno: String(r.cod_alumno),
    estado: r.estado_nombre ? String(r.estado_nombre) : null,
    nombreAlumno: r.alumno_nombre ? String(r.alumno_nombre) : null,
    apellidoAlumno: r.alumno_apellido ? String(r.alumno_apellido) : null,
    facultad: r.facultad_nombre ? String(r.facultad_nombre) : null,
    situacion: r.situacion_nombre ? String(r.situacion_nombre) : null,
    especialidad: r.especialidad_nombre ? String(r.especialidad_nombre) : null,
  };
}

export const sancionesRoutes = new Hono();
sancionesRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR'));

sancionesRoutes.get('/', async (c) => {
  const sql = getSql();
  const rows = await sql`
    SELECT s.id, s.fecha_inicial::text AS fecha_inicial, s.fecha_final::text AS fecha_final,
           s.descripcion, s.cod_alumno, es.estado AS estado_nombre,
           a.nombre AS alumno_nombre, a.apellido AS alumno_apellido,
           f.nombre AS facultad_nombre, sa.situacion AS situacion_nombre,
           e.especialidad AS especialidad_nombre
    FROM public.sanciones s
    JOIN public.estado_sanciones es ON es.id = s.id_estado
    JOIN public.alumno a ON a.cod_alumno = s.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    ORDER BY s.id DESC
  `;
  return c.json(rows.map((r) => mapSancionRow(r)));
});

sancionesRoutes.get('/:codigoAlumno', async (c) => {
  const codigo = c.req.param('codigoAlumno').toUpperCase();
  const sql = getSql();
  const rows = await sql`
    SELECT s.id, s.fecha_inicial::text AS fecha_inicial, s.fecha_final::text AS fecha_final,
           s.descripcion, s.cod_alumno, es.estado AS estado_nombre,
           a.nombre AS alumno_nombre, a.apellido AS alumno_apellido,
           f.nombre AS facultad_nombre, sa.situacion AS situacion_nombre,
           e.especialidad AS especialidad_nombre
    FROM public.sanciones s
    JOIN public.estado_sanciones es ON es.id = s.id_estado
    JOIN public.alumno a ON a.cod_alumno = s.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    WHERE UPPER(s.cod_alumno) = ${codigo}
    ORDER BY s.fecha_final DESC, s.id DESC
  `;
  if (rows.length === 0) {
    return c.body(null, 404);
  }
  return c.json(rows.map((r) => mapSancionRow(r)));
});

sancionesRoutes.post('/', async (c) => {
  const body = sancionSchema.parse(await c.req.json());
  const codigo = body.codigoAlumno.toUpperCase();
  const sql = getSql();

  const [[alum], [estado]] = await Promise.all([
    sql`SELECT cod_alumno FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1`,
    sql`SELECT id FROM public.estado_sanciones WHERE id = ${body.idEstado || 1} LIMIT 1`,
  ]);
  if (!alum) throw new BadRequestError('El alumno no existe');
  if (!estado) throw new BadRequestError('El estado de sanción no existe');

  const [created] = await sql`
    INSERT INTO public.sanciones (fecha_inicial, fecha_final, descripcion, cod_alumno, id_estado)
    VALUES (${body.fechaInicial}::date, ${body.fechaFinal}::date, ${body.descripcion}, ${codigo}, ${body.idEstado || 1})
    RETURNING id
  `;

  const [full] = await sql`
    SELECT s.id, s.fecha_inicial::text AS fecha_inicial, s.fecha_final::text AS fecha_final,
           s.descripcion, s.cod_alumno, es.estado AS estado_nombre,
           a.nombre AS alumno_nombre, a.apellido AS alumno_apellido,
           f.nombre AS facultad_nombre, sa.situacion AS situacion_nombre,
           e.especialidad AS especialidad_nombre
    FROM public.sanciones s
    JOIN public.estado_sanciones es ON es.id = s.id_estado
    JOIN public.alumno a ON a.cod_alumno = s.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    WHERE s.id = ${toNum(created.id)}
    LIMIT 1
  `;
  return c.json(mapSancionRow(full));
});

sancionesRoutes.put('/:codigoAlumno', async (c) => {
  const codigo = c.req.param('codigoAlumno').toUpperCase();
  const body = sancionSchema.parse(await c.req.json());
  const sql = getSql();

  const [existing] = await sql`
    SELECT id FROM public.sanciones
    WHERE UPPER(cod_alumno) = ${codigo}
    ORDER BY fecha_final DESC, id DESC
    LIMIT 1
  `;
  if (!existing) {
    throw new NotFoundError('No se encontró una sanción para este alumno.');
  }

  const id = toNum(existing.id);
  if (body.idEstado && body.idEstado !== 0) {
    await sql`
      UPDATE public.sanciones
      SET fecha_inicial = ${body.fechaInicial}::date,
          fecha_final = ${body.fechaFinal}::date,
          descripcion = ${body.descripcion},
          id_estado = ${body.idEstado}
      WHERE id = ${id}
    `;
  } else {
    await sql`
      UPDATE public.sanciones
      SET fecha_inicial = ${body.fechaInicial}::date,
          fecha_final = ${body.fechaFinal}::date,
          descripcion = ${body.descripcion}
      WHERE id = ${id}
    `;
  }

  const [full] = await sql`
    SELECT s.id, s.fecha_inicial::text AS fecha_inicial, s.fecha_final::text AS fecha_final,
           s.descripcion, s.cod_alumno, es.estado AS estado_nombre,
           a.nombre AS alumno_nombre, a.apellido AS alumno_apellido,
           f.nombre AS facultad_nombre, sa.situacion AS situacion_nombre,
           e.especialidad AS especialidad_nombre
    FROM public.sanciones s
    JOIN public.estado_sanciones es ON es.id = s.id_estado
    JOIN public.alumno a ON a.cod_alumno = s.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    WHERE s.id = ${id}
    LIMIT 1
  `;
  return c.json(mapSancionRow(full));
});

sancionesRoutes.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  await getSql()`DELETE FROM public.sanciones WHERE id = ${id}`;
  return c.body(null, 204);
});

sancionesRoutes.put('/actualizarEstado/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const sql = getSql();
  const [sancion] = await sql`
    SELECT id, fecha_final::text AS fecha_final FROM public.sanciones WHERE id = ${id} LIMIT 1
  `;
  if (!sancion) {
    throw new NotFoundError(`Sanción no encontrada con el ID: ${id}`);
  }

  const hoy = todayLima();
  if (String(sancion.fecha_final) >= hoy) {
    throw new BadRequestError('La sanción aún está activa.');
  }

  await sql`UPDATE public.sanciones SET id_estado = 2 WHERE id = ${id}`;
  const [full] = await sql`
    SELECT s.id, s.fecha_inicial::text AS fecha_inicial, s.fecha_final::text AS fecha_final,
           s.descripcion, s.cod_alumno, es.estado AS estado_nombre,
           a.nombre AS alumno_nombre, a.apellido AS alumno_apellido,
           f.nombre AS facultad_nombre, sa.situacion AS situacion_nombre,
           e.especialidad AS especialidad_nombre
    FROM public.sanciones s
    JOIN public.estado_sanciones es ON es.id = s.id_estado
    JOIN public.alumno a ON a.cod_alumno = s.cod_alumno
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno sa ON sa.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    WHERE s.id = ${id}
    LIMIT 1
  `;
  return c.json(mapSancionRow(full));
});

function parseExcelDateString(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (dt.getUTCFullYear() === Number(y) && dt.getUTCMonth() === Number(m) - 1 && dt.getUTCDate() === Number(d)) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;

    // Try dd/MM/yyyy first, then MM/dd/yyyy
    const candidates: Array<[number, number]> = [
      [b, a],
      [a, b],
    ];
    for (const [month, day] of candidates) {
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const dt = new Date(Date.UTC(year, month - 1, day));
        if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
          return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
      }
    }
  }

  return null;
}

function formatDdMmYyyy(isoDate: unknown): string {
  const s = String(isoDate ?? '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '-';
}

sancionesRoutes.get('/descargar_plantilla_sanciones', async (c) => {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('PlantillaSanciones');
  const headers = ['CODIGO', 'FECHA INICIO', 'FECHA FIN', 'MOTIVO', 'ESTADO'];
  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length, { bgArgb: 'FFD9E1F2', fontArgb: 'FF000080' });

  const instrucciones = [
    'Ingrese solo códigos válidos de alumno registrados en el sistema.',
    '→ Código: exactamente 8 dígitos + 1 letra (Ej: COD-EJEMPLO)',
    '→ Fecha Inicio y Fin: formato DD/MM/YYYY',
    '→ La fecha Fin tiene que ser mayor que la fecha inicio',
    '→ Motivo: texto descriptivo de la sanción',
    "→ Estado: 'activa' o 'inactiva' (no importa mayúsculas/minúsculas)",
  ];
  for (let i = 0; i < instrucciones.length; i++) {
    sheet.getRow(i + 1).getCell(7).value = instrucciones[i];
  }

  autoSizeWorksheet(sheet, 7);
  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'plantilla_sanciones.xlsx');
});

sancionesRoutes.post('/cargarexcelsanciones', async (c) => {
  const { worksheet } = await parseMultipartWorkbook(c);
  const expected = ['CODIGO', 'FECHA INICIO', 'FECHA FIN', 'MOTIVO', 'ESTADO'];
  const headerRow = worksheet.getRow(1);
  if (headerRow.cellCount < expected.length) {
    return c.json(['Formato de archivo incorrecto. Faltan columnas requeridas.'], 400);
  }
  for (let i = 0; i < expected.length; i++) {
    const val = cellText(headerRow.getCell(i + 1));
    if (val.toUpperCase() !== expected[i]) {
      return c.json([`Encabezado inválido. Columna ${i + 1} ('${val}') debe ser '${expected[i]}'`], 400);
    }
  }

  const sql = getSql();
  const errores: string[] = [];
  const toSave: Array<{
    existingId: number | null;
    codigo: string;
    fechaInicio: string;
    fechaFin: string;
    motivo: string;
    estadoId: number;
  }> = [];

  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    const codigo = cellText(row.getCell(1)).toUpperCase();
    if (!codigo) continue;

    const [alumno] = await sql`SELECT cod_alumno FROM public.alumno WHERE UPPER(cod_alumno) = ${codigo} LIMIT 1`;
    if (!alumno) {
      errores.push(`Fila ${r}: El alumno con código '${codigo}' no existe en la base de datos.`);
      continue;
    }
    if (codigo.length !== 9) {
      errores.push(`Fila ${r}: El código debe tener 9 caracteres.`);
      continue;
    }

    const motivo = cellText(row.getCell(4));
    if (motivo.length > 300) {
      errores.push(`Fila ${r}: El motivo excede el límite de 300 caracteres.`);
      continue;
    }

    const fechaInicioRaw = cellText(row.getCell(2));
    const fechaFinRaw = cellText(row.getCell(3));
    const fechaInicio = parseExcelDateString(fechaInicioRaw);
    const fechaFin = parseExcelDateString(fechaFinRaw);
    if (!fechaInicio || !fechaFin) {
      errores.push(`Fila ${r}: La fecha de inicio o fin es inválida o está vacía.`);
      continue;
    }
    if (fechaInicio > fechaFin) {
      errores.push(`Fila ${r}: La fecha de inicio no puede ser posterior a la fecha de fin.`);
      continue;
    }

    const estadoStr = cellText(row.getCell(5)).toLowerCase();
    let estadoId = 0;
    if (estadoStr === 'activa') estadoId = 1;
    else if (estadoStr === 'inactiva') estadoId = 2;
    else {
      errores.push(`Fila ${r}: Estado inválido. Use 'Activa' o 'Inactiva'.`);
      continue;
    }

    const [existing] = await sql`
      SELECT id FROM public.sanciones WHERE UPPER(cod_alumno) = ${codigo} ORDER BY fecha_final DESC, id DESC LIMIT 1
    `;
    toSave.push({
      existingId: existing ? toNum(existing.id) : null,
      codigo: String(alumno.cod_alumno),
      fechaInicio,
      fechaFin,
      motivo,
      estadoId,
    });
  }

  if (toSave.length > 0) {
    await sql.begin(async (tx) => {
      for (const item of toSave) {
        if (item.existingId !== null) {
          await tx`
            UPDATE public.sanciones
            SET fecha_inicial = ${item.fechaInicio}::date,
                fecha_final = ${item.fechaFin}::date,
                descripcion = ${item.motivo},
                id_estado = ${item.estadoId}
            WHERE id = ${item.existingId}
          `;
        } else {
          await tx`
            INSERT INTO public.sanciones (cod_alumno, fecha_inicial, fecha_final, descripcion, id_estado)
            VALUES (${item.codigo}, ${item.fechaInicio}::date, ${item.fechaFin}::date, ${item.motivo}, ${item.estadoId})
          `;
        }
      }
    });
  }

  if (errores.length === 0) {
    return c.text('Archivo procesado correctamente sin errores');
  }
  return c.json(errores, 400);
});

sancionesRoutes.get('/exportarexcelsanciones', async (c) => {
  const rows = await getSql()`
    SELECT s.cod_alumno, a.apellido, a.nombre, e.especialidad,
           s.fecha_inicial::text AS fecha_inicial, s.fecha_final::text AS fecha_final,
           s.id_estado, s.descripcion
    FROM public.sanciones s
    JOIN public.alumno a ON UPPER(a.cod_alumno) = UPPER(s.cod_alumno)
    LEFT JOIN public.especialidad e ON e.id = a.id_especialidad
    ORDER BY s.id ASC
  `;

  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Sanciones');
  const now = toLimaParts();
  const nowStr = `${now.date.slice(8, 10)}/${now.date.slice(5, 7)}/${now.date.slice(0, 4)} ${now.time}`;

  sheet.getRow(1).getCell(2).value = 'REPORTE DE SANCIONES ASIGNADAS';
  sheet.getRow(2).getCell(2).value = `FECHA Y HORA: ${nowStr}`;
  sheet.getRow(3).getCell(2).value = 'UNIVERSIDAD NACIONAL DE INGENIERÍA';
  sheet.getRow(4).getCell(2).value = 'LIMA, PERÚ';

  const cols = ['#', 'Código', 'Apellido', 'Nombre', 'Especialidad', 'Fecha Inicio', 'Fecha Fin', 'Estado', 'Motivo'];
  const headerRow = sheet.getRow(5);
  cols.forEach((colName, idx) => {
    headerRow.getCell(idx + 1).value = colName;
  });
  styleHeaderRow(headerRow, cols.length, { bgArgb: 'FFFFFF00', fontArgb: 'FF000000', align: 'left' });

  rows.forEach((s, idx) => {
    const row = sheet.getRow(6 + idx);
    const estId = toNum(s.id_estado);
    const estStr = estId === 1 ? 'Activa' : estId === 2 ? 'Inactiva' : 'Desconocido';
    const values = [
      idx + 1,
      String(s.cod_alumno),
      String(s.apellido),
      String(s.nombre),
      s.especialidad ? String(s.especialidad) : '-',
      formatDdMmYyyy(s.fecha_inicial),
      formatDdMmYyyy(s.fecha_final),
      estStr,
      s.descripcion ? String(s.descripcion) : '-',
    ];
    values.forEach((v, cIdx) => {
      row.getCell(cIdx + 1).value = v;
    });
    styleDataRow(row, cols.length);
  });

  autoSizeWorksheet(sheet, cols.length);
  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'sanciones.xlsx');
});
