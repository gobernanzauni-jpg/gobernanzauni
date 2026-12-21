import { Hono } from 'hono';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { getSql, toNum } from '../../db/client.js';
import {
  autoSizeWorksheet,
  cellText,
  parseMultipartWorkbook,
  sendXlsxBuffer,
  styleHeaderRow,
  workbookToBuffer,
} from '../../lib/excel.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import {
  actualizarAlumno,
  buscarAlumnoPorCodigo,
  capitalizarNombreCompleto,
  crearAlumno,
  eliminarAlumnoPorCodigo,
  normalizarTexto,
  obtenerAlumnos,
  separarApellidoYNombre,
} from './alumnos.service.js';

const alumnoSchema = z.object({
  codigoAlumno: z.string().min(1, 'El código del alumno es obligatorio'),
  nombreAlumno: z.string().min(1, 'El nombre del alumno es obligatorio'),
  apellidoAlumno: z.string().min(1, 'El apellido del alumno es obligatorio'),
  idFacultad: z.coerce.number().int().positive(),
  idSituacion: z.coerce.number().int().positive(),
  idEspecialidad: z.coerce.number().int().positive(),
  creditos: z.coerce.number().int().nullable().optional(),
  sexo: z.string().nullable().optional(),
});

export const alumnosRoutes = new Hono();
alumnosRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR'));

alumnosRoutes.get('/', async (c) => {
  return c.json(await obtenerAlumnos());
});

alumnosRoutes.post('/', async (c) => {
  const body = alumnoSchema.parse(await c.req.json());
  await crearAlumno(body);
  return c.json({ mensaje: 'Alumno agregado correctamente' });
});

alumnosRoutes.put('/actualizar', async (c) => {
  const body = alumnoSchema.parse(await c.req.json());
  await actualizarAlumno(body);
  return c.text('Alumno actualizado correctamente');
});

alumnosRoutes.delete('/eliminar/:codigo', async (c) => {
  const codigo = c.req.param('codigo');
  await eliminarAlumnoPorCodigo(codigo);
  return c.text('Alumno eliminado correctamente por código');
});

alumnosRoutes.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const sql = getSql();
  await sql`DELETE FROM public.alumno WHERE id = ${id}`;
  return c.text('Alumno eliminado correctamente');
});

alumnosRoutes.get('/buscar/:codigo', async (c) => {
  const codigo = c.req.param('codigo');
  const alumno = await buscarAlumnoPorCodigo(codigo);
  if (!alumno) {
    return c.body(null, 404);
  }
  return c.json(alumno);
});

async function buscarCoincidenciasHandler(query: string, limitRaw?: string) {
  const texto = query.trim();
  if (!texto) {
    return [];
  }
  const parsedLimit = limitRaw ? Number(limitRaw) : 20;
  const limiteSeguro = Math.max(1, Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 20, 20));
  const likeQuery = `%${texto.replace(/\s+/g, '%')}%`;
  const sql = getSql();

  const rows = await sql`
    SELECT a.cod_alumno, a.nombre, a.apellido,
           f.nombre AS facultad, e.especialidad AS especialidad, s.situacion AS situacion
    FROM public.alumno a
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.especialidad e ON e.id = a.id_especialidad
    JOIN public.situacion_alumno s ON s.id = a.id_situacion
    WHERE a.cod_alumno ILIKE ${likeQuery}
       OR CONCAT(a.nombre, ' ', a.apellido) ILIKE ${likeQuery}
       OR CONCAT(a.apellido, ' ', a.nombre) ILIKE ${likeQuery}
    ORDER BY a.apellido ASC, a.nombre ASC
    LIMIT ${limiteSeguro}
  `;
  return rows.map((r) => ({
    codigoAlumno: String(r.cod_alumno),
    nombreAlumno: String(r.nombre),
    apellidoAlumno: String(r.apellido),
    facultad: String(r.facultad),
    especialidad: String(r.especialidad),
    situacion: String(r.situacion),
  }));
}

alumnosRoutes.get('/buscar', async (c) => {
  return c.json(
    await buscarCoincidenciasHandler(c.req.query('query') ?? '', c.req.query('limit')),
  );
});

alumnosRoutes.get('/buscar-parcial', async (c) => {
  return c.json(
    await buscarCoincidenciasHandler(c.req.query('query') ?? '', c.req.query('limit')),
  );
});

alumnosRoutes.get('/contar_total', async (c) => {
  const [row] = await getSql()`SELECT COUNT(*)::int AS total FROM public.alumno`;
  return c.json(toNum(row?.total, 0));
});

alumnosRoutes.get('/contar_pase_libre', async (c) => {
  const [row] = await getSql()`SELECT COUNT(*)::int AS total FROM public.pase_libre`;
  return c.json(toNum(row?.total, 0));
});

alumnosRoutes.get('/descargar_plantilla', async (c) => {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('PlantillaAlumnos');
  const headers = ['NRO', 'FACULTAD', 'ESPECIALIDAD', 'CODIGO', 'NOMBRE', 'SITUACION', 'CREDITOS', 'SEXO'];
  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length, { bgArgb: 'FFFFFFCC', fontArgb: 'FF006400' });

  sheet.addRow([1, 'FIIS', 'INGENIERIA DE SISTEMAS', 'COD-EJEMPLO', 'CASTRO-ROJAS-JOSE-CARLOS', 'REGULAR', 120, 'Masculino']);

  const instrucciones = [
    'Ingrese datos según indicaciones:',
    '→ Facultad: Abreviatura (FIIS) o Código (I)',
    '→ Especialidad: Nombre exacto o Código (I2)',
    '→ Código: 8 dígitos y 1 letra (Ej: COD-EJEMPLO)',
    '→ Nombre: Puede usar guiones (-) o espacios para separar apellidos y nombres',
    '→ Situación: REGULAR, EGRESADO, etc.',
    '→ Créditos: número entero (puede dejarse vacío)',
    '→ Sexo: MASCULINO o FEMENINO (puede dejarse vacío)',
  ];
  for (let i = 0; i < instrucciones.length; i++) {
    sheet.getRow(i + 1).getCell(9).value = instrucciones[i];
  }

  autoSizeWorksheet(sheet, 9);
  const buffer = await workbookToBuffer(wb);
  return sendXlsxBuffer(c, buffer, 'plantilla_registro_alumnos.xlsx');
});

alumnosRoutes.post('/cargar_excel', async (c) => {
  const { worksheet } = await parseMultipartWorkbook(c);
  const expected = ['NRO', 'FACULTAD', 'ESPECIALIDAD', 'CODIGO', 'NOMBRE', 'SITUACION'];
  const headerRow = worksheet.getRow(1);

  const invalidFormatPayload = {
    mensaje: 'Formato de Archivo incorrecto',
    errores: ['Formato de Archivo incorrecto'],
    errores_filas: [],
    errores_detalle: [],
    ok: false,
    total_errores: 1,
  };

  if (headerRow.cellCount < expected.length) {
    return c.json(invalidFormatPayload);
  }
  for (let i = 0; i < expected.length; i++) {
    if (cellText(headerRow.getCell(i + 1)).toUpperCase() !== expected[i]) {
      return c.json(invalidFormatPayload);
    }
  }

  const hasCreditosCol = headerRow.cellCount > 6;
  const hasSexoCol = headerRow.cellCount > 7;
  const sql = getSql();
  const [facultades, especialidades, situaciones] = await Promise.all([
    sql`SELECT id, codigo, abreviatura FROM public.facultad`,
    sql`SELECT id, codigo, especialidad, id_facultad FROM public.especialidad`,
    sql`SELECT id, situacion FROM public.situacion_alumno`,
  ]);

  const errores: string[] = [];

  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    const codigoAlumno = cellText(row.getCell(4)).replace(/\u00A0/g, '').trim().toUpperCase();
    if (!codigoAlumno) continue;

    try {
      const facValor = cellText(row.getCell(2)).replace(/\u00A0/g, '').trim();
      const espeValor = cellText(row.getCell(3)).replace(/\u00A0/g, '').trim();
      const nombreCompleto = cellText(row.getCell(5)).replace(/\s+/g, ' ').trim();
      const situacionNombre = cellText(row.getCell(6)).trim();

      let creditos: number | null = null;
      if (hasCreditosCol) {
        const credRaw = cellText(row.getCell(7));
        if (credRaw) {
          const parsed = Number(credRaw);
          if (Number.isFinite(parsed)) creditos = Math.trunc(parsed);
        }
      }

      let sexo: string | null = null;
      if (hasSexoCol) {
        const sexoNorm = normalizarTexto(cellText(row.getCell(8)));
        if (sexoNorm === 'masculino' || sexoNorm === 'm') sexo = 'Masculino';
        else if (sexoNorm === 'femenino' || sexoNorm === 'f') sexo = 'Femenino';
      }

      const { apellido, nombre } = separarApellidoYNombre(nombreCompleto);
      const namePattern = /^[\p{L}'-]+(?:[ \-'][\p{L}'-]+)*$/u;
      if (!namePattern.test(nombre)) {
        throw new Error('El nombre solo debe contener letras, espacios, guiones o apostrofes.');
      }
      if (!namePattern.test(apellido)) {
        throw new Error('El apellido solo debe contener letras, espacios, guiones o apostrofes.');
      }

      const facNorm = normalizarTexto(facValor);
      const facultad = facultades.find(
        (f) => normalizarTexto(String(f.codigo)) === facNorm || normalizarTexto(String(f.abreviatura)) === facNorm,
      );
      if (!facultad) throw new Error(`Facultad '${facValor}' no encontrada.`);

      const espeNorm = normalizarTexto(espeValor);
      const especialidad = especialidades.find(
        (e) => normalizarTexto(String(e.codigo)) === espeNorm || normalizarTexto(String(e.especialidad)) === espeNorm,
      );
      if (!especialidad) throw new Error(`Especialidad '${espeValor}' no encontrada.`);
      if (toNum(especialidad.id_facultad) !== toNum(facultad.id)) {
        throw new Error(`Especialidad '${espeValor}' no pertenece a la facultad '${facValor}'.`);
      }

      const sitNorm = normalizarTexto(situacionNombre);
      const situacion = situaciones.find((s) => normalizarTexto(String(s.situacion)) === sitNorm);
      if (!situacion) throw new Error(`Situación '${situacionNombre}' no encontrada.`);

      const [existing] = await sql`
        SELECT id FROM public.alumno WHERE cod_alumno = ${codigoAlumno} LIMIT 1
      `;
      if (existing) {
        await sql`
          UPDATE public.alumno
          SET nombre = ${capitalizarNombreCompleto(nombre)},
              apellido = ${capitalizarNombreCompleto(apellido)},
              id_facultad = ${toNum(facultad.id)},
              id_situacion = ${toNum(situacion.id)},
              id_especialidad = ${toNum(especialidad.id)},
              creditos = COALESCE(${creditos}, creditos),
              sexo = COALESCE(${sexo}, sexo)
          WHERE id = ${toNum(existing.id)}
        `;
      } else {
        await crearAlumno({
          codigoAlumno,
          nombreAlumno: nombre,
          apellidoAlumno: apellido,
          idFacultad: toNum(facultad.id),
          idSituacion: toNum(situacion.id),
          idEspecialidad: toNum(especialidad.id),
          creditos,
          sexo,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error inesperado';
      errores.push(`Error en la fila ${r}: ${msg}`);
    }
  }

  const erroresFilas: number[] = [];
  const erroresDetalle: Array<Record<string, unknown>> = [];
  const filaRe = /fila\s*(\d+)\s*:\s*(.*)/i;

  for (const s of errores) {
    const m = filaRe.exec(s);
    if (m) {
      const fila = Number(m[1]);
      erroresFilas.push(fila);
      erroresDetalle.push({ fila, mensaje: m[2].trim() });
    } else {
      erroresDetalle.push({ mensaje: s });
    }
  }

  if (errores.length === 0) {
    return c.json({
      mensaje: 'Todos los alumnos fueron registrados correctamente.',
      errores: [],
      errores_filas: [],
      errores_detalle: [],
      ok: true,
      total_errores: 0,
    });
  }

  return c.json({
    mensaje: 'Algunos registros no pudieron ser cargados.',
    errores,
    errores_filas: erroresFilas,
    errores_detalle: erroresDetalle,
    ok: false,
    total_errores: errores.length,
  });
});
