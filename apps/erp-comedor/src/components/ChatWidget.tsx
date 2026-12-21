import { useEffect, useRef, useState, useCallback } from "react";
import { subscribeChatChannel } from "../utils/realtimeClient";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
import axios from "../api/axiosConfig";
import { useAuth } from "@/context/AuthContext";

// ─── Tipos ────────────────────────────────────────────────────────────────────

type MensajeChat = {
  id: number;
  mensaje: string;
  nombreCompleto: string;
  username: string;
  iniciales: string;
  fechaEnvio: string;
  idUsuario: number;
};

// ─── Constantes de estilo ─────────────────────────────────────────────────────

const COLOR_PRIMARIO = "#7f1d1d";
const COLOR_PRIMARIO_HOVER = "#991b1b";

const COLORES_AVATAR = [
  { bg: "#dbeafe", text: "#1e40af" },
  { bg: "#dcfce7", text: "#166534" },
  { bg: "#fef3c7", text: "#92400e" },
  { bg: "#fce7f3", text: "#9d174d" },
  { bg: "#e0e7ff", text: "#3730a3" },
  { bg: "#ccfbf1", text: "#115e59" },
  { bg: "#fae8ff", text: "#7e22ce" },
  { bg: "#fee2e2", text: "#991b1b" },
  { bg: "#fef9c3", text: "#854d0e" },
  { bg: "#f1f5f9", text: "#475569" },
];

const colorAvatar = (idUsuario: number) =>
  COLORES_AVATAR[Math.abs(idUsuario) % COLORES_AVATAR.length];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const formatearHora = (iso: string): string => {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("es-PE", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
};

const formatearFechaGrupo = (iso: string): string => {
  try {
    const d = new Date(iso);
    const hoy = new Date();
    const ayer = new Date();
    ayer.setDate(hoy.getDate() - 1);
    if (d.toDateString() === hoy.toDateString()) return "Hoy";
    if (d.toDateString() === ayer.toDateString()) return "Ayer";
    return d.toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
};

const mismodia = (a: string, b: string): boolean => {
  try {
    return new Date(a).toDateString() === new Date(b).toDateString();
  } catch {
    return true;
  }
};

// ─── Componente principal ─────────────────────────────────────────────────────

const ChatWidget = () => {
  const { isAuthenticated, email } = useAuth();

  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [texto, setTexto] = useState("");
  const [noLeidos, setNoLeidos] = useState(0);
  const [mostrarEmoji, setMostrarEmoji] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Posición draggable del botón flotante (esquina inferior derecha por defecto)
  const [pos, setPos] = useState({ x: window.innerWidth - 72, y: window.innerHeight - 72 });
  const dragStart = useRef<{ mx: number; my: number; ox: number; oy: number } | null>(null);
  const isDragging = useRef(false);
  // true cuando el usuario arrastró el botón manualmente (para no re-anclarlo al corner)
  const movidoManual = useRef(false);

  const mensajesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abieroRef = useRef(abierto);
  abieroRef.current = abierto;

  // ── Scroll al fondo ────────────────────────────────────────────────────────
  const scrollFondo = useCallback(() => {
    requestAnimationFrame(() => {
      if (mensajesRef.current) {
        mensajesRef.current.scrollTop = mensajesRef.current.scrollHeight;
      }
    });
  }, []);

  // ── Carga inicial de historial ─────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    axios
      .get<MensajeChat[]>("/chat/mensajes")
      .then((res) => {
        setMensajes(res.data);
      })
      .catch((e) => console.error("[Chat] Error al cargar historial:", e));
  }, [isAuthenticated]);

  // ── Scroll cuando el panel se abre o llegan mensajes ──────────────────────
  useEffect(() => {
    if (abierto) scrollFondo();
  }, [abierto, mensajes, scrollFondo]);

  // ── Re-anclar/clampar el botón al cambiar tamaño de viewport (o zoom) ──────
  // Al cambiar el zoom del navegador cambia window.innerWidth/innerHeight, así que
  // recalculamos la posición: si el usuario no lo movió, lo dejamos en la esquina
  // inferior derecha; si lo movió, solo lo mantenemos dentro de los límites.
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => {
        if (!movidoManual.current) {
          return { x: window.innerWidth - 72, y: window.innerHeight - 72 };
        }
        return {
          x: Math.max(0, Math.min(window.innerWidth - 52, prev.x)),
          y: Math.max(0, Math.min(window.innerHeight - 52, prev.y)),
        };
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Conexión Realtime Broadcast ────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;

    return subscribeChatChannel<MensajeChat>((nuevo) => {
      setMensajes((prev) => [...prev, nuevo]);
      if (!abieroRef.current) {
        setNoLeidos((n) => n + 1);
      }
    });
  }, [isAuthenticated]);

  // ── Drag handlers ──────────────────────────────────────────────────────────
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragStart.current = { mx: e.clientX, my: e.clientY, ox: pos.x, oy: pos.y };
    isDragging.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStart.current) return;
    const dx = e.clientX - dragStart.current.mx;
    const dy = e.clientY - dragStart.current.my;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      isDragging.current = true;
      movidoManual.current = true;
    }
    if (isDragging.current) {
      const newX = Math.max(0, Math.min(window.innerWidth - 52, dragStart.current.ox + dx));
      const newY = Math.max(0, Math.min(window.innerHeight - 52, dragStart.current.oy + dy));
      setPos({ x: newX, y: newY });
    }
  };

  const handlePointerUp = () => {
    dragStart.current = null;
  };

  // ── Abrir/cerrar panel ─────────────────────────────────────────────────────
  const togglePanel = () => {
    if (isDragging.current) return;
    setAbierto((v) => {
      if (!v) setNoLeidos(0);
      return !v;
    });
    setMostrarEmoji(false);
  };

  // ── Enviar mensaje ─────────────────────────────────────────────────────────
  const enviar = async () => {
    const msg = texto.trim();
    if (!msg || enviando) return;
    if (msg.length > 500) return;

    setEnviando(true);
    try {
      await axios.post("/chat/enviar", { mensaje: msg });
      setTexto("");
      inputRef.current?.focus();
    } catch (e) {
      console.error("[Chat] Error al enviar:", e);
    } finally {
      setEnviando(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      enviar();
    }
  };

  const onEmojiSelect = (emoji: { native: string }) => {
    setTexto((prev) => prev + emoji.native);
    setMostrarEmoji(false);
    inputRef.current?.focus();
  };

  if (!isAuthenticated) return null;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ position: "fixed", left: pos.x, top: pos.y, zIndex: 9999 }}>
      {/* Panel de chat (anclado al botón, se abre hacia arriba y a la derecha) */}
      {abierto && (
        <div
          style={{
            position: "absolute",
            bottom: 60,
            right: 0,
            width: 360,
            height: 500,
            backgroundColor: "#fff",
            borderRadius: 12,
            boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            border: "1px solid #e5e7eb",
          }}
        >
          {/* Header */}
          <div
            style={{
              backgroundColor: COLOR_PRIMARIO,
              padding: "12px 16px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexShrink: 0,
            }}
          >
            {/* Ícono grupo */}
            <svg width="22" height="22" fill="none" viewBox="0 0 24 24">
              <circle cx="9" cy="7" r="3" fill="rgba(255,255,255,0.85)" />
              <circle cx="16" cy="7" r="2.5" fill="rgba(255,255,255,0.6)" />
              <path
                d="M2 18c0-3.314 3.134-6 7-6s7 2.686 7 6"
                stroke="rgba(255,255,255,0.85)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path
                d="M16 13c2.21 0 4 1.567 4 3.5"
                stroke="rgba(255,255,255,0.6)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>

            <div style={{ flex: 1 }}>
              <p
                style={{
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 14,
                  margin: 0,
                }}
              >
                Chat del comedor
              </p>
              <p
                style={{
                  color: "rgba(255,255,255,0.7)",
                  fontSize: 11,
                  margin: 0,
                }}
              >
                Equipo
              </p>
            </div>

            {/* Botón cerrar */}
            <button
              onClick={togglePanel}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "rgba(255,255,255,0.8)",
                padding: 4,
                display: "flex",
                alignItems: "center",
              }}
              title="Cerrar"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Área de mensajes */}
          <div
            ref={mensajesRef}
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "12px 14px",
              display: "flex",
              flexDirection: "column",
              gap: 2,
              backgroundColor: "#fafafa",
            }}
          >
            {mensajes.length === 0 && (
              <p
                style={{
                  color: "#9ca3af",
                  textAlign: "center",
                  fontSize: 13,
                  marginTop: 20,
                }}
              >
                Sin mensajes aún. ¡Di hola!
              </p>
            )}

            {mensajes.map((msg, i) => {
              const propio = msg.username === email;
              const mostrarFecha =
                i === 0 ||
                !mismodia(mensajes[i - 1].fechaEnvio, msg.fechaEnvio);
              const mostrarNombre =
                !propio &&
                (i === 0 ||
                  mensajes[i - 1].username !== msg.username ||
                  mostrarFecha);
              const color = colorAvatar(msg.idUsuario);

              return (
                <div key={msg.id}>
                  {/* Separador de fecha */}
                  {mostrarFecha && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        margin: "10px 0 6px",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          height: 1,
                          backgroundColor: "#e5e7eb",
                        }}
                      />
                      <span
                        style={{
                          fontSize: 11,
                          color: "#9ca3af",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {formatearFechaGrupo(msg.fechaEnvio)}
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: 1,
                          backgroundColor: "#e5e7eb",
                        }}
                      />
                    </div>
                  )}

                  {/* Burbuja */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: propio ? "row-reverse" : "row",
                      alignItems: "flex-end",
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    {/* Avatar (solo mensajes ajenos) */}
                    {!propio && (
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: "50%",
                          backgroundColor: color.bg,
                          color: color.text,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 700,
                          flexShrink: 0,
                          alignSelf: "flex-end",
                          visibility: mostrarNombre ? "visible" : "hidden",
                        }}
                      >
                        {msg.iniciales}
                      </div>
                    )}

                    <div
                      style={{
                        maxWidth: "72%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: propio ? "flex-end" : "flex-start",
                      }}
                    >
                      {/* Nombre (solo primer mensaje de una secuencia ajena) */}
                      {mostrarNombre && (
                        <span
                          style={{
                            fontSize: 11,
                            color: "#6b7280",
                            marginBottom: 2,
                            paddingLeft: 2,
                          }}
                        >
                          {msg.nombreCompleto}
                        </span>
                      )}

                      {/* Texto */}
                      <div
                        style={{
                          backgroundColor: propio ? COLOR_PRIMARIO : "#e5e7eb",
                          color: propio ? "#fff" : "#1f2937",
                          borderRadius: propio
                            ? "14px 14px 4px 14px"
                            : "14px 14px 14px 4px",
                          padding: "8px 12px",
                          fontSize: 13,
                          lineHeight: 1.45,
                          wordBreak: "break-word",
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {msg.mensaje}
                      </div>

                      {/* Hora */}
                      <span
                        style={{
                          fontSize: 10,
                          color: "#9ca3af",
                          marginTop: 2,
                          paddingInline: 2,
                        }}
                      >
                        {formatearHora(msg.fechaEnvio)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Emoji Picker */}
          {mostrarEmoji && (
            <div
              style={{ position: "absolute", bottom: 72, left: 8, zIndex: 10 }}
            >
              <Picker
                data={data}
                locale="es"
                onEmojiSelect={onEmojiSelect}
                theme="light"
                previewPosition="none"
                skinTonePosition="none"
              />
            </div>
          )}

          {/* Barra de input */}
          <div
            style={{
              borderTop: "1px solid #e5e7eb",
              padding: "10px 12px",
              display: "flex",
              alignItems: "flex-end",
              gap: 8,
              backgroundColor: "#fff",
              flexShrink: 0,
            }}
          >
            {/* Botón emoji */}
            <button
              onClick={() => setMostrarEmoji((v) => !v)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 4,
                color: "#6b7280",
                fontSize: 20,
                lineHeight: 1,
                flexShrink: 0,
              }}
              title="Emojis"
            >
              😊
            </button>

            {/* Textarea */}
            <textarea
              ref={inputRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value.slice(0, 500))}
              onKeyDown={onKeyDown}
              placeholder="Escribe un mensaje..."
              rows={1}
              style={{
                flex: 1,
                resize: "none",
                border: "1px solid #d1d5db",
                borderRadius: 20,
                padding: "8px 12px",
                fontSize: 13,
                outline: "none",
                lineHeight: 1.4,
                maxHeight: 90,
                overflowY: "auto",
                fontFamily: "inherit",

                // 🔥 AGREGA ESTO
                backgroundColor: "#ffffff",
                color: "#111827",
              }}
            />

            {/* Contador de caracteres */}
            {texto.length > 400 && (
              <span
                style={{
                  fontSize: 10,
                  color: texto.length >= 500 ? "#dc2626" : "#9ca3af",
                  flexShrink: 0,
                }}
              >
                {texto.length}/500
              </span>
            )}

            {/* Botón enviar */}
            <button
              onClick={enviar}
              disabled={!texto.trim() || enviando}
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                backgroundColor:
                  texto.trim() && !enviando ? COLOR_PRIMARIO : "#d1d5db",
                border: "none",
                cursor: texto.trim() && !enviando ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                transition: "background-color 0.15s",
              }}
              title="Enviar"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M22 2L11 13"
                  stroke="#fff"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M22 2L15 22L11 13L2 9L22 2Z"
                  stroke="#fff"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Botón flotante */}
      <button
        onClick={togglePanel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        title="Chat del comedor"
        style={{
          width: 52,
          height: 52,
          borderRadius: "50%",
          backgroundColor: abierto ? COLOR_PRIMARIO_HOVER : COLOR_PRIMARIO,
          border: "none",
          cursor: isDragging.current ? "grabbing" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 4px 14px rgba(127,29,29,0.45)",
          position: "relative",
          transition: "background-color 0.15s, transform 0.15s",
          transform: abierto ? "scale(0.95)" : "scale(1)",
          touchAction: "none",
          userSelect: "none",
        }}
      >
        {/* Ícono burbuja de chat */}
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <path
            d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
            fill="rgba(255,255,255,0.92)"
          />
        </svg>

        {/* Badge de no leídos */}
        {noLeidos > 0 && !abierto && (
          <div
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              backgroundColor: "#dc2626",
              color: "#fff",
              borderRadius: "50%",
              width: 20,
              height: 20,
              fontSize: 11,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px solid #fff",
            }}
          >
            {noLeidos > 9 ? "9+" : noLeidos}
          </div>
        )}
      </button>
    </div>
  );
};

export default ChatWidget;
