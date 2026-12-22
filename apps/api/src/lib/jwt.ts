import { pathToFileURL } from 'node:url';
import type { JWTPayload } from 'jose' with { 'resolution-mode': 'import' };
import { getEnv } from '../env.js';

type JoseModule = typeof import('jose', { with: { 'resolution-mode': 'import' } });
let josePromise: Promise<JoseModule> | null = null;
function getJose(): Promise<JoseModule> {
  if (!josePromise) {
    try {
      const resolved = require.resolve('jose');
      josePromise = import(pathToFileURL(resolved).href) as Promise<JoseModule>;
    } catch {
      josePromise = import('jose');
    }
  }
  return josePromise;
}

export type UserRole = 'ADMINISTRADOR' | 'USUARIO' | 'ESTUDIANTE';

export interface AppJwtClaims extends JWTPayload {
  sub: string;
  rol: UserRole;
  nombre: string;
  apellido: string;
  studentId?: number;
  jti?: string;
}

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const STUDENT_TOKEN_TTL_SECONDS = 24 * 60 * 60;

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().JWT_SECRET);
}

/**
 * Signs an HS256 JWT matching the claims expected by comedorUNI-Frontend.
 */
export async function signUserToken(user: {
  username: string;
  rol: string;
  nombre: string;
  apellido: string;
}): Promise<string> {
  const { SignJWT } = await getJose();
  return new SignJWT({
    rol: user.rol,
    nombre: user.nombre,
    apellido: user.apellido,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.username)
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_TTL_SECONDS}s`)
    .sign(getSecretKey());
}

/**
 * Signs an HS256 JWT for the student mobile app with single-session `jti`.
 */
export async function signStudentToken(student: {
  studentId: number;
  codAlumno: string;
  nombre: string;
  apellido: string;
  jti: string;
}): Promise<string> {
  const { SignJWT } = await getJose();
  return new SignJWT({
    rol: 'ESTUDIANTE',
    nombre: student.nombre,
    apellido: student.apellido,
    studentId: student.studentId,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(student.codAlumno)
    .setJti(student.jti)
    .setIssuedAt()
    .setExpirationTime(`${STUDENT_TOKEN_TTL_SECONDS}s`)
    .sign(getSecretKey());
}

/**
 * Verifies an HS256 JWT and returns its typed claims.
 */
export async function verifyUserToken(token: string): Promise<AppJwtClaims> {
  const { jwtVerify } = await getJose();
  const { payload } = await jwtVerify(token, getSecretKey(), {
    algorithms: ['HS256'],
  });

  if (typeof payload.sub !== 'string' || typeof payload.rol !== 'string') {
    throw new Error('JWT missing required claims');
  }

  return payload as AppJwtClaims;
}
