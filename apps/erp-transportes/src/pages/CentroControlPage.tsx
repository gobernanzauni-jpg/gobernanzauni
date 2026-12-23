import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Bell,
  ChevronRight,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api, todayLimaDate } from '../lib/api';
import type { CentroControlFeedDto, RutaCompletaDto, RutaStopDto, TrasladoDto } from '../types';

const UNI_CENTER: [number, number] = [-12.0192, -77.0488];
const FACULTADES = ['FIEE', 'FIC', 'FIIS', 'FIM', 'FC', 'FIQT', 'FAUA', 'FIP', 'FIEECS', 'FIA', 'FIGMM'];

interface SimPassenger {
  id: string;
  code: string;
  label: string;
  facultad: string;
  boardedStop: string;
  boardedStopIdx: number;
  boardedAt: string;
  destStopIdx: number;
}

interface SimEvent {
  id: string;
  at: string;
  rutaSlug: string;
  rutaNombre: string;
  colorHex: string;
  unidadCodigo: string;
  tipo: 'SUBIDA' | 'BAJADA' | 'RECHAZO';
  studentCode: string;
  facultad: string;
  paradero: string;
  motivo?: string;
}

interface SimBusState {
  rutaId: number;
  rutaSlug: string;
  rutaNombre: string;
  colorHex: string;
  unidadCodigo: string;
  unidadPlaca: string;
  aforoReferencial: number;
  progressIdx: number;
  lastStopIdxVisited: number;
  lat: number;
  lon: number;
  speedKmh: number;
  currentStopName: string;
  nextStopName: string;
  passengers: SimPassenger[];
  waitingByStop: Record<number, number>;
  stopStats: Record<number, { up: number; down: number }>;
  totalBoarded: number;
  totalAlighted: number;
  totalRejected: number;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function findNearestStopIndex(lat: number, lon: number, stops: RutaStopDto[]): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < stops.length; i++) {
    const dLat = stops[i].lat - lat;
    const dLon = stops[i].lon - lon;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function formatClock(): string {
  return new Date().toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function buildInitialSimFleet(
  rutas: RutaCompletaDto[],
  traslados: TrasladoDto[],
  direction: 'IDA' | 'RETORNO',
): Record<string, SimBusState> {
  const fleet: Record<string, SimBusState> = {};
  let passengerSeq = 1001;

  rutas.forEach((r, rIdx) => {
    const s = r.sentidos[direction];
    if (!s || s.polyline.length < 2) return;
    const tr = traslados.find((t) => t.rutaId === r.id && t.direction === direction);
    const rng = seededRand((rIdx + 1) * 97 + (direction === 'IDA' ? 13 : 53));
    const startFrac = (rIdx * 0.14 + 0.08) % 0.65;
    const startIdx = Math.floor(startFrac * (s.polyline.length - 1));
    const [lat, lon] = s.polyline[startIdx];
    const stopIdx = s.paraderos.length > 0 ? findNearestStopIndex(lat, lon, s.paraderos) : 0;
    const aforo = tr?.aforoReferencial ?? 80;

    // Seed initial riders so drawer is immediately rich & realistic.
    // Make index 2 (Ruta Este / U03) start close to aforo so over-aforo alert triggers quickly!
    const initialCount =
      rIdx === 2
        ? Math.min(aforo - 3, 77)
        : Math.max(8, Math.floor(18 + rng() * 28));
    const passengers: SimPassenger[] = [];
    for (let i = 0; i < initialCount; i++) {
      const code = `SIM-${passengerSeq++}`;
      const fac = FACULTADES[Math.floor(rng() * FACULTADES.length)];
      const boardedStopIdx = Math.max(0, Math.min(stopIdx, Math.floor(rng() * (stopIdx + 1))));
      const destStopIdx = Math.min(
        Math.max(0, s.paraderos.length - 1),
        Math.max(stopIdx + 1, stopIdx + 1 + Math.floor(rng() * Math.max(1, s.paraderos.length - stopIdx - 1))),
      );
      passengers.push({
        id: code,
        code,
        label: `Estudiante Demo #${code.slice(-3)}`,
        facultad: fac,
        boardedStop: s.paraderos[boardedStopIdx]?.name ?? 'Paradero inicial',
        boardedStopIdx,
        boardedAt: formatClock(),
        destStopIdx,
      });
    }

    const waitingByStop: Record<number, number> = {};
    s.paraderos.forEach((_, idx) => {
      if (idx > stopIdx) {
        waitingByStop[idx] = Math.floor(3 + rng() * (rIdx === 2 ? 10 : 7));
      } else {
        waitingByStop[idx] = 0;
      }
    });

    fleet[r.slug] = {
      rutaId: r.id,
      rutaSlug: r.slug,
      rutaNombre: r.name,
      colorHex: r.colorHex,
      unidadCodigo: tr?.unidadCodigo ?? `U0${rIdx + 1}`,
      unidadPlaca: tr?.unidadPlaca ?? `UNI-0${rIdx + 1}`,
      aforoReferencial: aforo,
      progressIdx: startIdx,
      lastStopIdxVisited: stopIdx,
      lat,
      lon,
      speedKmh: Math.round(24 + rng() * 14),
      currentStopName: s.paraderos[stopIdx]?.name ?? 'En ruta',
      nextStopName: s.paraderos[Math.min(s.paraderos.length - 1, stopIdx + 1)]?.name ?? 'Destino final',
      passengers,
      waitingByStop,
      stopStats: { [stopIdx]: { up: initialCount, down: 0 } },
      totalBoarded: initialCount,
      totalAlighted: 0,
      totalRejected: 0,
    };
  });
  return fleet;
}

export function CentroControlPage() {
  const [rutas, setRutas] = useState<RutaCompletaDto[]>([]);
  const [traslados, setTraslados] = useState<TrasladoDto[]>([]);
  const [feed, setFeed] = useState<CentroControlFeedDto | null>(null);
  const [direction, setDirection] = useState<'IDA' | 'RETORNO'>('IDA');
  const [mode, setMode] = useState<'SIM' | 'REAL'>('SIM');
  const [simPlaying, setSimPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [simFleet, setSimFleet] = useState<Record<string, SimBusState>>({});
  const [simEvents, setSimEvents] = useState<SimEvent[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'abordo' | 'movimientos' | 'paraderos'>('abordo');
  const [searchTerm, setSearchTerm] = useState('');
  const [fullscreen, setFullscreen] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routesLayerRef = useRef<L.LayerGroup | null>(null);
  const busesLayerRef = useRef<L.LayerGroup | null>(null);
  const seqRef = useRef(5000);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Load real catalog & trips
  useEffect(() => {
    Promise.all([api.getRutas(false), api.getTraslados(todayLimaDate())]).then(([cat, tr]) => {
      setRutas(cat.rutas);
      setTraslados(tr);
      const initial = buildInitialSimFleet(cat.rutas, tr, direction);
      setSimFleet(initial);
      const defaultSlug = cat.rutas.find((x) => x.slug === 'este')?.slug ?? cat.rutas[0]?.slug ?? '';
      setSelectedSlug(defaultSlug);
    });
  }, []);

  // Re-initialize simulation when direction changes
  useEffect(() => {
    if (rutas.length === 0) return;
    setSimFleet(buildInitialSimFleet(rutas, traslados, direction));
    setSimEvents([]);
  }, [direction]);

  // Real-mode polling every 4s
  useEffect(() => {
    if (mode !== 'REAL') return;
    const poll = async () => {
      try {
        const [tr, fd] = await Promise.all([
          api.getTraslados(todayLimaDate()),
          api.getCentroControlFeed(),
        ]);
        setTraslados(tr);
        setFeed(fd);
      } catch {
        // keep last valid snapshot
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 4000);
    return () => window.clearInterval(timer);
  }, [mode]);

  // Simulation engine: moves all 5 buses along real OSM polylines & boards/alights students at stops
  useEffect(() => {
    if (mode !== 'SIM' || !simPlaying || rutas.length === 0) return;

    const intervalMs = Math.max(450, Math.round(1600 / simSpeed));
    const timer = window.setInterval(() => {
      const newEvents: SimEvent[] = [];
      setSimFleet((prev) => {
        const next: Record<string, SimBusState> = {};
        for (const r of rutas) {
          const cur = prev[r.slug];
          const s = r.sentidos[direction];
          if (!cur || !s || s.polyline.length < 2) continue;

          const stepPts = Math.max(1, Math.round(s.polyline.length / 85));
          const nextIdx = (cur.progressIdx + stepPts) % s.polyline.length;
          const [lat, lon] = s.polyline[nextIdx];
          const wrapped = nextIdx < cur.progressIdx;
          const stopIdx = s.paraderos.length > 0 ? findNearestStopIndex(lat, lon, s.paraderos) : 0;
          const crossedStop = stopIdx !== cur.lastStopIdxVisited || wrapped;

          let passengers = cur.passengers;
          let waitingByStop = cur.waitingByStop;
          let stopStats = cur.stopStats;
          let totalBoarded = cur.totalBoarded;
          let totalAlighted = cur.totalAlighted;
          let totalRejected = cur.totalRejected;

          if (wrapped && s.paraderos.length > 0) {
            // Arrived at terminal: everyone alights and starts next loop cleanly
            totalAlighted += passengers.length;
            passengers = [];
            waitingByStop = { ...cur.waitingByStop };
            s.paraderos.forEach((_, i) => {
              waitingByStop[i] = 3 + Math.floor(Math.random() * 8);
            });
            stopStats = {};
          } else if (crossedStop && s.paraderos[stopIdx]) {
            const stop = s.paraderos[stopIdx];
            const nowStr = formatClock();

            // 1. Students alighting at this stop (destination reached or random partial exit)
            const exiting = passengers.filter(
              (p) => p.destStopIdx <= stopIdx || (stopIdx === s.paraderos.length - 1),
            );
            const staying = passengers.filter(
              (p) => !(p.destStopIdx <= stopIdx || (stopIdx === s.paraderos.length - 1)),
            );
            totalAlighted += exiting.length;
            exiting.slice(0, 3).forEach((p) => {
              newEvents.push({
                id: `${Date.now()}-${seqRef.current++}`,
                at: nowStr,
                rutaSlug: r.slug,
                rutaNombre: r.name,
                colorHex: r.colorHex,
                unidadCodigo: cur.unidadCodigo,
                tipo: 'BAJADA',
                studentCode: p.code,
                facultad: p.facultad,
                paradero: stop.name,
              });
            });

            // 2. Waiting students boarding at this stop (AFORO NEVER BLOCKS — even > 100%!)
            const waitCount = cur.waitingByStop[stopIdx] ?? Math.floor(2 + Math.random() * 7);
            const boardingCount = Math.max(
              1,
              Math.min(waitCount, r.slug === 'este' ? 12 : 9),
            );
            const added: SimPassenger[] = [];
            for (let i = 0; i < boardingCount; i++) {
              const code = `SIM-${seqRef.current++}`;
              const fac = FACULTADES[Math.floor(Math.random() * FACULTADES.length)];
              const destIdx = Math.min(
                s.paraderos.length - 1,
                Math.max(stopIdx + 1, stopIdx + 1 + Math.floor(Math.random() * Math.max(1, s.paraderos.length - stopIdx - 1))),
              );
              const np: SimPassenger = {
                id: code,
                code,
                label: `Estudiante Demo #${code.slice(-3)}`,
                facultad: fac,
                boardedStop: stop.name,
                boardedStopIdx: stopIdx,
                boardedAt: nowStr,
                destStopIdx: destIdx,
              };
              added.push(np);
              if (i < 2) {
                newEvents.push({
                  id: `${Date.now()}-${seqRef.current++}`,
                  at: nowStr,
                  rutaSlug: r.slug,
                  rutaNombre: r.name,
                  colorHex: r.colorHex,
                  unidadCodigo: cur.unidadCodigo,
                  tipo: 'SUBIDA',
                  studentCode: np.code,
                  facultad: np.facultad,
                  paradero: stop.name,
                });
              }
            }

            // Occasional simulated invalid scan (for operational demo)
            if (Math.random() < 0.22) {
              const reasons = ['qr_expirado', 'ya_registrado', 'sin_matricula'];
              totalRejected += 1;
              newEvents.push({
                id: `${Date.now()}-${seqRef.current++}`,
                at: nowStr,
                rutaSlug: r.slug,
                rutaNombre: r.name,
                colorHex: r.colorHex,
                unidadCodigo: cur.unidadCodigo,
                tipo: 'RECHAZO',
                studentCode: `SIM-${Math.floor(1000 + Math.random() * 8999)}`,
                facultad: 'UNI',
                paradero: stop.name,
                motivo: reasons[Math.floor(Math.random() * reasons.length)],
              });
            }

            passengers = [...staying, ...added];
            totalBoarded += added.length;
            waitingByStop = { ...cur.waitingByStop, [stopIdx]: Math.max(0, waitCount - boardingCount) };
            const prevSt = cur.stopStats[stopIdx] ?? { up: 0, down: 0 };
            stopStats = {
              ...cur.stopStats,
              [stopIdx]: { up: prevSt.up + added.length, down: prevSt.down + exiting.length },
            };
          }

          next[r.slug] = {
            ...cur,
            progressIdx: nextIdx,
            lastStopIdxVisited: stopIdx,
            lat,
            lon,
            speedKmh: Math.round(20 + Math.random() * 20),
            currentStopName: s.paraderos[stopIdx]?.name ?? cur.currentStopName,
            nextStopName:
              s.paraderos[Math.min(s.paraderos.length - 1, stopIdx + 1)]?.name ?? 'Terminal UNI',
            passengers,
            waitingByStop,
            stopStats,
            totalBoarded,
            totalAlighted,
            totalRejected,
          };
        }
        return next;
      });

      if (newEvents.length > 0) {
        setSimEvents((prev) => [...newEvents, ...prev].slice(0, 80));
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [mode, simPlaying, simSpeed, rutas, direction]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: UNI_CENTER,
      zoom: 12,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    routesLayerRef.current = L.layerGroup().addTo(map);
    busesLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      routesLayerRef.current = null;
      busesLayerRef.current = null;
    };
  }, []);

  // Draw all 5 routes & stops
  useEffect(() => {
    const map = mapRef.current;
    const layer = routesLayerRef.current;
    if (!map || !layer || rutas.length === 0) return;
    layer.clearLayers();

    for (const r of rutas) {
      const s = r.sentidos[direction];
      if (!s || s.polyline.length < 2) continue;
      const isSelected = r.slug === selectedSlug;
      L.polyline(s.polyline, {
        color: r.colorHex,
        weight: isSelected ? 6 : 3,
        opacity: isSelected ? 0.95 : 0.45,
      })
        .on('click', () => {
          setSelectedSlug(r.slug);
          setDrawerOpen(true);
        })
        .bindTooltip(`${r.name} (${direction})`, { sticky: true })
        .addTo(layer);

      if (isSelected) {
        s.paraderos.forEach((st) => {
          L.circleMarker([st.lat, st.lon], {
            radius: 5,
            color: '#fff',
            weight: 1.5,
            fillColor: r.colorHex,
            fillOpacity: 0.95,
          })
            .bindTooltip(`${st.seqOrder}. ${st.name}`)
            .addTo(layer);
        });
      }
    }
  }, [rutas, direction, selectedSlug]);

  // Draw all live / simulated bus markers
  useEffect(() => {
    const layer = busesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (mode === 'SIM') {
      Object.values(simFleet).forEach((bus) => {
        const occ = bus.passengers.length;
        const pct = bus.aforoReferencial > 0 ? Math.round((occ / bus.aforoReferencial) * 100) : 0;
        const isOver = occ > bus.aforoReferencial;
        const isNear = !isOver && pct >= 85;
        const isSel = bus.rutaSlug === selectedSlug;
        const ring = isOver
          ? '#DC2626'
          : isNear
            ? '#D97706'
            : '#FFFFFF';
        const icon = L.divIcon({
          className: '',
          html: `<div style="display:flex;align-items:center;gap:4px;padding:3px 8px;border-radius:9999px;background:${bus.colorHex};color:#fff;font-size:11px;font-weight:800;border:${isSel ? '3px' : '2px'} solid ${ring};box-shadow:0 3px 10px rgba(0,0,0,0.4);white-space:nowrap;transform:translate(-50%,-50%);">${bus.unidadCodigo} · ${occ}/${bus.aforoReferencial}${isOver ? ' !' : ''}</div>`,
          iconSize: [0, 0],
        });
        L.marker([bus.lat, bus.lon], { icon, zIndexOffset: isSel ? 1000 : isOver ? 800 : 400 })
          .on('click', () => {
            setSelectedSlug(bus.rutaSlug);
            setDrawerOpen(true);
          })
          .bindTooltip(
            `<strong>${bus.rutaNombre} (${bus.unidadCodigo})</strong><br/>A bordo: ${occ}/${bus.aforoReferencial} (${pct}%)${isOver ? '<br/><span style="color:#dc2626">Sobre aforo referencial (no bloquea)</span>' : ''}<br/>Paradero: ${bus.currentStopName}`,
          )
          .addTo(layer);
      });
    } else {
      traslados
        .filter((t) => t.direction === direction && t.posicion)
        .forEach((t) => {
          const p = t.posicion!;
          const isOver = t.sobreAforo;
          const isSel = t.rutaSlug === selectedSlug;
          const ring = p.sinSenal ? '#9CA3AF' : isOver ? '#DC2626' : '#FFFFFF';
          const icon = L.divIcon({
            className: '',
            html: `<div style="display:flex;align-items:center;gap:4px;padding:3px 8px;border-radius:9999px;background:${t.colorHex};color:#fff;font-size:11px;font-weight:800;border:${isSel ? '3px' : '2px'} solid ${ring};box-shadow:0 3px 10px rgba(0,0,0,0.4);white-space:nowrap;transform:translate(-50%,-50%);opacity:${p.sinSenal ? 0.65 : 1}">${t.unidadCodigo ?? 'BUS'} · ${t.ocupacionActual}/${t.aforoReferencial}${isOver ? ' !' : ''}</div>`,
            iconSize: [0, 0],
          });
          L.marker([p.lat, p.lon], { icon, zIndexOffset: isSel ? 1000 : 400 })
            .on('click', () => {
              setSelectedSlug(t.rutaSlug);
              setDrawerOpen(true);
            })
            .addTo(layer);
        });
    }
  }, [mode, simFleet, traslados, direction, selectedSlug]);

  // Fit bounds when toggling fullscreen or changing direction
  useEffect(() => {
    window.setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, [fullscreen, drawerOpen]);

  // Derived KPIs & selected bus
  const simBuses = Object.values(simFleet);
  const selectedRuta = rutas.find((r) => r.slug === selectedSlug) ?? rutas[0] ?? null;
  const selectedSimBus = simFleet[selectedSlug] ?? simBuses[0] ?? null;
  const selectedRealTraslado =
    traslados.find((t) => t.rutaSlug === selectedSlug && t.direction === direction) ?? null;

  const kpis = useMemo(() => {
    if (mode === 'SIM') {
      const abordo = simBuses.reduce((a, b) => a + b.passengers.length, 0);
      const sobre = simBuses.filter((b) => b.passengers.length > b.aforoReferencial).length;
      const subidas = simBuses.reduce((a, b) => a + b.totalBoarded, 0);
      const bajadas = simBuses.reduce((a, b) => a + b.totalAlighted, 0);
      const rechazos = simBuses.reduce((a, b) => a + b.totalRejected, 0);
      return {
        enCurso: simBuses.length,
        totalUnidades: simBuses.length,
        abordo,
        sobre,
        subidas,
        bajadas,
        rechazos,
      };
    }
    const dirTr = traslados.filter((t) => t.direction === direction);
    return {
      enCurso: dirTr.filter((t) => t.estadoTraslado === 'en_curso').length,
      totalUnidades: dirTr.length,
      abordo: dirTr.reduce((a, t) => a + t.ocupacionActual, 0),
      sobre: dirTr.filter((t) => t.sobreAforo).length,
      subidas: feed?.subidasHoyTotal ?? 0,
      bajadas: 0,
      rechazos: feed?.rechazosHoy.reduce((a, x) => a + x.total, 0) ?? 0,
    };
  }, [mode, simBuses, traslados, direction, feed]);

  const filteredPassengers = useMemo(() => {
    const list = selectedSimBus?.passengers ?? [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.facultad.toLowerCase().includes(q) ||
        p.boardedStop.toLowerCase().includes(q),
    );
  }, [selectedSimBus, searchTerm]);

  const activeEvents = useMemo(() => {
    if (mode === 'SIM') {
      return simEvents.filter((e) => !selectedSlug || e.rutaSlug === selectedSlug).slice(0, 30);
    }
    return [];
  }, [mode, simEvents, selectedSlug]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      void wrapperRef.current?.requestFullscreen().catch(() => undefined);
      setFullscreen(true);
    } else {
      void document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
    }
  }

  const activeOcc =
    mode === 'SIM' ? selectedSimBus?.passengers.length ?? 0 : selectedRealTraslado?.ocupacionActual ?? 0;
  const activeAforo =
    mode === 'SIM'
      ? selectedSimBus?.aforoReferencial ?? 80
      : selectedRealTraslado?.aforoReferencial ?? 80;
  const activePct = activeAforo > 0 ? Math.round((activeOcc / activeAforo) * 100) : 0;
  const isOverAforo = activeOcc > activeAforo;
  const isNearAforo = !isOverAforo && activePct >= 85;

  return (
    <div ref={wrapperRef} className="flex h-[calc(100vh-3rem)] flex-col gap-3 bg-surface-bg">
      {/* Header / Control bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-surface-border bg-white px-4 py-2.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-950 text-white">
            <Radio className={`h-4 w-4 ${simPlaying || mode === 'REAL' ? 'animate-pulse' : ''}`} />
          </div>
          <div>
            <h1 className="text-base font-bold text-stone-900">Centro de Control en Vivo · La Burra</h1>
            <p className="text-[11px] text-stone-500">
              {mode === 'SIM'
                ? 'Modo Simulación activo: datos ficticios para validar aforo, subidas y bajadas por paradero.'
                : 'Modo Real: pings GPS y lecturas desde PostgreSQL cada 4s.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode switch */}
          <div className="flex overflow-hidden rounded-xl border border-surface-border bg-stone-50 text-xs font-bold">
            <button
              onClick={() => setMode('SIM')}
              className={`px-3 py-1.5 transition ${
                mode === 'SIM' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-200/70'
              }`}
            >
              Simulación Flota
            </button>
            <button
              onClick={() => setMode('REAL')}
              className={`px-3 py-1.5 transition ${
                mode === 'REAL' ? 'bg-emerald-700 text-white' : 'text-stone-600 hover:bg-stone-200/70'
              }`}
            >
              Modo Real (API)
            </button>
          </div>

          {/* Direction */}
          <div className="flex overflow-hidden rounded-xl border border-surface-border bg-stone-50 text-xs font-bold">
            {(['IDA', 'RETORNO'] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDirection(d)}
                className={`px-3 py-1.5 ${direction === d ? 'bg-brand-950 text-white' : 'text-stone-600'}`}
              >
                {d}
              </button>
            ))}
          </div>

          {mode === 'SIM' && (
            <>
              <button
                onClick={() => setSimPlaying((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                  simPlaying ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-700 hover:bg-emerald-600'
                }`}
              >
                {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {simPlaying ? 'Pausar' : 'Reanudar'}
              </button>
              <div className="flex overflow-hidden rounded-xl border border-surface-border bg-white text-[11px] font-bold">
                {([1, 2, 4] as const).map((sp) => (
                  <button
                    key={sp}
                    onClick={() => setSimSpeed(sp)}
                    className={`px-2 py-1.5 ${simSpeed === sp ? 'bg-stone-900 text-white' : 'text-stone-500'}`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  setSimFleet(buildInitialSimFleet(rutas, traslados, direction));
                  setSimEvents([]);
                }}
                className="rounded-xl border border-surface-border bg-white p-1.5 text-stone-600 hover:bg-surface-muted"
                title="Reiniciar simulación"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </>
          )}

          <button
            onClick={toggleFullscreen}
            className="rounded-xl border border-surface-border bg-white p-1.5 text-stone-600 hover:bg-surface-muted"
            title="Pantalla completa"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Live KPI strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <MiniKpi label="Buses activos" value={`${kpis.enCurso}/${kpis.totalUnidades}`} tone="slate" />
        <MiniKpi label="A bordo ahora" value={String(kpis.abordo)} tone="brand" />
        <MiniKpi
          label="Sobre aforo (ref.)"
          value={String(kpis.sobre)}
          tone={kpis.sobre > 0 ? 'red' : 'slate'}
        />
        <MiniKpi label="Subidas" value={`+${kpis.subidas}`} tone="green" />
        <MiniKpi label="Bajadas" value={`−${kpis.bajadas}`} tone="slate" />
        <MiniKpi label="Rechazos (rojo)" value={String(kpis.rechazos)} tone={kpis.rechazos > 0 ? 'amber' : 'slate'} />
      </div>

      {/* Full Map + Floating Lateral Drawer */}
      <div className="relative min-h-[460px] flex-1 overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
        <div ref={mapContainerRef} className="h-full w-full" />

        {/* Reopen floating drawer pill */}
        {!drawerOpen && (
          <button
            onClick={() => setDrawerOpen(true)}
            className="absolute right-4 top-4 z-[500] inline-flex items-center gap-2 rounded-full bg-brand-950 px-4 py-2 text-xs font-bold text-white shadow-xl hover:bg-brand-900"
          >
            <Users className="h-4 w-4" />
            Ver pasajeros en ruta
          </button>
        )}

        {/* Floating Lateral Window */}
        {drawerOpen && (
          <aside className="absolute bottom-3 right-3 top-3 z-[500] flex w-[360px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white/95 shadow-2xl backdrop-blur-md">
            {/* Bus selector bar */}
            <div className="flex items-center justify-between border-b border-surface-border bg-brand-950 px-3.5 py-2.5 text-white">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-amber-300" />
                <span className="text-xs font-bold tracking-wide">
                  Pasajeros en Ruta {mode === 'SIM' ? '(SIM)' : '(REAL)'}
                </span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white"
                title="Ocultar panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Route switcher chips */}
            <div className="flex gap-1.5 overflow-x-auto border-b border-surface-border bg-surface-muted/70 px-2.5 py-2">
              {rutas.map((r) => {
                const sb = simFleet[r.slug];
                const rt = traslados.find((t) => t.rutaSlug === r.slug && t.direction === direction);
                const occ = mode === 'SIM' ? sb?.passengers.length ?? 0 : rt?.ocupacionActual ?? 0;
                const af = mode === 'SIM' ? sb?.aforoReferencial ?? 80 : rt?.aforoReferencial ?? 80;
                const over = occ > af;
                const isSel = r.slug === selectedSlug;
                return (
                  <button
                    key={r.slug}
                    onClick={() => {
                      setSelectedSlug(r.slug);
                      if (mode === 'SIM' && sb) {
                        mapRef.current?.panTo([sb.lat, sb.lon]);
                      } else if (rt?.posicion) {
                        mapRef.current?.panTo([rt.posicion.lat, rt.posicion.lon]);
                      }
                    }}
                    className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                      isSel
                        ? 'border-transparent text-white shadow-sm'
                        : over
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-surface-border bg-white text-stone-700'
                    }`}
                    style={isSel ? { backgroundColor: r.colorHex } : undefined}
                  >
                    {mode === 'SIM' ? sb?.unidadCodigo : rt?.unidadCodigo ?? r.slug.slice(0, 3).toUpperCase()}{' '}
                    <span className="opacity-85">
                      {occ}/{af}
                    </span>
                    {over && ' !'}
                  </button>
                );
              })}
            </div>

            {/* Selected bus aforo card */}
            {selectedRuta && (
              <div className="border-b border-surface-border px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: selectedRuta.colorHex }}
                      />
                      <span className="truncate">{selectedRuta.name}</span>
                      <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
                        {mode === 'SIM' ? selectedSimBus?.unidadCodigo : selectedRealTraslado?.unidadCodigo ?? '—'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-stone-500">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {mode === 'SIM'
                          ? `${selectedSimBus?.currentStopName ?? 'En ruta'} → ${selectedSimBus?.nextStopName ?? '—'}`
                          : selectedRealTraslado?.posicion
                            ? `${selectedRealTraslado.posicion.speedKmh} km/h · hace ${selectedRealTraslado.posicion.ageSec}s`
                            : 'Sin pings GPS'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-lg font-black leading-none ${isOverAforo ? 'text-red-600' : isNearAforo ? 'text-amber-600' : 'text-stone-900'}`}>
                      {activeOcc}
                      <span className="text-xs font-semibold text-stone-400">/{activeAforo}</span>
                    </div>
                    <div className="text-[10px] font-bold text-stone-500">{activePct}% aforo</div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverAforo ? 'bg-red-500' : isNearAforo ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, activePct)}%` }}
                  />
                </div>

                {isOverAforo ? (
                  <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    SOBRE AFORO (+{activeOcc - activeAforo}) — Informativo: siguen abordando.
                  </div>
                ) : isNearAforo ? (
                  <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Cerca del aforo referencial ({activePct}%).
                  </div>
                ) : (
                  <div className="mt-1.5 text-[10px] font-medium text-emerald-700">
                    Capacidad normal · {Math.max(0, activeAforo - activeOcc)} asientos ref. disponibles
                  </div>
                )}
              </div>
            )}

            {/* Drawer sub-tabs */}
            <div className="grid grid-cols-3 border-b border-surface-border text-[11px] font-bold">
              {(
                [
                  ['abordo', `A bordo (${activeOcc})`],
                  ['movimientos', 'Movimientos'],
                  ['paraderos', 'Paraderos'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setDrawerTab(key)}
                  className={`border-b-2 py-2 transition ${
                    drawerTab === key
                      ? 'border-brand-800 text-brand-900 bg-brand-50/40'
                      : 'border-transparent text-stone-500 hover:bg-stone-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto p-3">
              {drawerTab === 'abordo' && (
                <div className="space-y-2">
                  {mode === 'SIM' ? (
                    <>
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                        <input
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Buscar código, facultad o paradero…"
                          className="w-full rounded-lg border border-surface-border bg-stone-50 py-1.5 pl-8 pr-2.5 text-[11px] outline-none focus:border-brand-700 focus:bg-white"
                        />
                      </div>
                      <div className="space-y-1.5">
                        {filteredPassengers.slice(0, 120).map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between rounded-xl border border-surface-border px-2.5 py-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-bold text-stone-800">
                                {p.code}{' '}
                                <span className="rounded bg-stone-100 px-1 py-0.5 text-[9px] font-semibold text-stone-600">
                                  {p.facultad}
                                </span>
                              </div>
                              <div className="truncate text-[10px] text-stone-500">
                                Subió: {p.boardedStop} ({p.boardedAt})
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                              A bordo
                            </span>
                          </div>
                        ))}
                        {filteredPassengers.length === 0 && (
                          <p className="py-8 text-center text-xs text-stone-400">Bus vacío en este momento.</p>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-dashed border-surface-border p-4 text-center text-xs text-stone-500">
                      <p className="font-semibold text-stone-700">Ocupación actual: {activeOcc} estudiantes</p>
                      <p className="mt-1 text-[11px]">
                        En Modo Real consulta las subidas y bajadas recientes en la pestaña{' '}
                        <strong>Movimientos</strong>.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'movimientos' && (
                <div className="space-y-1.5">
                  {mode === 'SIM' ? (
                    activeEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
                          ev.tipo === 'SUBIDA'
                            ? 'border-emerald-200 bg-emerald-50/50'
                            : ev.tipo === 'BAJADA'
                              ? 'border-sky-200 bg-sky-50/50'
                              : 'border-red-200 bg-red-50/60'
                        }`}
                      >
                        {ev.tipo === 'SUBIDA' ? (
                          <ArrowUpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : ev.tipo === 'BAJADA' ? (
                          <ArrowDownCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-stone-800">
                            {ev.tipo === 'SUBIDA'
                              ? `Subió ${ev.studentCode}`
                              : ev.tipo === 'BAJADA'
                                ? `Bajó ${ev.studentCode}`
                                : `Rechazo (${ev.motivo})`}
                          </div>
                          <div className="truncate text-[10px] text-stone-500">
                            {ev.paradero} · {ev.facultad} · {ev.at}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    (feed?.ultimasLecturas ?? []).map((l) => (
                      <div
                        key={l.id}
                        className={`rounded-xl border px-2.5 py-2 text-[11px] ${
                          l.resEmbarque === 'verde'
                            ? 'border-emerald-200 bg-emerald-50/50'
                            : 'border-red-200 bg-red-50/50'
                        }`}
                      >
                        <div className="flex justify-between font-bold text-stone-800">
                          <span>
                            {l.tipo} · {l.codAlumno ?? '—'}
                          </span>
                          <span>{l.resEmbarque.toUpperCase()}</span>
                        </div>
                        <div className="text-[10px] text-stone-500">
                          {l.rutaNombre} ({l.unidadCodigo}) · {l.paraderoNombre ?? 'Sin paradero'}
                          {l.motivo ? ` · ${l.motivo}` : ''}
                        </div>
                      </div>
                    ))
                  )}
                  {((mode === 'SIM' && activeEvents.length === 0) ||
                    (mode === 'REAL' && (feed?.ultimasLecturas.length ?? 0) === 0)) && (
                    <p className="py-8 text-center text-xs text-stone-400">
                      Esperando paso por el próximo paradero…
                    </p>
                  )}
                </div>
              )}

              {drawerTab === 'paraderos' && selectedRuta && (
                <div className="space-y-1.5">
                  {(selectedRuta.sentidos[direction]?.paraderos ?? []).map((st, idx) => {
                    const passed = mode === 'SIM' && (selectedSimBus?.lastStopIdxVisited ?? 0) > idx;
                    const isHere = mode === 'SIM' && (selectedSimBus?.lastStopIdxVisited ?? 0) === idx;
                    const waiting =
                      mode === 'SIM'
                        ? selectedSimBus?.waitingByStop[idx] ?? 0
                        : feed?.esperandoPorParadero.find(
                            (w) => w.trasladoId === selectedRealTraslado?.id && w.paraderoId === st.id,
                          )?.cantidad ?? 0;
                    const stStat = selectedSimBus?.stopStats[idx];
                    return (
                      <div
                        key={st.id}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-[11px] ${
                          isHere
                            ? 'border-brand-700 bg-brand-50'
                            : passed
                              ? 'border-stone-200 bg-stone-50 opacity-70'
                              : 'border-surface-border bg-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                              isHere ? 'ring-2 ring-brand-300' : ''
                            }`}
                            style={{ backgroundColor: passed ? '#A8A29E' : selectedRuta.colorHex }}
                          >
                            {st.seqOrder}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-stone-800">{st.name}</div>
                            <div className="text-[10px] text-stone-500">
                              {st.scheduledTime ?? '--:--'}
                              {mode === 'SIM' && stStat
                                ? ` · +${stStat.up} / −${stStat.down}`
                                : ''}
                            </div>
                          </div>
                        </div>
                        {waiting > 0 ? (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            {waiting} esp.
                          </span>
                        ) : isHere ? (
                          <span className="shrink-0 rounded-full bg-brand-900 px-2 py-0.5 text-[10px] font-bold text-white">
                            Aquí
                          </span>
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-stone-300" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer quick actions */}
            <div className="grid grid-cols-2 gap-2 border-t border-surface-border bg-surface-muted/70 p-2.5">
              <Link
                to="/escaner"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-900 py-2 text-[11px] font-semibold text-white hover:bg-brand-800"
              >
                <QrCode className="h-3.5 w-3.5" />
                Escáner
              </Link>
              <Link
                to="/avisos"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-surface-border bg-white py-2 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Bell className="h-3.5 w-3.5" />
                Avisos
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function MiniKpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'slate' | 'brand' | 'green' | 'amber' | 'red';
}) {
  const styles = {
    slate: 'border-surface-border bg-white text-stone-900',
    brand: 'border-brand-200 bg-brand-50 text-brand-950',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-800',
    red: 'border-red-200 bg-red-50 text-red-700',
  }[tone];
  return (
    <div className={`rounded-xl border px-3 py-2 shadow-sm ${styles}`}>
      <div className="text-[10px] font-semibold uppercase tracking-wider opacity-70">{label}</div>
      <div className="text-lg font-black leading-tight">{value}</div>
    </div>
  );
}
