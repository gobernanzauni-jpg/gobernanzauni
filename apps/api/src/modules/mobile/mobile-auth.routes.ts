import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Hono } from 'hono';
import { z } from 'zod';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError, UnauthorizedError } from '../../db/errors.js';
import { signStudentToken } from '../../lib/jwt.js';
import { requireStudentAuth } from '../../middleware/studentAuth.js';
import { getActivePeriod, getStudentFullProfile } from './mobile-comedor.service.js';

const studentLoginSchema = z.object({
  codigoUni: z.string().trim().min(7, 'Ingresa tu código UNI.'),
  password: z.string().min(1, 'Ingresa tu contraseña.'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres.'),
});

const deviceTokenSchema = z.object({
  deviceId: z.string().trim().min(1).max(120),
  platform: z.enum(['ANDROID', 'IOS']).default('ANDROID'),
  pushToken: z.string().trim().min(1),
});

export const mobileAuthRoutes = new Hono();

mobileAuthRoutes.post('/login', async (c) => {
  const parsed = studentLoginSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos de acceso inválidos.');
  }

  const codigo = parsed.data.codigoUni.toUpperCase();
  const sql = getSql();
  const [alumno] = await sql`
    SELECT id, cod_alumno, nombre, apellido, password_hash, must_change_password
    FROM public.alumno
    WHERE cod_alumno = ${codigo}
    LIMIT 1
  `;

  if (!alumno || !alumno.password_hash) {
    throw new UnauthorizedError('Código UNI o contraseña incorrectos.', 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(parsed.data.password, String(alumno.password_hash));
  if (!valid) {
    throw new UnauthorizedError('Código UNI o contraseña incorrectos.', 'INVALID_CREDENTIALS');
  }

  // Enforce single active session per student while loading period/token in parallel
  const jti = crypto.randomBytes(24).toString('hex');
  const studentId = toNum(alumno.id);
  const codAlumno = String(alumno.cod_alumno);
  const [, token, period] = await Promise.all([
    sql`
      UPDATE public.alumno
      SET active_session_jti = ${jti}, updated_at = NOW()
      WHERE id = ${studentId}
    `,
    signStudentToken({
      studentId,
      codAlumno,
      nombre: String(alumno.nombre),
      apellido: String(alumno.apellido),
      jti,
    }),
    getActivePeriod(sql),
  ]);

  const profile = await getStudentFullProfile(codAlumno, period.code, sql, period);

  return c.json({
    token,
    mustChangePassword: Boolean(alumno.must_change_password),
    period,
    ...profile,
  });
});

mobileAuthRoutes.post('/logout', requireStudentAuth, async (c) => {
  const student = c.get('studentAuth');
  await getSql()`
    UPDATE public.alumno
    SET active_session_jti = NULL, updated_at = NOW()
    WHERE id = ${student.id} AND active_session_jti = ${student.jti}
  `;
  return c.json({ ok: true });
});

mobileAuthRoutes.get('/me', requireStudentAuth, async (c) => {
  const student = c.get('studentAuth');
  const periodCode = c.req.query('period');
  const sql = getSql();
  const period = await getActivePeriod(sql, periodCode);
  const profile = await getStudentFullProfile(student.codAlumno, period.code, sql);
  return c.json({ period, ...profile });
});

mobileAuthRoutes.post('/change-password', requireStudentAuth, async (c) => {
  const student = c.get('studentAuth');
  const parsed = changePasswordSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Contraseña inválida.');
  }

  const sql = getSql();
  const [row] = await sql`
    SELECT password_hash FROM public.alumno WHERE id = ${student.id} LIMIT 1
  `;
  if (!row?.password_hash) {
    throw new UnauthorizedError('Cuenta sin contraseña configurada.');
  }
  const ok = await bcrypt.compare(parsed.data.currentPassword, String(row.password_hash));
  if (!ok) {
    throw new BadRequestError('La contraseña actual no es correcta.');
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await sql`
    UPDATE public.alumno
    SET password_hash = ${newHash}, must_change_password = FALSE, updated_at = NOW()
    WHERE id = ${student.id}
  `;
  return c.json({ ok: true, message: 'Contraseña actualizada correctamente.' });
});

mobileAuthRoutes.post('/device-token', requireStudentAuth, async (c) => {
  const student = c.get('studentAuth');
  const parsed = deviceTokenSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Datos de dispositivo inválidos.');
  }

  await getSql()`
    INSERT INTO core.device_registration (student_code, device_id, platform, push_token, active, updated_at)
    VALUES (${student.codAlumno}, ${parsed.data.deviceId}, ${parsed.data.platform}, ${parsed.data.pushToken}, TRUE, NOW())
    ON CONFLICT (student_code, device_id) DO UPDATE SET
      platform = EXCLUDED.platform,
      push_token = EXCLUDED.push_token,
      active = TRUE,
      updated_at = NOW()
  `;

  return c.json({ ok: true });
});
