import { Hono } from 'hono';
import { z } from 'zod';
import { getSql, toNum } from '../../db/client.js';
import { BadRequestError } from '../../db/errors.js';
import { publishChatMessage } from '../../lib/realtime.js';
import { toLimaParts } from '../../lib/time.js';
import { requireAuth, requireRoles } from '../../middleware/auth.js';

const chatSchema = z.object({
  mensaje: z.string(),
});

function calcularIniciales(nombre: string, apellido: string): string {
  const i1 = nombre ? nombre.charAt(0).toUpperCase() : '';
  const i2 = apellido ? apellido.charAt(0).toUpperCase() : '';
  return `${i1}${i2}`;
}

export const chatRoutes = new Hono();
chatRoutes.use('*', requireAuth, requireRoles('ADMINISTRADOR', 'USUARIO'));

chatRoutes.get('/mensajes', async (c) => {
  const sql = getSql();
  const rows = await sql`
    SELECT mc.id, mc.mensaje, mc.fecha_envio::text AS fecha_envio,
           u.id AS id_usuario, u.nombre, u.apellido, u.username
    FROM public.mensaje_chat mc
    JOIN public.usuarios u ON u.id = mc.id_usuario
    ORDER BY mc.fecha_envio DESC
    LIMIT 50
  `;
  const reversed = [...rows].reverse();
  return c.json(
    reversed.map((r) => ({
      id: toNum(r.id),
      mensaje: String(r.mensaje),
      nombreCompleto: `${r.nombre} ${r.apellido}`,
      username: String(r.username),
      iniciales: calcularIniciales(String(r.nombre), String(r.apellido)),
      fechaEnvio: String(r.fecha_envio).replace(' ', 'T'),
      idUsuario: toNum(r.id_usuario),
    })),
  );
});

chatRoutes.post('/enviar', async (c) => {
  const body = chatSchema.parse(await c.req.json());
  let texto = body.mensaje;
  if (!texto || !texto.trim()) {
    throw new BadRequestError('El mensaje no puede estar vacío.');
  }
  if (texto.length > 500) {
    texto = texto.slice(0, 500);
  }

  const user = c.get('authUser');
  const sql = getSql();
  const nowLima = toLimaParts().pgTimestamp;

  const [created] = await sql`
    INSERT INTO public.mensaje_chat (mensaje, fecha_envio, id_usuario)
    VALUES (${texto}, ${nowLima}::timestamp, ${user.id})
    RETURNING id, mensaje, fecha_envio::text AS fecha_envio
  `;

  const dto = {
    id: toNum(created.id),
    mensaje: String(created.mensaje),
    nombreCompleto: `${user.nombre} ${user.apellido}`,
    username: user.username,
    iniciales: calcularIniciales(user.nombre, user.apellido),
    fechaEnvio: String(created.fecha_envio).replace(' ', 'T'),
    idUsuario: user.id,
  };

  await publishChatMessage(dto);
  return c.json(dto);
});
