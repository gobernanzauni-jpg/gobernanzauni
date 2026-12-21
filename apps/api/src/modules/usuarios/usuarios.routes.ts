import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import { asc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../db/client.js';
import { usuarios } from '../../db/schema.js';
import { ForbiddenError, NotFoundError } from '../../db/errors.js';
import { toLimaParts } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';

/**
 * Generates a cryptographically secure 14-character temporary password.
 */
export function generateTemporaryPassword(length = 14): string {
  const bytes = randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += TEMP_PASSWORD_ALPHABET[bytes[i] % TEMP_PASSWORD_ALPHABET.length];
  }
  return result;
}

const usuarioRequestSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio.'),
  apellido: z.string().trim().min(1, 'El apellido es obligatorio.'),
  username: z.string().trim().min(1, 'El username es obligatorio.'),
  rol: z.enum(['ADMINISTRADOR', 'USUARIO']),
});

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new NotFoundError('Usuario no encontrado.');
  }
  return id;
}

export const usuariosRoutes = new Hono();

usuariosRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR'));

usuariosRoutes.post('/', async (c) => {
  const input = usuarioRequestSchema.parse(await c.req.json());
  const db = getDb();

  const tempPassword = generateTemporaryPassword();
  const hashedPassword = await bcrypt.hash(tempPassword, 10);

  const [created] = await db
    .insert(usuarios)
    .values({
      nombre: input.nombre,
      apellido: input.apellido,
      username: input.username,
      password: hashedPassword,
      rol: input.rol,
      contrasenaPorDefecto: true,
    })
    .returning({
      id: usuarios.id,
      nombre: usuarios.nombre,
      apellido: usuarios.apellido,
      username: usuarios.username,
      rol: usuarios.rol,
    });

  return c.json(
    {
      ...created,
      temporaryPassword: tempPassword,
    },
    201,
  );
});

usuariosRoutes.get('/', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: usuarios.id,
      nombre: usuarios.nombre,
      apellido: usuarios.apellido,
      username: usuarios.username,
      rol: usuarios.rol,
    })
    .from(usuarios)
    .orderBy(asc(usuarios.id));

  return c.json(rows);
});

usuariosRoutes.get('/sesiones', async (c) => {
  const db = getDb();
  const nowLima = toLimaParts().pgTimestamp;

  const rows = await db
    .select({
      id: usuarios.id,
      nombre: usuarios.nombre,
      apellido: usuarios.apellido,
      username: usuarios.username,
      currentToken: usuarios.currentToken,
      tokenExpiraEn: usuarios.tokenExpiraEn,
    })
    .from(usuarios)
    .where(ne(usuarios.rol, 'ADMINISTRADOR'));

  const mapped = rows
    .map((u) => {
      const activo =
        u.currentToken !== null &&
        u.tokenExpiraEn !== null &&
        nowLima < u.tokenExpiraEn;
      return {
        id: u.id,
        nombre: u.nombre,
        apellido: u.apellido,
        username: u.username,
        activo,
        tokenExpiraEn: u.tokenExpiraEn,
      };
    })
    .sort((a, b) => Number(b.activo) - Number(a.activo));

  return c.json(mapped);
});

usuariosRoutes.get('/:id', async (c) => {
  const id = parseId(c.req.param('id'));
  const db = getDb();

  const [user] = await db
    .select({
      id: usuarios.id,
      nombre: usuarios.nombre,
      apellido: usuarios.apellido,
      username: usuarios.username,
      rol: usuarios.rol,
    })
    .from(usuarios)
    .where(eq(usuarios.id, id))
    .limit(1);

  if (!user) {
    throw new NotFoundError(`Usuario no encontrado con id: ${id}`);
  }
  return c.json(user);
});

usuariosRoutes.put('/:id', async (c) => {
  const id = parseId(c.req.param('id'));
  const input = usuarioRequestSchema.parse(await c.req.json());
  const db = getDb();

  const [updated] = await db
    .update(usuarios)
    .set({
      nombre: input.nombre,
      apellido: input.apellido,
      username: input.username,
      rol: input.rol,
    })
    .where(eq(usuarios.id, id))
    .returning({
      id: usuarios.id,
      nombre: usuarios.nombre,
      apellido: usuarios.apellido,
      username: usuarios.username,
      rol: usuarios.rol,
    });

  if (!updated) {
    throw new NotFoundError(`Usuario no encontrado con id: ${id}`);
  }
  return c.json(updated);
});

usuariosRoutes.delete('/:id', async (c) => {
  const id = parseId(c.req.param('id'));
  const db = getDb();

  const [deleted] = await db
    .delete(usuarios)
    .where(eq(usuarios.id, id))
    .returning({ id: usuarios.id });

  if (!deleted) {
    throw new NotFoundError(`Usuario no encontrado con id: ${id}`);
  }
  return c.body(null, 204);
});

usuariosRoutes.put('/:id/reset-password', async (c) => {
  const id = parseId(c.req.param('id'));
  const db = getDb();

  const tempPassword = generateTemporaryPassword();
  const hashedPassword = await bcrypt.hash(tempPassword, 10);

  const [updated] = await db
    .update(usuarios)
    .set({
      password: hashedPassword,
      contrasenaPorDefecto: true,
    })
    .where(eq(usuarios.id, id))
    .returning({ id: usuarios.id, username: usuarios.username });

  if (!updated) {
    throw new NotFoundError(`Usuario no encontrado con id: ${id}`);
  }

  return c.json({
    id: updated.id,
    username: updated.username,
    temporaryPassword: tempPassword,
  });
});

usuariosRoutes.post('/:id/cerrar-sesion', async (c) => {
  const id = parseId(c.req.param('id'));
  const db = getDb();

  const [user] = await db
    .select({ id: usuarios.id, rol: usuarios.rol })
    .from(usuarios)
    .where(eq(usuarios.id, id))
    .limit(1);

  if (!user) {
    throw new NotFoundError('Usuario no encontrado');
  }
  if (user.rol === 'ADMINISTRADOR') {
    throw new ForbiddenError('No se puede cerrar la sesión de un Administrador desde aquí.');
  }

  await db
    .update(usuarios)
    .set({ currentToken: null, tokenExpiraEn: null })
    .where(eq(usuarios.id, id));

  return c.json({ message: 'Sesión cerrada exitosamente' });
});
