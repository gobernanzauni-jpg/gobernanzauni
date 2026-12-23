import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import {
  ArrowDown,
  ArrowUp,
  MapPin,
  Plus,
  Route as RouteIcon,
  Save,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { api, haversineKm } from '../lib/api';
import type { ParaderoMaestroDto, RutaCompletaDto, RutaStopDto } from '../types';

const UNI_CENTER: [number, number] = [-12.0192, -77.0488];

type MapMode = 'view' | 'add_stop' | 'draw_poly';

export function RutasEditorPage() {
  const [rutas, setRutas] = useState<RutaCompletaDto[]>([]);
  const [allStops, setAllStops] = useState<ParaderoMaestroDto[]>([]);
  const [selectedRutaId, setSelectedRutaId] = useState<number | null>(null);
  const [direction, setDirection] = useState<'IDA' | 'RETORNO'>('IDA');
  const [showAllRutas, setShowAllRutas] = useState(false);
  const [mapMode, setMapMode] = useState<MapMode>('view');
  const [versionTag, setVersionTag] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Polyline draft when editing
  const [polyDraft, setPolyDraft] = useState<Array<[number, number]>>([]);
  const [polyDirty, setPolyDirty] = useState(false);

  // New route modal state
  const [showNewRuta, setShowNewRuta] = useState(false);
  const [newRutaForm, setNewRutaForm] = useState({
    slug: '',
    name: '',
    zone: '',
    colorHex: '#7A1610',
    puntoUni: 'Coliseo UNI',
    horaPartidaIda: '05:20',
    horaPartidaRetorno: '20:00',
    horarioPorConfirmar: false,
  });

  // Add stop draft (triggered by clicking map in add_stop mode)
  const [pendingStopCoord, setPendingStopCoord] = useState<[number, number] | null>(null);
  const [addStopMode, setAddStopMode] = useState<'new' | 'existing'>('new');
  const [existingStopId, setExistingStopId] = useState<string>('');
  const [newStopName, setNewStopName] = useState('');
  const [newStopRef, setNewStopRef] = useState('');
  const [newStopRadius, setNewStopRadius] = useState('60');
  const [newStopMin, setNewStopMin] = useState('');

  // Edit stop modal
  const [editingStop, setEditingStop] = useState<RutaStopDto | null>(null);
  const [editStopForm, setEditStopForm] = useState({
    name: '',
    reference: '',
    geofenceRadiusM: '60',
  });

  // Sentido schedule form
  const [sentidoForm, setSentidoForm] = useState({
    puntoUni: '',
    horaPartida: '',
    horarioPorConfirmar: false,
    notaHorario: '',
  });

  // Route metadata form
  const [rutaMetaForm, setRutaMetaForm] = useState({
    name: '',
    zone: '',
    colorHex: '#7A1610',
  });

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const mapModeRef = useRef<MapMode>(mapMode);
  mapModeRef.current = mapMode;

  const selectedRuta = useMemo(
    () => rutas.find((r) => r.id === selectedRutaId) ?? null,
    [rutas, selectedRutaId],
  );
  const selectedSentido = selectedRuta ? selectedRuta.sentidos[direction] : null;

  async function loadAll(keepSelected = true) {
    const [cat, stops] = await Promise.all([api.getRutas(true), api.getParaderos()]);
    setRutas(cat.rutas);
    setVersionTag(cat.versionTag);
    setAllStops(stops);
    if (!keepSelected || !selectedRutaId) {
      const firstActive = cat.rutas.find((r) => r.active) ?? cat.rutas[0];
      if (firstActive) setSelectedRutaId(firstActive.id);
    }
  }

  useEffect(() => {
    void loadAll(false).catch((err) =>
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error cargando rutas.' }),
    );
  }, []);

  // Sync forms when selected route or direction changes
  useEffect(() => {
    if (selectedRuta) {
      setRutaMetaForm({
        name: selectedRuta.name,
        zone: selectedRuta.zone,
        colorHex: selectedRuta.colorHex,
      });
    }
    if (selectedSentido) {
      setSentidoForm({
        puntoUni: selectedSentido.puntoUni,
        horaPartida: selectedSentido.horaPartida,
        horarioPorConfirmar: selectedSentido.horarioPorConfirmar,
        notaHorario: selectedSentido.notaHorario ?? '',
      });
      setPolyDraft(selectedSentido.polyline ?? []);
      setPolyDirty(false);
    } else {
      setPolyDraft([]);
      setPolyDirty(false);
    }
  }, [selectedRuta, selectedSentido]);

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
    const group = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const lat = Number(ev.latlng.lat.toFixed(6));
      const lon = Number(ev.latlng.lng.toFixed(6));
      if (mapModeRef.current === 'add_stop') {
        setPendingStopCoord([lat, lon]);
      } else if (mapModeRef.current === 'draw_poly') {
        setPolyDraft((prev) => [...prev, [lat, lon]]);
        setPolyDirty(true);
      }
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-render routes & draggable stop markers whenever data/mode changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (showAllRutas) {
      for (const r of rutas.filter((x) => x.active)) {
        const s = r.sentidos[direction];
        if (!s || s.polyline.length < 2) continue;
        const isSel = r.id === selectedRutaId;
        L.polyline(s.polyline, {
          color: r.colorHex,
          weight: isSel ? 6 : 3,
          opacity: isSel ? 0.95 : 0.45,
        })
          .bindTooltip(`${r.name} (${direction})`, { sticky: true })
          .addTo(group);
      }
    }

    if (selectedRuta && selectedSentido) {
      const lineCoords = mapMode === 'draw_poly' || polyDirty ? polyDraft : selectedSentido.polyline;
      if (lineCoords.length >= 2) {
        L.polyline(lineCoords, {
          color: selectedRuta.colorHex,
          weight: 5,
          opacity: 0.92,
          dashArray: polyDirty ? '8 6' : undefined,
        }).addTo(group);
      }

      if (mapMode === 'draw_poly') {
        polyDraft.forEach(([lat, lon], idx) => {
          L.circleMarker([lat, lon], {
            radius: 4,
            color: '#fff',
            weight: 1.5,
            fillColor: selectedRuta.colorHex,
            fillOpacity: 1,
          })
            .bindTooltip(`Punto #${idx + 1}`)
            .addTo(group);
        });
      }

      selectedSentido.paraderos.forEach((st) => {
        const isUni = /UNI|Coliseo/i.test(st.name);
        const icon = L.divIcon({
          className: '',
          html: `<div class="stop-pin ${isUni ? 'stop-pin-uni' : ''}" style="background:${selectedRuta.colorHex}">${st.seqOrder}</div>`,
          iconSize: isUni ? [30, 30] : [26, 26],
          iconAnchor: isUni ? [15, 15] : [13, 13],
        });
        const marker = L.marker([st.lat, st.lon], {
          icon,
          draggable: mapMode === 'view',
          title: `${st.seqOrder}. ${st.name} (arrastra para mover)`,
        });
        marker.bindPopup(
          `<div style="font-size:12px"><strong>${st.seqOrder}. ${st.name}</strong><br/>${st.scheduledTime ?? ''} · Radio ${st.geofenceRadiusM}m<br/><span style="color:#78716c">Arrastra el pin para mover</span></div>`,
        );
        marker.on('click', () => {
          setEditingStop(st);
          setEditStopForm({
            name: st.name,
            reference: st.reference ?? '',
            geofenceRadiusM: String(st.geofenceRadiusM),
          });
        });
        marker.on('dragend', async () => {
          const pos = marker.getLatLng();
          try {
            await api.updateParadero(st.id, {
              lat: Number(pos.lat.toFixed(6)),
              lon: Number(pos.lng.toFixed(6)),
            });
            setFeedback({ type: 'ok', text: `Paradero "${st.name}" reubicado en mapa (versión de ruta actualizada).` });
            await loadAll(true);
          } catch (err) {
            setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error moviendo paradero.' });
          }
        });
        marker.addTo(group);
      });
    }

    if (pendingStopCoord) {
      L.circleMarker(pendingStopCoord, {
        radius: 9,
        color: '#4F0E0A',
        weight: 3,
        fillColor: '#FDE68A',
        fillOpacity: 0.9,
      }).addTo(group);
    }
  }, [rutas, selectedRuta, selectedSentido, direction, showAllRutas, mapMode, polyDraft, polyDirty, pendingStopCoord, selectedRutaId]);

  // Fit bounds when switching route/direction
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedSentido) return;
    const pts: Array<[number, number]> =
      selectedSentido.polyline.length > 0
        ? selectedSentido.polyline
        : selectedSentido.paraderos.map((p) => [p.lat, p.lon]);
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 14 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 14);
    }
  }, [selectedRutaId, direction]);

  async function handleCreateRuta(e: FormEvent) {
    e.preventDefault();
    try {
      const created = await api.createRuta(newRutaForm);
      setShowNewRuta(false);
      setNewRutaForm({
        slug: '',
        name: '',
        zone: '',
        colorHex: '#7A1610',
        puntoUni: 'Coliseo UNI',
        horaPartidaIda: '05:20',
        horaPartidaRetorno: '20:00',
        horarioPorConfirmar: false,
      });
      setFeedback({ type: 'ok', text: `Ruta "${created.name}" creada.` });
      await loadAll(true);
      setSelectedRutaId(created.id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error creando ruta.' });
    }
  }

  async function handleSaveRutaMeta() {
    if (!selectedRuta) return;
    try {
      await api.updateRuta(selectedRuta.id, rutaMetaForm);
      setFeedback({ type: 'ok', text: `Metadatos de "${rutaMetaForm.name}" guardados.` });
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error guardando ruta.' });
    }
  }

  async function handleDeleteRuta() {
    if (!selectedRuta) return;
    if (!window.confirm(`¿Eliminar la ruta "${selectedRuta.name}"? Si tiene viajes históricos se desactivará lógicamente.`)) return;
    try {
      const res = await api.deleteRuta(selectedRuta.id);
      setFeedback({
        type: 'ok',
        text:
          res.mode === 'PHYSICAL_DELETE'
            ? 'Ruta eliminada físicamente (no tenía historial).'
            : 'Ruta desactivada lógicamente (se conservan reportes históricos).',
      });
      await loadAll(false);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error eliminando ruta.' });
    }
  }

  async function handleSaveSentido() {
    if (!selectedRuta || !selectedSentido) return;
    try {
      await api.updateSentido(selectedRuta.id, direction, {
        puntoUni: sentidoForm.puntoUni,
        horaPartida: sentidoForm.horaPartida,
        horarioPorConfirmar: sentidoForm.horarioPorConfirmar,
        notaHorario: sentidoForm.notaHorario.trim() || null,
      });
      setFeedback({ type: 'ok', text: `Horario de ${direction} guardado (horas de paraderos recalculadas).` });
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error guardando horario.' });
    }
  }

  async function handleSavePolyline() {
    if (!selectedRuta || !selectedSentido) return;
    const dist = haversineKm(polyDraft);
    try {
      await api.updateSentido(selectedRuta.id, direction, {
        polyline: polyDraft,
        distanceKm: dist,
        estimatedMin: Math.max(5, Math.round((dist / 22) * 60)),
      });
      setPolyDirty(false);
      setMapMode('view');
      setFeedback({ type: 'ok', text: `Trazo guardado (${polyDraft.length} puntos, ${dist} km).` });
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error guardando trazo.' });
    }
  }

  async function handleAddStopSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedRuta || !pendingStopCoord) return;
    try {
      if (addStopMode === 'existing') {
        if (!existingStopId) return;
        await api.addParaderoToSentido(selectedRuta.id, direction, {
          existingParaderoId: Number(existingStopId),
          minutesFromStart: newStopMin ? Number(newStopMin) : undefined,
        });
      } else {
        await api.addParaderoToSentido(selectedRuta.id, direction, {
          name: newStopName.trim(),
          lat: pendingStopCoord[0],
          lon: pendingStopCoord[1],
          geofenceRadiusM: Number(newStopRadius) || 60,
          reference: newStopRef.trim() || null,
          minutesFromStart: newStopMin ? Number(newStopMin) : undefined,
        });
      }
      setPendingStopCoord(null);
      setNewStopName('');
      setNewStopRef('');
      setNewStopMin('');
      setMapMode('view');
      setFeedback({ type: 'ok', text: 'Paradero añadido a la variante.' });
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error añadiendo paradero.' });
    }
  }

  async function handleSaveStopEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingStop) return;
    try {
      await api.updateParadero(editingStop.id, {
        name: editStopForm.name.trim(),
        reference: editStopForm.reference.trim() || null,
        geofenceRadiusM: Number(editStopForm.geofenceRadiusM) || 60,
      });
      setEditingStop(null);
      setFeedback({ type: 'ok', text: 'Paradero actualizado.' });
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error actualizando paradero.' });
    }
  }

  async function handleRemoveStop(rpId: number) {
    if (!selectedRuta) return;
    try {
      await api.removeParaderoFromSentido(selectedRuta.id, direction, rpId);
      setEditingStop(null);
      setFeedback({ type: 'ok', text: 'Paradero quitado del recorrido.' });
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error quitando paradero.' });
    }
  }

  async function handleMoveStop(index: number, delta: -1 | 1) {
    if (!selectedRuta || !selectedSentido) return;
    const list = [...selectedSentido.paraderos];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    try {
      await api.reorderParaderos(
        selectedRuta.id,
        direction,
        list.map((s) => s.rutaParaderoId),
      );
      await loadAll(true);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error reordenando paraderos.' });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Rutas y Editor en Mapa</h1>
          <p className="text-sm text-stone-500">
            Agrega, mueve (arrastrar pin), reordena o elimina rutas y paraderos en vivo. Versión catálogo:{' '}
            <code className="rounded bg-stone-200/70 px-1.5 py-0.5 text-xs">{versionTag || '—'}</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-medium text-stone-700">
            <input
              type="checkbox"
              checked={showAllRutas}
              onChange={(e) => setShowAllRutas(e.target.checked)}
              className="rounded border-stone-300"
            />
            Ver todas las rutas
          </label>
          <button
            onClick={() => setShowNewRuta(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" />
            Nueva ruta
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="ml-3 opacity-60 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Route chips */}
      <div className="flex flex-wrap items-center gap-2">
        {rutas.map((r) => {
          const active = r.id === selectedRutaId;
          return (
            <button
              key={r.id}
              onClick={() => setSelectedRutaId(r.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-surface-border bg-white text-stone-700 hover:bg-surface-muted'
              } ${!r.active ? 'opacity-55 line-through' : ''}`}
              style={active ? { backgroundColor: r.colorHex } : undefined}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-white/60"
                style={{ backgroundColor: r.colorHex }}
              />
              {r.name}
            </button>
          );
        })}

        <div className="ml-auto flex overflow-hidden rounded-xl border border-surface-border bg-white">
          {(['IDA', 'RETORNO'] as const).map((dir) => (
            <button
              key={dir}
              onClick={() => {
                setDirection(dir);
                setMapMode('view');
                setPendingStopCoord(null);
              }}
              className={`px-4 py-1.5 text-xs font-bold transition ${
                direction === dir ? 'bg-brand-950 text-white' : 'text-stone-600 hover:bg-surface-muted'
              }`}
            >
              {dir}
            </button>
          ))}
        </div>
      </div>

      {/* Main split: Map + Side Editor */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          {/* Map mode toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-surface-border bg-white px-3 py-2.5 shadow-sm">
            <button
              onClick={() => {
                setMapMode('view');
                setPendingStopCoord(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                mapMode === 'view' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-surface-muted'
              }`}
            >
              Mover pines
            </button>
            <button
              onClick={() => {
                setMapMode('add_stop');
                setPendingStopCoord(null);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                mapMode === 'add_stop' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-surface-muted'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              Clic en mapa: añadir paradero
            </button>
            <button
              onClick={() => setMapMode('draw_poly')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                mapMode === 'draw_poly' ? 'bg-sky-700 text-white' : 'text-stone-600 hover:bg-surface-muted'
              }`}
            >
              <RouteIcon className="h-3.5 w-3.5" />
              Editar trazo ({polyDraft.length} pts)
            </button>

            {mapMode === 'draw_poly' && (
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setPolyDraft((p) => p.slice(0, -1));
                    setPolyDirty(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-surface-border px-2.5 py-1.5 text-xs text-stone-700 hover:bg-surface-muted"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Deshacer
                </button>
                <button
                  onClick={() => {
                    setPolyDraft([]);
                    setPolyDirty(true);
                  }}
                  className="rounded-lg border border-surface-border px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50"
                >
                  Limpiar
                </button>
                <button
                  onClick={() => void handleSavePolyline()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar trazo
                </button>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
            <div ref={mapContainerRef} className="h-[560px] w-full" />
          </div>

          <p className="text-[11px] text-stone-500">
            {mapMode === 'view' && 'Tip: arrastra cualquier pin numerado para reubicarlo o haz clic en él para editarlo o quitarlo.'}
            {mapMode === 'add_stop' && 'Haz clic en cualquier punto del mapa para crear o vincular un paradero en esa coordenada.'}
            {mapMode === 'draw_poly' && 'Haz clic en el mapa para agregar vértices al trazo de la ruta y pulsa "Guardar trazo".'}
          </p>
        </div>

        {/* Right panel: Schedule, Metadata, Stops list */}
        <div className="space-y-4 xl:col-span-4">
          {pendingStopCoord && (
            <form
              onSubmit={handleAddStopSubmit}
              className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-50/70 p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                  Nuevo paradero ({pendingStopCoord[0]}, {pendingStopCoord[1]})
                </h3>
                <button type="button" onClick={() => setPendingStopCoord(null)}>
                  <X className="h-4 w-4 text-amber-800" />
                </button>
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAddStopMode('new')}
                  className={`flex-1 rounded-lg py-1 font-semibold ${
                    addStopMode === 'new' ? 'bg-amber-700 text-white' : 'bg-white text-amber-900'
                  }`}
                >
                  Crear nuevo
                </button>
                <button
                  type="button"
                  onClick={() => setAddStopMode('existing')}
                  className={`flex-1 rounded-lg py-1 font-semibold ${
                    addStopMode === 'existing' ? 'bg-amber-700 text-white' : 'bg-white text-amber-900'
                  }`}
                >
                  Usar existente
                </button>
              </div>
              {addStopMode === 'new' ? (
                <>
                  <input
                    required
                    placeholder="Nombre del paradero"
                    value={newStopName}
                    onChange={(e) => setNewStopName(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    placeholder="Referencia (opcional)"
                    value={newStopRef}
                    onChange={(e) => setNewStopRef(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      placeholder="Radio (m)"
                      value={newStopRadius}
                      onChange={(e) => setNewStopRadius(e.target.value)}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Min desde salida"
                      value={newStopMin}
                      onChange={(e) => setNewStopMin(e.target.value)}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </>
              ) : (
                <>
                  <select
                    required
                    value={existingStopId}
                    onChange={(e) => setExistingStopId(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">Selecciona paradero maestro…</option>
                    {allStops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Min desde salida (opcional)"
                    value={newStopMin}
                    onChange={(e) => setNewStopMin(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                  />
                </>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-amber-800 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Agregar al recorrido ({direction})
              </button>
            </form>
          )}

          {selectedRuta && (
            <div className="space-y-3 rounded-2xl border border-surface-border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Ruta · v{selectedRuta.version}
                </h2>
                <button
                  onClick={() => void handleDeleteRuta()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <input
                  value={rutaMetaForm.name}
                  onChange={(e) => setRutaMetaForm((f) => ({ ...f, name: e.target.value }))}
                  className="col-span-3 rounded-lg border border-surface-border px-2.5 py-1.5 text-xs font-semibold"
                />
                <input
                  type="color"
                  value={rutaMetaForm.colorHex}
                  onChange={(e) => setRutaMetaForm((f) => ({ ...f, colorHex: e.target.value }))}
                  className="h-8 w-full cursor-pointer rounded-lg border border-surface-border"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={rutaMetaForm.zone}
                  onChange={(e) => setRutaMetaForm((f) => ({ ...f, zone: e.target.value }))}
                  placeholder="Zona / distritos"
                  className="flex-1 rounded-lg border border-surface-border px-2.5 py-1.5 text-xs"
                />
                <button
                  onClick={() => void handleSaveRutaMeta()}
                  className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-700"
                >
                  Guardar
                </button>
              </div>
            </div>
          )}

          {selectedSentido && (
            <div className="space-y-3 rounded-2xl border border-surface-border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Horario {direction}
                </h2>
                <span className="text-[11px] text-stone-400">
                  {selectedSentido.distanceKm} km · ~{selectedSentido.estimatedMin} min
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-semibold text-stone-600">
                  Salida
                  <input
                    type="time"
                    value={sentidoForm.horaPartida}
                    onChange={(e) => setSentidoForm((f) => ({ ...f, horaPartida: e.target.value }))}
                    className="mt-0.5 w-full rounded-lg border border-surface-border px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="text-[11px] font-semibold text-stone-600">
                  Punto UNI
                  <input
                    value={sentidoForm.puntoUni}
                    onChange={(e) => setSentidoForm((f) => ({ ...f, puntoUni: e.target.value }))}
                    className="mt-0.5 w-full rounded-lg border border-surface-border px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={sentidoForm.horarioPorConfirmar}
                  onChange={(e) => setSentidoForm((f) => ({ ...f, horarioPorConfirmar: e.target.checked }))}
                />
                Horario por confirmar
              </label>
              <button
                onClick={() => void handleSaveSentido()}
                className="w-full rounded-lg bg-brand-900 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
              >
                Guardar horario {direction}
              </button>
            </div>
          )}

          {selectedSentido && (
            <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-sm">
              <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                Paraderos ({selectedSentido.paraderos.length})
              </h2>
              <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                {selectedSentido.paraderos.map((st, idx) => (
                  <div
                    key={st.rutaParaderoId}
                    className="flex items-center gap-2 rounded-xl border border-surface-border px-2.5 py-2 text-xs hover:bg-surface-bg"
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                      style={{ backgroundColor: selectedRuta?.colorHex ?? '#7A1610' }}
                    >
                      {st.seqOrder}
                    </span>
                    <button
                      onClick={() => {
                        setEditingStop(st);
                        setEditStopForm({
                          name: st.name,
                          reference: st.reference ?? '',
                          geofenceRadiusM: String(st.geofenceRadiusM),
                        });
                        mapRef.current?.setView([st.lat, st.lon], 15);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-semibold text-stone-800">{st.name}</div>
                      <div className="text-[10px] text-stone-400">
                        {st.scheduledTime ?? '--:--'} · +{st.minutesFromStart} min
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        disabled={idx === 0}
                        onClick={() => void handleMoveStop(idx, -1)}
                        className="rounded p-1 text-stone-500 hover:bg-stone-200 disabled:opacity-30"
                        title="Subir"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        disabled={idx === selectedSentido.paraderos.length - 1}
                        onClick={() => void handleMoveStop(idx, 1)}
                        className="rounded p-1 text-stone-500 hover:bg-stone-200 disabled:opacity-30"
                        title="Bajar"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => void handleRemoveStop(st.rutaParaderoId)}
                        className="rounded p-1 text-red-600 hover:bg-red-50"
                        title="Quitar de ruta"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit stop modal */}
      {editingStop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSaveStopEdit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">Editar paradero #{editingStop.seqOrder}</h3>
              <button type="button" onClick={() => setEditingStop(null)}>
                <X className="h-4 w-4 text-stone-500" />
              </button>
            </div>
            <label className="block text-xs font-semibold text-stone-600">
              Nombre
              <input
                required
                value={editStopForm.name}
                onChange={(e) => setEditStopForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-stone-600">
              Referencia
              <input
                value={editStopForm.reference}
                onChange={(e) => setEditStopForm((f) => ({ ...f, reference: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-stone-600">
              Radio geocerca (m)
              <input
                type="number"
                min={10}
                max={1000}
                value={editStopForm.geofenceRadiusM}
                onChange={(e) => setEditStopForm((f) => ({ ...f, geofenceRadiusM: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <p className="text-[11px] text-stone-400">
              Coordenadas: {editingStop.lat}, {editingStop.lon} (arrastra el pin en el mapa para moverlo).
            </p>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => void handleRemoveStop(editingStop.rutaParaderoId)}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Quitar de ruta
              </button>
              <button
                type="submit"
                className="rounded-xl bg-brand-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
              >
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create new route modal */}
      {showNewRuta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleCreateRuta}
            className="w-full max-w-md space-y-3.5 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Nueva ruta de La Burra</h3>
              <button type="button" onClick={() => setShowNewRuta(false)}>
                <X className="h-4 w-4 text-stone-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-stone-600">
                Nombre
                <input
                  required
                  placeholder="Ej. Ruta Este"
                  value={newRutaForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setNewRutaForm((f) => ({
                      ...f,
                      name,
                      slug: name
                        .toLowerCase()
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, ''),
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-stone-600">
                Slug
                <input
                  required
                  value={newRutaForm.slug}
                  onChange={(e) => setNewRutaForm((f) => ({ ...f, slug: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-4 gap-3">
              <label className="col-span-3 text-xs font-semibold text-stone-600">
                Zona / distritos
                <input
                  value={newRutaForm.zone}
                  onChange={(e) => setNewRutaForm((f) => ({ ...f, zone: e.target.value }))}
                  placeholder="SJL · Ate"
                  className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-stone-600">
                Color
                <input
                  type="color"
                  value={newRutaForm.colorHex}
                  onChange={(e) => setNewRutaForm((f) => ({ ...f, colorHex: e.target.value }))}
                  className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-surface-border"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-stone-600">
                Salida IDA
                <input
                  type="time"
                  value={newRutaForm.horaPartidaIda}
                  onChange={(e) => setNewRutaForm((f) => ({ ...f, horaPartidaIda: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-stone-600">
                Salida RETORNO
                <input
                  type="time"
                  value={newRutaForm.horaPartidaRetorno}
                  onChange={(e) => setNewRutaForm((f) => ({ ...f, horaPartidaRetorno: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-brand-900 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              Crear ruta
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
