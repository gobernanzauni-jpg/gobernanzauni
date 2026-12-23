import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { CalendarPlus, Pause, Play, RefreshCw, Repeat, RotateCcw, StopCircle } from 'lucide-react';
import { api, todayLimaDate } from '../lib/api';
import { computeBearingDeg, createUniBusIcon } from '../lib/busMarker';
import type { RutaCompletaDto, TrasladoDto, UnidadDto } from '../types';
import { StatusBadge } from './DashboardPage';

const UNI_CENTER: [number, number] = [-12.0192, -77.0488];

export function ViajesPage() {
  const [fecha, setFecha] = useState(todayLimaDate());
  const [traslados, setTraslados] = useState<TrasladoDto[]>([]);
  const [rutas, setRutas] = useState<RutaCompletaDto[]>([]);
  const [unidades, setUnidades] = useState<UnidadDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // GPS Simulator state
  const [simRunning, setSimRunning] = useState(false);
  const [simIdx, setSimIdx] = useState(0);
  const [simSpeedKmh, setSimSpeedKmh] = useState(28);
  const simTimerRef = useRef<number | null>(null);

  // Replace / suspend dialogs
  const [suspendMotivo, setSuspendMotivo] = useState('');
  const [replaceUnidadId, setReplaceUnidadId] = useState('');
  const [replaceDesc, setReplaceDesc] = useState('');
  const [actionMode, setActionMode] = useState<'none' | 'suspend' | 'replace'>('none');

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const selectedTraslado = useMemo(
    () => traslados.find((t) => t.id === selectedId) ?? traslados[0] ?? null,
    [traslados, selectedId],
  );
  const selectedPolyline = useMemo(() => {
    if (!selectedTraslado) return [];
    const r = rutas.find((x) => x.id === selectedTraslado.rutaId);
    return r?.sentidos[selectedTraslado.direction]?.polyline ?? [];
  }, [rutas, selectedTraslado]);

  async function load() {
    const [t, r, u] = await Promise.all([
      api.getTraslados(fecha),
      api.getRutas(false),
      api.getUnidades(),
    ]);
    setTraslados(t);
    setRutas(r.rutas);
    setUnidades(u);
    if (!selectedId && t[0]) setSelectedId(t[0].id);
  }

  useEffect(() => {
    void load();
  }, [fecha]);

  // Init Leaflet mini map
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, { center: UNI_CENTER, zoom: 12 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Draw route & live bus marker
  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group || !selectedTraslado) return;
    group.clearLayers();
    if (selectedPolyline.length >= 2) {
      L.polyline(selectedPolyline, {
        color: selectedTraslado.colorHex,
        weight: 5,
        opacity: 0.85,
      }).addTo(group);
      if (!simRunning) {
        map.fitBounds(L.latLngBounds(selectedPolyline), { padding: [30, 30], maxZoom: 14 });
      }
    }
    if (selectedTraslado.posicion) {
      const icon = createUniBusIcon({
        colorHex: selectedTraslado.colorHex,
        label: `${selectedTraslado.unidadCodigo ?? 'BUS'} · ${selectedTraslado.ocupacionActual}/${selectedTraslado.aforoReferencial}`,
        headingDeg: selectedTraslado.posicion.heading || 0,
        selected: true,
        overAforo: selectedTraslado.sobreAforo,
        noSignal: selectedTraslado.posicion.sinSenal,
      });
      L.marker([selectedTraslado.posicion.lat, selectedTraslado.posicion.lon], { icon })
        .bindPopup(
          `<strong>${selectedTraslado.unidadCodigo ?? 'Bus'}</strong><br/>${selectedTraslado.posicion.source} · ${selectedTraslado.posicion.speedKmh} km/h`,
        )
        .addTo(group);
    }
  }, [selectedTraslado, selectedPolyline, simRunning]);

  // GPS simulator tick
  useEffect(() => {
    if (!simRunning || !selectedTraslado || selectedPolyline.length < 2) {
      if (simTimerRef.current) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      return;
    }

    let cursor = simIdx;
    const step = Math.max(1, Math.floor(selectedPolyline.length / 40));

    const sendPing = async () => {
      const pt = selectedPolyline[cursor];
      if (!pt) {
        setSimRunning(false);
        return;
      }
      const nextPt = selectedPolyline[Math.min(selectedPolyline.length - 1, cursor + 1)];
      const heading = computeBearingDeg(pt, nextPt);
      try {
        await api.postPosicion({
          trasladoId: selectedTraslado.id,
          lat: pt[0],
          lon: pt[1],
          speedKmh: simSpeedKmh,
          heading,
          source: 'SIMULATED',
        });
        setTraslados((prev) =>
          prev.map((t) =>
            t.id === selectedTraslado.id
              ? {
                  ...t,
                  estadoTraslado: t.estadoTraslado === 'programado' ? 'en_curso' : t.estadoTraslado,
                  posicion: {
                    lat: pt[0],
                    lon: pt[1],
                    speedKmh: simSpeedKmh,
                    heading,
                    source: 'SIMULATED',
                    updatedAt: new Date().toISOString(),
                    ageSec: 0,
                    sinSenal: false,
                  },
                }
              : t,
          ),
        );
      } catch (err) {
        setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error enviando ping GPS.' });
      }
      cursor = (cursor + step) % selectedPolyline.length;
      setSimIdx(cursor);
    };

    void sendPing();
    simTimerRef.current = window.setInterval(() => void sendPing(), 2500);
    return () => {
      if (simTimerRef.current) window.clearInterval(simTimerRef.current);
    };
  }, [simRunning, selectedTraslado?.id, selectedPolyline.length, simSpeedKmh]);

  async function handleEstado(estado: TrasladoDto['estadoTraslado']) {
    if (!selectedTraslado) return;
    await api.updateTrasladoEstado(selectedTraslado.id, estado);
    setFeedback({ type: 'ok', text: `Estado actualizado a "${estado}".` });
    await load();
  }

  async function handleSuspender() {
    if (!selectedTraslado || suspendMotivo.trim().length < 3) return;
    await api.suspenderTraslado(selectedTraslado.id, suspendMotivo.trim());
    setSuspendMotivo('');
    setActionMode('none');
    setFeedback({ type: 'ok', text: 'Traslado suspendido y motivo registrado.' });
    await load();
  }

  async function handleReemplazar() {
    if (!selectedTraslado || !replaceUnidadId || replaceDesc.trim().length < 3) return;
    await api.reemplazarUnidad(selectedTraslado.id, Number(replaceUnidadId), replaceDesc.trim());
    setReplaceDesc('');
    setActionMode('none');
    setFeedback({ type: 'ok', text: 'Unidad reemplazada correctamente.' });
    await load();
  }

  async function handleGenerarDia() {
    try {
      const res = await api.generarTraslados(fecha);
      setFeedback({
        type: 'ok',
        text:
          res.creados > 0
            ? `Se generaron ${res.creados} traslados nuevos para ${res.fecha} (total: ${res.total}).`
            : `Todos los traslados de ${res.fecha} ya existían (${res.total}).`,
      });
      await load();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error generando traslados.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Viajes del Día y Simulador GPS</h1>
          <p className="text-sm text-stone-500">
            Controla el ciclo de vida de cada traslado, reemplaza unidades y simula pings GPS reales.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fecha}
            onChange={(e) => {
              setSimRunning(false);
              setFecha(e.target.value);
            }}
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-medium"
          />
          <button
            onClick={() => void handleGenerarDia()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800"
            title="Crea automáticamente los traslados de todas las rutas activas para esta fecha"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Generar día
          </button>
          <button
            onClick={() => void load()}
            className="rounded-xl border border-surface-border bg-white p-2 hover:bg-surface-muted"
            title="Actualizar"
          >
            <RefreshCw className="h-4 w-4 text-stone-600" />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-2 xl:col-span-5">
          {traslados.map((t) => {
            const active = selectedTraslado?.id === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setSimRunning(false);
                  setSimIdx(0);
                  setSelectedId(t.id);
                  setActionMode('none');
                }}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-brand-700 bg-brand-50/50 shadow-sm'
                    : 'border-surface-border bg-white hover:bg-surface-muted/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-stone-900 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.colorHex }} />
                    {t.rutaNombre} · <span className="text-xs font-semibold text-stone-500">{t.direction}</span>
                  </div>
                  <StatusBadge estado={t.estadoTraslado} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between text-xs text-stone-500">
                  <span>
                    {t.horaPartida} · {t.unidadCodigo ?? 'Sin unidad'} ({t.unidadPlaca ?? '—'})
                  </span>
                  <span className={t.sobreAforo ? 'font-bold text-amber-700' : 'font-semibold text-stone-700'}>
                    {t.ocupacionActual}/{t.aforoReferencial}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="space-y-4 xl:col-span-7">
          {selectedTraslado && (
            <>
              <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-4 py-3">
                  <div>
                    <h2 className="text-sm font-bold text-stone-900">
                      {selectedTraslado.rutaNombre} ({selectedTraslado.direction}) ·{' '}
                      {selectedTraslado.unidadCodigo}
                    </h2>
                    <p className="text-[11px] text-stone-500">
                      Simulador envía pings reales cada 2.5s a{' '}
                      <code>POST /api/transportes/posiciones</code> (<code>source: SIMULATED</code>)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-stone-500">
                      {simSpeedKmh} km/h
                      <input
                        type="range"
                        min={10}
                        max={60}
                        value={simSpeedKmh}
                        onChange={(e) => setSimSpeedKmh(Number(e.target.value))}
                        className="ml-2 w-20 align-middle"
                      />
                    </label>
                    <button
                      onClick={() => setSimRunning((v) => !v)}
                      disabled={selectedPolyline.length < 2}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white ${
                        simRunning ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-700 hover:bg-emerald-600'
                      } disabled:opacity-40`}
                    >
                      {simRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {simRunning ? 'Pausar GPS' : 'Simular GPS'}
                    </button>
                    <button
                      onClick={() => setSimIdx(0)}
                      className="rounded-xl border border-surface-border p-1.5 text-stone-600 hover:bg-surface-muted"
                      title="Reiniciar recorrido"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div ref={mapElRef} className="h-[360px] w-full" />
              </div>

              <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-sm">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-stone-500">
                  Acciones del traslado
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => void handleEstado('en_curso')}
                    className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                  >
                    Iniciar viaje
                  </button>
                  <button
                    onClick={() => void handleEstado('cerrado')}
                    className="rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-700"
                  >
                    Cerrar viaje
                  </button>
                  <button
                    onClick={() => setActionMode(actionMode === 'replace' ? 'none' : 'replace')}
                    className="inline-flex items-center gap-1 rounded-xl border border-surface-border px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-muted"
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    Reemplazar unidad
                  </button>
                  <button
                    onClick={() => setActionMode(actionMode === 'suspend' ? 'none' : 'suspend')}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <StopCircle className="h-3.5 w-3.5" />
                    Suspender
                  </button>
                </div>

                {actionMode === 'suspend' && (
                  <div className="mt-3 flex gap-2">
                    <input
                      placeholder="Motivo de suspensión (mín. 3 caracteres)"
                      value={suspendMotivo}
                      onChange={(e) => setSuspendMotivo(e.target.value)}
                      className="flex-1 rounded-xl border border-surface-border px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={() => void handleSuspender()}
                      className="rounded-xl bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Confirmar
                    </button>
                  </div>
                )}

                {actionMode === 'replace' && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <select
                      value={replaceUnidadId}
                      onChange={(e) => setReplaceUnidadId(e.target.value)}
                      className="rounded-xl border border-surface-border px-3 py-1.5 text-xs"
                    >
                      <option value="">Nueva unidad…</option>
                      {unidades.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.codigo} ({u.placa})
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder="Motivo / falla mecánica"
                      value={replaceDesc}
                      onChange={(e) => setReplaceDesc(e.target.value)}
                      className="rounded-xl border border-surface-border px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={() => void handleReemplazar()}
                      className="rounded-xl bg-brand-900 px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Aplicar reemplazo
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
