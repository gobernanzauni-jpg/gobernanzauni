import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../db/errors.js';

export interface AlumnoInput {
  codigoAlumno: string;
  nombreAlumno: string;
  apellidoAlumno: string;
  idFacultad: number;
  idSituacion: number;
  idEspecialidad: number;
  creditos?: number | null;
  sexo?: string | null;
}

const NAME_REGEX = /^[\p{L}'-]+(?:[ \-'][\p{L}'-]+)*$/u;
const CODE_REGEX = /^[A-Z0-9]{9}$/;
const PREPOSICIONES = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'SAN', 'SANTA']);

export function capitalizarNombreCompleto(input: string): string {
  if (!input || !input.trim()) return '';
  return input
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word) =>
      word.includes('-')
        ? word
            .split('-')
            .map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : ''))
            .join('-')
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

export function normalizarTexto(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Splits a full name string ("APELLIDO1 APELLIDO2 NOMBRES...") preserving Spanish prepositions.
 */
export function separarApellidoYNombre(nombreCompletoRaw: string): {
  apellido: string;
  nombre: string;
} {
  const normalized = nombreCompletoRaw
    .normalize('NFC')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC');

  const limpio = normalized.replace(/[-\s]+/g, '-').toUpperCase().trim();
  const partes = limpio.split('-').filter(Boolean);

  const apellidoTokens: string[] = [];
  const nombreTokens: string[] = [];

  let idx = 0;
  let nonPreCount = 0;
  while (idx < partes.length && nonPreCount < 2) {
    const token = partes[idx];
    apellidoTokens.push(token);
    if (!PREPOSICIONES.has(token)) {
      nonPreCount++;
    }
    idx++;
  }
  while (idx < partes.length) {
    nombreTokens.push(partes[idx]);
    idx++;
  }

  if (apellidoTokens.length === 0 || nombreTokens.length === 0) {
    throw new BadRequestError('No se pudo separar correctamente apellido y nombre.');
  }

  return {
    apellido: apellidoTokens.join(' '),
    nombre: nombreTokens.join(' '),
  };
}

export function mapAlumnoRow(r: Record<string, unknown>) {
  return {
    id: toNum(r.id),
    codigoAlumno: String(r.cod_alumno),
    nombreAlumno: String(r.nombre),
    apellidoAlumno: String(r.apellido),
    facultad: {
      id: toNum(r.fac_id),
      nombre: String(r.fac_nombre),
      abreviatura: String(r.fac_abreviatura),
      codigo: String(r.fac_codigo),
    },
    situacion: {
      id: toNum(r.sit_id),
      situacion: String(r.sit_situacion),
    },
    especialidad: {
      id: toNum(r.esp_id),
      especialidad: String(r.esp_nombre),
      codigo: String(r.esp_codigo),
    },
    creditos: r.creditos === null || r.creditos === undefined ? null : toNum(r.creditos),
    sexo: r.sexo === null || r.sexo === undefined ? null : String(r.sexo),
  };
}

export async function obtenerAlumnos() {
  const sql = getSql();
  const rows = await sql`
    SELECT a.id, a.cod_alumno, a.nombre, a.apellido, a.creditos, a.sexo,
           f.id AS fac_id, f.nombre AS fac_nombre, f.abreviatura AS fac_abreviatura, f.codigo AS fac_codigo,
           s.id AS sit_id, s.situacion AS sit_situacion,
           e.id AS esp_id, e.especialidad AS esp_nombre, e.codigo AS esp_codigo
    FROM public.alumno a
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno s ON s.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    ORDER BY a.id
  `;
  return rows.map((r) => mapAlumnoRow(r));
}

export async function buscarAlumnoPorCodigo(codigo: string) {
  const sql = getSql();
  const [row] = await sql`
    SELECT a.id, a.cod_alumno, a.nombre, a.apellido, a.creditos, a.sexo,
           f.id AS fac_id, f.nombre AS fac_nombre, f.abreviatura AS fac_abreviatura, f.codigo AS fac_codigo,
           s.id AS sit_id, s.situacion AS sit_situacion,
           e.id AS esp_id, e.especialidad AS esp_nombre, e.codigo AS esp_codigo
    FROM public.alumno a
    JOIN public.facultad f ON f.id = a.id_facultad
    JOIN public.situacion_alumno s ON s.id = a.id_situacion
    JOIN public.especialidad e ON e.id = a.id_especialidad
    WHERE UPPER(a.cod_alumno) = ${codigo.toUpperCase()}
    LIMIT 1
  `;
  return row ? mapAlumnoRow(row) : null;
}

export async function crearAlumno(input: AlumnoInput): Promise<void> {
  const codigo = input.codigoAlumno.toUpperCase().trim();
  if (!CODE_REGEX.test(codigo)) {
    throw new BadRequestError(
      'El código debe tener exactamente 9 caracteres alfanuméricos en mayúscula (Ej: COD-EJEMPLO).',
    );
  }
  if (!NAME_REGEX.test(input.nombreAlumno)) {
    throw new BadRequestError('El nombre solo debe contener letras, espacios, guiones o apostrofes.');
  }
  if (!NAME_REGEX.test(input.apellidoAlumno)) {
    throw new BadRequestError('El apellido solo debe contener letras, espacios, guiones o apostrofes.');
  }

  const sql = getSql();
  const [existing] = await sql`
    SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1
  `;
  if (existing) {
    throw new ConflictError('El código de alumno ya está registrado');
  }

  const [[fac], [sit], [esp]] = await Promise.all([
    sql`SELECT id FROM public.facultad WHERE id = ${input.idFacultad} LIMIT 1`,
    sql`SELECT id FROM public.situacion_alumno WHERE id = ${input.idSituacion} LIMIT 1`,
    sql`SELECT id FROM public.especialidad WHERE id = ${input.idEspecialidad} LIMIT 1`,
  ]);
  if (!fac) throw new NotFoundError('Facultad no encontrada.');
  if (!sit) throw new NotFoundError('Situación del alumno no encontrada.');
  if (!esp) throw new NotFoundError('Especialidad no encontrada.');

  await sql`
    INSERT INTO public.alumno (cod_alumno, nombre, apellido, id_facultad, id_situacion, id_especialidad, creditos, sexo)
    VALUES (
      ${codigo},
      ${capitalizarNombreCompleto(input.nombreAlumno)},
      ${capitalizarNombreCompleto(input.apellidoAlumno)},
      ${input.idFacultad},
      ${input.idSituacion},
      ${input.idEspecialidad},
      ${input.creditos ?? null},
      ${input.sexo ?? null}
    )
  `;
}

export async function actualizarAlumno(input: AlumnoInput): Promise<void> {
  const codigo = input.codigoAlumno.toUpperCase().trim();
  if (!NAME_REGEX.test(input.nombreAlumno)) {
    throw new BadRequestError('El nombre solo debe contener letras, espacios, guiones o apostrofes.');
  }
  if (!NAME_REGEX.test(input.apellidoAlumno)) {
    throw new BadRequestError('El apellido solo debe contener letras, espacios, guiones o apostrofes.');
  }

  const sql = getSql();
  const [[alum], [fac], [sit], [esp]] = await Promise.all([
    sql`SELECT id FROM public.alumno WHERE cod_alumno = ${codigo} LIMIT 1`,
    sql`SELECT id FROM public.facultad WHERE id = ${input.idFacultad} LIMIT 1`,
    sql`SELECT id FROM public.situacion_alumno WHERE id = ${input.idSituacion} LIMIT 1`,
    sql`SELECT id FROM public.especialidad WHERE id = ${input.idEspecialidad} LIMIT 1`,
  ]);
  if (!alum) throw new NotFoundError('Alumno no encontrado.');
  if (!fac) throw new NotFoundError('Facultad no encontrada.');
  if (!sit) throw new NotFoundError('Situación del alumno no encontrada.');
  if (!esp) throw new NotFoundError('Especialidad no encontrada.');

  await sql`
    UPDATE public.alumno
    SET nombre = ${capitalizarNombreCompleto(input.nombreAlumno)},
        apellido = ${capitalizarNombreCompleto(input.apellidoAlumno)},
        id_facultad = ${input.idFacultad},
        id_situacion = ${input.idSituacion},
        id_especialidad = ${input.idEspecialidad},
        creditos = ${input.creditos ?? null},
        sexo = ${input.sexo ?? null}
    WHERE id = ${toNum(alum.id)}
  `;
}

export async function eliminarAlumnoPorCodigo(codigo: string): Promise<void> {
  const upper = codigo.toUpperCase();
  const sql = getSql();
  const [alum] = await sql`SELECT id FROM public.alumno WHERE cod_alumno = ${upper} LIMIT 1`;
  if (!alum) {
    throw new NotFoundError('Alumno no encontrado.');
  }

  const [[pase], [sanc]] = await Promise.all([
    sql`SELECT id FROM public.pase_libre WHERE cod_alumno = ${upper} LIMIT 1`,
    sql`SELECT id FROM public.sanciones WHERE cod_alumno = ${upper} LIMIT 1`,
  ]);

  if (pase && sanc) {
    throw new BadRequestError('No se puede eliminar: el alumno tiene pases libres y sanciones registradas.');
  }
  if (pase) {
    throw new BadRequestError('No se puede eliminar: el alumno tiene pases libres registrados.');
  }
  if (sanc) {
    throw new BadRequestError('No se puede eliminar: el alumno tiene sanciones registradas.');
  }

  await sql`DELETE FROM public.alumno WHERE id = ${toNum(alum.id)}`;
}
