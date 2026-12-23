import type { MiddlewareHandler } from 'hono';
import { getSql, toNum } from '../db/client.js';
import { UnauthorizedError } from '../db/errors.js';
import { verifyUserToken, type AppJwtClaims } from '../lib/jwt.js';

export interface StudentAuthUser {
  id: number;
  codAlumno: string;
  nombre: string;
  apellido: string;
  jti: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    studentAuth: StudentAuthUser;
  }
}

/**
 * Verifies Authorization: Bearer <jwt> for role ESTUDIANTE and enforces
 * single active session per student using `public.alumno.active_session_jti`.
 */
export const requireStudentAuth: MiddlewareHandler = async (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Token de estudiante requerido.', 'TOKEN_MISSING');
  }

  const token = authHeader.slice(7).trim();
  let claims: AppJwtClaims;
  try {
    claims = await verifyUserToken(token);
  } catch {
    throw new UnauthorizedError('Tu sesión ha expirado. Vuelve a iniciar sesión.', 'TOKEN_EXPIRED');
  }

  if (claims.rol !== 'ESTUDIANTE' || !claims.jti) {
    throw new UnauthorizedError('Token inválido para estudiante.', 'TOKEN_INVALID');
  }

  const [row] = claims.studentId
    ? await getSql()`
        SELECT id, cod_alumno, nombre, apellido, active_session_jti
        FROM public.alumno
        WHERE id = ${Number(claims.studentId)}
        LIMIT 1
      `
    : await getSql()`
        SELECT id, cod_alumno, nombre, apellido, active_session_jti
        FROM public.alumno
        WHERE cod_alumno = ${claims.sub.toUpperCase()}
        LIMIT 1
      `;

  if (!row) {
    throw new UnauthorizedError('Estudiante no encontrado.', 'TOKEN_INVALID');
  }

  if (!row.active_session_jti || String(row.active_session_jti) !== claims.jti) {
    throw new UnauthorizedError(
      'Se inició sesión en otro dispositivo. Vuelve a ingresar.',
      'SESSION_REPLACED',
    );
  }

  c.set('studentAuth', {
    id: toNum(row.id),
    codAlumno: String(row.cod_alumno),
    nombre: String(row.nombre),
    apellido: String(row.apellido),
    jti: claims.jti,
  });
  c.set('jwtClaims', claims);

  await next();
};
