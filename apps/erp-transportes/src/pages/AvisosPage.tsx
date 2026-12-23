import { useEffect, useState, type FormEvent } from 'react';
import { Bell, MapPin, Send } from 'lucide-react';
import { api } from '../lib/api';
import type { AvisoDto, PropuestaParaderoDto, RutaCompletaDto } from '../types';

export function AvisosPage() {
  const [avisos, setAvisos] = useState<AvisoDto[]>([]);
  const [propuestas, setPropuestas] = useState<PropuestaParaderoDto[]>([]);
  const [rutas, setRutas] = useState<RutaCompletaDto[]>([]);
  const [rutaId, setRutaId] = useState<string>('');
  const [severidad, setSeveridad] = useState<'INFO' | 'ALERTA' | 'URGENTE'>('INFO');
  const [titulo, setTitulo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  async function load() {
    const [a, p, r] = await Promise.all([api.getAvisos(), api.getPropuestas(), api.getRutas(false)]);
    setAvisos(a);
    setPropuestas(p);
    setRutas(r.rutas);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    await api.createAviso({
      rutaId: rutaId ? Number(rutaId) : null,
      titulo: titulo.trim(),
      mensaje: mensaje.trim(),
      severidad,
    });
    setTitulo('');
    setMensaje('');
    setFeedback('Aviso publicado para los estudiantes.');
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Avisos y Propuestas de Paraderos</h1>
        <p className="text-sm text-stone-500">
          Publica alertas globales o por ruta y revisa sugerencias enviadas desde la app estudiantil.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handlePublish}
          className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-sm lg:col-span-2"
        >
          <h2 className="flex items-center gap-2 text-sm font-bold text-stone-800">
            <Bell className="h-4 w-4 text-brand-800" />
            Publicar nuevo aviso
          </h2>

          <label className="block text-xs font-semibold text-stone-600">
            Ruta destino
            <select
              value={rutaId}
              onChange={(e) => setRutaId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            >
              <option value="">Todas las rutas (global)</option>
              {rutas.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-stone-600">
            Severidad
            <select
              value={severidad}
              onChange={(e) => setSeveridad(e.target.value as 'INFO' | 'ALERTA' | 'URGENTE')}
              className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            >
              <option value="INFO">INFO</option>
              <option value="ALERTA">ALERTA</option>
              <option value="URGENTE">URGENTE</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-stone-600">
            Título
            <input
              required
              minLength={3}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej. Desvío temporal en Av. Túpac Amaru"
              className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-semibold text-stone-600">
            Mensaje
            <textarea
              required
              minLength={3}
              rows={4}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              placeholder="Detalle visible en la app móvil…"
              className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            />
          </label>

          {feedback && (
            <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-2.5 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Send className="h-3.5 w-3.5" />
            Publicar aviso
          </button>
        </form>

        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-stone-800">Avisos activos ({avisos.length})</h2>
            <div className="space-y-3">
              {avisos.map((a) => (
                <div key={a.id} className="rounded-xl border border-surface-border p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        a.severidad === 'URGENTE'
                          ? 'bg-red-100 text-red-700'
                          : a.severidad === 'ALERTA'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {a.severidad}
                    </span>
                    <span className="text-[11px] font-medium text-stone-500">{a.rutaNombre}</span>
                    <span className="ml-auto text-[11px] text-stone-400">
                      {new Date(a.createdAt).toLocaleString('es-PE')}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-stone-900">{a.titulo}</h3>
                  <p className="mt-0.5 text-xs text-stone-600">{a.mensaje}</p>
                </div>
              ))}
              {avisos.length === 0 && (
                <p className="py-6 text-center text-xs text-stone-400">No hay avisos publicados aún.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-stone-800">
              <MapPin className="h-4 w-4 text-brand-800" />
              Propuestas de paraderos ({propuestas.length})
            </h2>
            <div className="space-y-2">
              {propuestas.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-surface-border px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-stone-800">{p.nombre}</div>
                    <div className="text-stone-500">
                      {p.rutaNombre ?? 'Sin ruta'} · {Number(p.lat).toFixed(5)}, {Number(p.lon).toFixed(5)}
                      {p.referencia ? ` · ${p.referencia}` : ''}
                    </div>
                  </div>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                    {p.estado}
                  </span>
                </div>
              ))}
              {propuestas.length === 0 && (
                <p className="py-5 text-center text-xs text-stone-400">
                  Aún no se recibieron propuestas desde la app.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
