import { Hono } from 'hono';
import { setCookie } from 'hono/cookie';
import bcrypt from 'bcryptjs';
import { and, eq, gt, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { usuarios } from '../../db/schema.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../db/errors.js';
import { getEnv } from '../../env.js';
import { signUserToken, verifyUserToken } from '../../lib/jwt.js';
import { toLimaParts } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

const loginSchema = z.object({
  username: z.string().min(1, 'El usuario es obligatorio.'),
  password: z.string().min(1, 'La contraseña es obligatoria.'),
});

const changePasswordSchema = z.object({
  newPassword: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres.'),
});

function addMinutesLima(minutes: number): string {
  return toLimaParts(new Date(Date.now() + minutes * 60_000)).pgTimestamp;
}

export const authRoutes = new Hono();

async function handleLogin(rawBody: unknown) {
  const { username, password } = loginSchema.parse(rawBody);
  const db = getDb();

  const [user] = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.username, username))
    .limit(1);

  if (!user) {
    throw new UnauthorizedError('Usuario o contraseña incorrectos');
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    throw new UnauthorizedError('Usuario o contraseña incorrectos');
  }

  const jwt = await signUserToken({
    username: user.username,
    rol: user.rol,
    nombre: user.nombre,
    apellido: user.apellido,
  });

  // Multisesión: registra actividad reciente sin invalidar sesiones previas
  await db
    .update(usuarios)
    .set({
      currentToken: jwt,
      tokenExpiraEn: addMinutesLima(30),
    })
    .where(eq(usuarios.id, user.id));

  return {
    jwt,
    contrasenaPorDefecto: user.contrasenaPorDefecto,
  };
}

authRoutes.post('/login', async (c) => {
  const body = await c.req.json();
  const { jwt, contrasenaPorDefecto } = await handleLogin(body);

  setCookie(c, 'jwt_token', jwt, {
    httpOnly: true,
    secure: getEnv().COOKIE_SECURE,
    path: '/',
    maxAge: 8 * 60 * 60,
    sameSite: 'Lax',
  });

  return c.json({ token: jwt, contrasenaPorDefecto });
});

authRoutes.post('/login/forzar', async (c) => {
  const body = await c.req.json();
  const { jwt, contrasenaPorDefecto } = await handleLogin(body);

  setCookie(c, 'jwt_token', jwt, {
    httpOnly: true,
    secure: getEnv().COOKIE_SECURE,
    path: '/',
    maxAge: 8 * 60 * 60,
    sameSite: 'Lax',
  });

  return c.json({ token: jwt, contrasenaPorDefecto });
});

authRoutes.post('/logout', async (c) => {
  const queryToken = c.req.query('token');
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const tokenToCheck = queryToken || bearerToken;

  let username: string | null = null;
  if (tokenToCheck) {
    try {
      const claims = await verifyUserToken(tokenToCheck);
      username = claims.sub;
    } catch {
      // Ignorar token inválido/expirado en logout
    }
  }

  if (username) {
    const db = getDb();
    const [user] = await db
      .select({ id: usuarios.id, currentToken: usuarios.currentToken })
      .from(usuarios)
      .where(eq(usuarios.username, username))
      .limit(1);

    if (user && (!queryToken || queryToken === user.currentToken)) {
      await db
        .update(usuarios)
        .set({ currentToken: null, tokenExpiraEn: null })
        .where(eq(usuarios.id, user.id));
    }
  }

  setCookie(c, 'jwt_token', '', {
    httpOnly: true,
    secure: getEnv().COOKIE_SECURE,
    path: '/',
    maxAge: 0,
    sameSite: 'Lax',
  });

  return c.json({ token: 'Logout exitoso', contrasenaPorDefecto: false });
});

authRoutes.get('/usuarios-en-linea', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const db = getDb();
  const nowLima = toLimaParts().pgTimestamp;
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usuarios)
    .where(and(isNotNull(usuarios.tokenExpiraEn), gt(usuarios.tokenExpiraEn, nowLima)));

  return c.json({ cantidad: Number(row?.count ?? 0) });
});

authRoutes.post('/change-password', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'), async (c) => {
  const authUser = c.get('authUser');
  const rawBody = await c.req.json();
  const parsed = changePasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message ?? 'La nueva contraseña debe tener al menos 8 caracteres.',
    );
  }

  const db = getDb();
  const [user] = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.username, authUser.username))
    .limit(1);

  if (!user) {
    throw new NotFoundError('Usuario no encontrado');
  }

  const hashedPassword = await bcrypt.hash(parsed.data.newPassword, 10);
  await db
    .update(usuarios)
    .set({
      password: hashedPassword,
      contrasenaPorDefecto: false,
    })
    .where(eq(usuarios.id, user.id));

  return c.json({ token: 'Contraseña cambiada con éxito.', contrasenaPorDefecto: false });
});
