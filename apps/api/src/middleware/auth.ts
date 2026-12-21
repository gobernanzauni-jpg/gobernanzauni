import type { MiddlewareHandler } from 'hono';
import { eq } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { usuarios } from '../db/schema.js';
import { ForbiddenError, UnauthorizedError } from '../db/errors.js';
import { verifyUserToken, type AppJwtClaims } from '../lib/jwt.js';
import { toLimaParts, addDaysToDateString } from '../lib/time.js';

export interface AuthUser {
  id: number;
  username: string;
  rol: string;
  nombre: string;
  apellido: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    authUser: AuthUser;
    jwtClaims: AppJwtClaims;
  }
}

const SESSION_WINDOW_MINUTES = 30;
const THROTTLE_REMAINING_MINUTES = 25;

function addMinutesToLimaTimestamp(instant: Date, minutes: number): string {
  const shifted = new Date(instant.getTime() + minutes * 60_000);
  return toLimaParts(shifted).pgTimestamp;
}

function parsePgTimestampMs(ts: string | null): number | null {
  if (!ts) {
    return null;
  }
  const iso = ts.includes('T') ? ts : ts.replace(' ', 'T');
  const parsed = Date.parse(`${iso}-05:00`);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Validates Authorization: Bearer <jwt>, loads the user, and throttles token_expira_en updates.
 */
export const requireAuth: MiddlewareHandler = async (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Token de autenticación requerido.', 'TOKEN_MISSING');
  }

  const token = authHeader.slice(7).trim();
  let claims: AppJwtClaims;
  try {
    claims = await verifyUserToken(token);
  } catch {
    throw new UnauthorizedError('Tu sesión ha expirado. Vuelve a iniciar sesión.', 'TOKEN_EXPIRED');
  }

  const db = getDb();
  const [user] = await db
    .select({
      id: usuarios.id,
      username: usuarios.username,
      rol: usuarios.rol,
      nombre: usuarios.nombre,
      apellido: usuarios.apellido,
      tokenExpiraEn: usuarios.tokenExpiraEn,
    })
    .from(usuarios)
    .where(eq(usuarios.username, claims.sub))
    .limit(1);

  if (!user) {
    throw new UnauthorizedError('Usuario no encontrado.', 'TOKEN_INVALID');
  }

  c.set('authUser', {
    id: user.id,
    username: user.username,
    rol: user.rol,
    nombre: user.nombre,
    apellido: user.apellido,
  });
  c.set('jwtClaims', claims);

  // Throttle session heartbeat writes to at most once every ~5 minutes per user
  const path = c.req.path;
  if (!path.startsWith('/api/auth/')) {
    const now = new Date();
    const expMs = parsePgTimestampMs(user.tokenExpiraEn);
    const thresholdMs = now.getTime() + THROTTLE_REMAINING_MINUTES * 60_000;
    if (expMs === null || expMs < thresholdMs) {
      const nextExp = addMinutesToLimaTimestamp(now, SESSION_WINDOW_MINUTES);
      await db
        .update(usuarios)
        .set({ tokenExpiraEn: nextExp })
        .where(eq(usuarios.id, user.id))
        .catch(() => undefined);
    }
  }

  await next();
};

/**
 * Enforces that the authenticated user has one of the allowed roles.
 */
export function requireRoles(...roles: Array<'ADMINISTRADOR' | 'USUARIO'>): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('authUser');
    if (!user) {
      throw new UnauthorizedError('No autenticado.');
    }
    if (!roles.includes(user.rol as 'ADMINISTRADOR' | 'USUARIO')) {
      throw new ForbiddenError('No tienes permisos para acceder a este recurso.');
    }
    await next();
  };
}

export { addDaysToDateString };
