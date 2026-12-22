import { getStoredToken } from './tokenStorage';

export interface ProgramacionChannelHandlers<
  TUpdates = unknown,
  TRaciones = unknown,
  TUltimos = unknown,
> {
  onUpdates?: (payload: TUpdates) => void;
  onRaciones?: (payload: TRaciones) => void;
  onUltimosTickets?: (payload: TUltimos) => void;
  onSubscribed?: () => void;
  onError?: () => void;
}

function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined) || "/api";
  return configured.replace(/\/$/, "");
}

function buildStreamUrl(topic: string): string {
  const base = getApiBaseUrl();
  const token = getStoredToken();
  const params = new URLSearchParams({ topic });
  if (token) params.set("token", token);
  return `${base}/realtime/stream?${params.toString()}`;
}

/**
 * Suscripción Server-Sent Events (SSE) al canal `chat` / evento `mensaje`
 * servido directamente por `gobernanza-api` en Render.
 */
export function subscribeChatChannel<TMensaje>(
  onMessage: (mensaje: TMensaje) => void,
): () => void {
  const source = new EventSource(buildStreamUrl("chat"));

  source.addEventListener("mensaje", (event) => {
    try {
      const payload = JSON.parse((event as MessageEvent<string>).data) as TMensaje;
      onMessage(payload);
    } catch (err) {
      console.warn("[Realtime] Error parseando mensaje de chat:", err);
    }
  });

  return () => {
    source.close();
  };
}

/**
 * Suscripción Server-Sent Events (SSE) al canal `programacion:{id}` para cupos,
 * totalizadores y últimos tickets, servido directamente por `gobernanza-api` en Render.
 */
export function subscribeProgramacionChannel<
  TUpdates = unknown,
  TRaciones = unknown,
  TUltimos = unknown,
>(
  idProgramacion: number,
  handlers: ProgramacionChannelHandlers<TUpdates, TRaciones, TUltimos>,
): () => void {
  const source = new EventSource(buildStreamUrl(`programacion:${idProgramacion}`));

  source.addEventListener("ready", () => {
    handlers.onSubscribed?.();
  });

  if (handlers.onUpdates) {
    const cb = handlers.onUpdates;
    source.addEventListener("updates", (event) => {
      try {
        cb(JSON.parse((event as MessageEvent<string>).data) as TUpdates);
      } catch (err) {
        console.warn("[Realtime] Error parseando updates:", err);
      }
    });
  }

  if (handlers.onRaciones) {
    const cb = handlers.onRaciones;
    source.addEventListener("raciones", (event) => {
      try {
        cb(JSON.parse((event as MessageEvent<string>).data) as TRaciones);
      } catch (err) {
        console.warn("[Realtime] Error parseando raciones:", err);
      }
    });
  }

  if (handlers.onUltimosTickets) {
    const cb = handlers.onUltimosTickets;
    source.addEventListener("ultimosTickets", (event) => {
      try {
        cb(JSON.parse((event as MessageEvent<string>).data) as TUltimos);
      } catch (err) {
        console.warn("[Realtime] Error parseando ultimosTickets:", err);
      }
    });
  }

  source.onerror = () => {
    handlers.onError?.();
  };

  return () => {
    source.close();
  };
}
