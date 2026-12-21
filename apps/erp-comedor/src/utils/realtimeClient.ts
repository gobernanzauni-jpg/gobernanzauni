import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";

let supabaseInstance: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient | null {
  if (supabaseInstance) {
    return supabaseInstance;
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[Realtime] Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY.");
    return null;
  }

  supabaseInstance = createClient(supabaseUrl, supabaseAnonKey, {
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });

  return supabaseInstance;
}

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

/**
 * Suscripción Broadcast al canal público de chat (`chat` / evento `mensaje`).
 */
export function subscribeChatChannel<TMensaje>(
  onMessage: (mensaje: TMensaje) => void,
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => {};
  }

  const channel: RealtimeChannel = client
    .channel("chat")
    .on("broadcast", { event: "mensaje" }, ({ payload }) => {
      if (payload) {
        onMessage(payload as TMensaje);
      }
    })
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

/**
 * Suscripción Broadcast al canal público `programacion:{id}` para cupos, totalizadores y últimos tickets.
 */
export function subscribeProgramacionChannel<
  TUpdates = unknown,
  TRaciones = unknown,
  TUltimos = unknown,
>(
  idProgramacion: number,
  handlers: ProgramacionChannelHandlers<TUpdates, TRaciones, TUltimos>,
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => {};
  }

  let channel = client.channel(`programacion:${idProgramacion}`);

  if (handlers.onUpdates) {
    const cb = handlers.onUpdates;
    channel = channel.on("broadcast", { event: "updates" }, ({ payload }) => {
      if (payload) cb(payload as TUpdates);
    });
  }

  if (handlers.onRaciones) {
    const cb = handlers.onRaciones;
    channel = channel.on("broadcast", { event: "raciones" }, ({ payload }) => {
      if (payload) cb(payload as TRaciones);
    });
  }

  if (handlers.onUltimosTickets) {
    const cb = handlers.onUltimosTickets;
    channel = channel.on("broadcast", { event: "ultimosTickets" }, ({ payload }) => {
      if (payload) cb(payload as TUltimos);
    });
  }

  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      handlers.onSubscribed?.();
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      handlers.onError?.();
    }
  });

  return () => {
    void client.removeChannel(channel);
  };
}
