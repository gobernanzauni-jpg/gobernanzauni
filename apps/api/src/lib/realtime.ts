import { getEnv } from '../env.js';

export interface ProgramacionRealtimeEnvelope<T> {
  idProgramacion: number;
  idTipoServicio: number | null;
  fechaProgramacion: string;
  idArea: number | null;
  idTurnoProgramado: number | null;
  tipoEvento: string;
  data: T;
}

export interface RealtimePublisher {
  broadcast(topic: string, event: string, payload: unknown): Promise<void>;
}

/**
 * Stateless Supabase Realtime REST broadcast publisher for serverless functions.
 */
class SupabaseBroadcastPublisher implements RealtimePublisher {
  async broadcast(topic: string, event: string, payload: unknown): Promise<void> {
    const env = getEnv();
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    try {
      const url = `${env.SUPABASE_URL.replace(/\/$/, '')}/realtime/v1/api/broadcast`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({
          messages: [
            {
              topic,
              event,
              payload,
            },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        console.error(`[Realtime] Broadcast HTTP ${response.status} on ${topic}/${event}: ${bodyText}`);
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`[Realtime] Broadcast error on ${topic}/${event}: ${msg}`);
    } finally {
      clearTimeout(timeout);
    }
  }
}

let publisherInstance: RealtimePublisher = new SupabaseBroadcastPublisher();

export function setRealtimePublisher(custom: RealtimePublisher): void {
  publisherInstance = custom;
}

export function getRealtimePublisher(): RealtimePublisher {
  return publisherInstance;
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
