import { Hono } from 'hono';
import { getSql } from './db/client.js';
import { createCorsMiddleware } from './middleware/cors.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { usuariosRoutes } from './modules/usuarios/usuarios.routes.js';
import {
  areaRoutes,
  configEmisionRoutes,
  especialidadRoutes,
  facultadRoutes,
  menuRoutes,
  situacionRoutes,
  tipoServicioRoutes,
  turnoRoutes,
} from './modules/catalogos/catalogos.routes.js';
import { racionesRoutes } from './modules/raciones/raciones.routes.js';
import { alumnosRoutes } from './modules/alumnos/alumnos.routes.js';
import { sancionesRoutes } from './modules/sanciones/sanciones.routes.js';
import { chatRoutes } from './modules/chat/chat.routes.js';
import { pasesLibresRoutes } from './modules/pases-libres/pases-libres.routes.js';
import { programacionRoutes } from './modules/programacion/programacion.routes.js';
import { ticketsRoutes } from './modules/tickets/tickets.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { estadoTicketRoutes } from './modules/estado-ticket/estado-ticket.routes.js';
import { historialRoutes } from './modules/historial/historial.routes.js';
import { historicoRoutes } from './modules/historico/historico.routes.js';
import { mobileAuthRoutes } from './modules/mobile/mobile-auth.routes.js';
import { mobileComedorRoutes } from './modules/mobile/mobile-comedor.routes.js';
import { comedorPoliticasRoutes } from './modules/comedor-politicas/politicas.routes.js';
import { transportesRoutes } from './modules/transportes/transportes.routes.js';
import { mobileTransportesRoutes } from './modules/transportes/mobile-transportes.routes.js';
import { realtimeRoutes } from './lib/realtime.js';

const app = new Hono();

app.use('*', createCorsMiddleware());
app.onError(globalErrorHandler);

async function healthHandler() {
  const sql = getSql();
  await sql`SELECT 1`;
  return { status: 'UP' };
}

app.get('/actuator/health', async (c) => {
  const payload = await healthHandler();
  return c.json(payload);
});

app.get('/api/health', async (c) => {
  const payload = await healthHandler();
  return c.json(payload);
});

app.route('/api/auth', authRoutes);
app.route('/api/admin/usuarios', usuariosRoutes);
app.route('/api/facultad', facultadRoutes);
app.route('/api/especialidad', especialidadRoutes);
app.route('/api/situacion', situacionRoutes);
app.route('/api/tipo_servicio', tipoServicioRoutes);
app.route('/api/area', areaRoutes);
app.route('/api/turno', turnoRoutes);
app.route('/api/config-emision', configEmisionRoutes);
app.route('/api/menu', menuRoutes);
app.route('/api/raciones', racionesRoutes);
app.route('/api/alumno', alumnosRoutes);
app.route('/api/sanciones', sancionesRoutes);
app.route('/api/chat', chatRoutes);
app.route('/api/pases_libres', pasesLibresRoutes);
app.route('/api/programacion', programacionRoutes);
app.route('/api/ticket', ticketsRoutes);
app.route('/api/dashboard', dashboardRoutes);
app.route('/api/estado_ticket', estadoTicketRoutes);
app.route('/api/historial', historialRoutes);
app.route('/api/historico', historicoRoutes);
app.route('/api/comedor', comedorPoliticasRoutes);
app.route('/api/mobile/auth', mobileAuthRoutes);
app.route('/api/mobile/comedor', mobileComedorRoutes);
app.route('/api/transportes', transportesRoutes);
app.route('/api/mobile/transportes', mobileTransportesRoutes);
app.route('/api/realtime', realtimeRoutes);

export default app;
