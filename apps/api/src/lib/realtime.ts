import { EventEmitter } from 'node:events';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { verifyUserToken } from './jwt.js';

export interface ProgramacionRealtimeEnvelope<T> {
  idProgramacion: number;
  idTipoServicio: number | null;
  fechaProgramacion: string;
  idArea: number | null;
  idTurnoProgramado: number | null;
  tipoEvento: string;
  data: T;
}

export interface RealtimeMessage {
  topic: string;
  event: string;
  payload: unknown;
}

export interface RealtimePublisher {
  broadcast(topic: string, event: string, payload: unknown): Promise<void>;
}

const bus = new EventEmitter();
// Allow many concurrent ERP tabs/screens without Node listener warnings.
bus.setMaxListeners(500);

/**
 * Native in-process EventEmitter publisher backed by Server-Sent Events (SSE)
 * on Render's persistent Node.js server.
 */
class SseBroadcastPublisher implements RealtimePublisher {
  async broadcast(topic: string, event: string, payload: unknown): Promise<void> {
    const message: RealtimeMessage = { topic, event, payload };
    bus.emit(topic, message);
  }
}

let publisherInstance: RealtimePublisher = new SseBroadcastPublisher();

export function setRealtimePublisher(custom: RealtimePublisher): void {
  publisherInstance = custom;
}

export function getRealtimePublisher(): RealtimePublisher {
  return publisherInstance;
}

export function subscribeTopic(
  topic: string,
  listener: (message: RealtimeMessage) => void,
): () => void {
  bus.on(topic, listener);
  return () => {
    bus.off(topic, listener);
  };
}

export async function publishChatMessage(dto: unknown): Promise<void> {
  await publisherInstance.broadcast('chat', 'mensaje', dto);
}

export async function publishProgramacionEvent<T>(
  programacion: { id: number; idTipoServicio: number | null; fechaProgramacion: string },
  event: 'updates' | 'raciones' | 'ultimosTickets',
  tipoEvento: string,
  data: T,
): Promise<void> {
  const envelope: ProgramacionRealtimeEnvelope<T> = {
    idProgramacion: programacion.id,
    idTipoServicio: programacion.idTipoServicio,
    fechaProgramacion: programacion.fechaProgramacion,
    idArea: null,
    idTurnoProgramado: null,
    tipoEvento,
    data,
  };
  await publisherInstance.broadcast(`programacion:${programacion.id}`, event, envelope);
}

export async function publishPoliticaUpdated(payload: unknown): Promise<void> {
  await publisherInstance.broadcast('politicas', 'politica_actualizada', payload);
}

const ALLOWED_TOPIC_RE = /^(chat|politicas|programacion:\d+)$/;

export const realtimeRoutes = new Hono();

/**
 * GET /api/realtime/stream?topic=chat|programacion:<id>
 * Server-Sent Events stream consumed by the ERP frontend (EventSource).
 */
realtimeRoutes.get('/stream', async (c) => {
  const topic = c.req.query('topic') ?? '';
  if (!ALLOWED_TOPIC_RE.test(topic)) {
    return c.json({ message: 'Canal de tiempo real inválido.', code: 'INVALID_TOPIC' }, 400);
  }

  const authHeader = c.req.header('Authorization');
  const token =
    c.req.query('token') ||
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!token) {
    return c.json({ message: 'Token requerido para tiempo real.', code: 'TOKEN_MISSING' }, 401);
  }
  try {
    const claims = await verifyUserToken(token);
    if (topic === 'chat' && claims.rol === 'ESTUDIANTE') {
      return c.json({ message: 'Canal no autorizado para estudiantes.', code: 'FORBIDDEN' }, 403);
    }
  } catch {
    return c.json({ message: 'Token inválido o expirado.', code: 'TOKEN_INVALID' }, 401);
  }

  return streamSSE(c, async (stream) => {
    let closed = false;

    const sendEvent = async (msg: RealtimeMessage) => {
      if (closed) return;
      try {
        await stream.writeSSE({
          event: msg.event,
          data: JSON.stringify(msg.payload),
        });
      } catch {
        closed = true;
      }
    };

    const unsubscribe = subscribeTopic(topic, (msg) => {
      void sendEvent(msg);
    });

    const heartbeat = setInterval(() => {
      if (closed) return;
      void stream
        .writeSSE({ event: 'ping', data: String(Date.now()) })
        .catch(() => {
          closed = true;
        });
    }, 25_000);

    stream.onAbort(() => {
      closed = true;
      clearInterval(heartbeat);
      unsubscribe();
    });

    await stream.writeSSE({ event: 'ready', data: JSON.stringify({ topic }) });

    while (!closed) {
      await stream.sleep(10_000);
    }

    clearInterval(heartbeat);
    unsubscribe();
  });
});
