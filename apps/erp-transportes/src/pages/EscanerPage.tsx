import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { api, todayLimaDate } from '../lib/api';
import type { LecturaResponseDto, RutaCompletaDto, TrasladoDto } from '../types';

interface ScanEntry {
  at: string;
  codigo: string;
  tipo: 'SUBIDA' | 'BAJADA';
  res: LecturaResponseDto;
}

function playBeep(ok: boolean) {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = ok ? 880 : 240;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.12 : 0.28));
  } catch {
    // ignore audio blocked
  }
}

export function EscanerPage() {
  const [traslados, setTraslados] = useState<TrasladoDto[]>([]);
  const [rutas, setRutas] = useState<RutaCompletaDto[]>([]);
  const [trasladoId, setTrasladoId] = useState<string>('');
  const [paraderoId, setParaderoId] = useState<string>('');
  const [tipo, setTipo] = useState<'SUBIDA' | 'BAJADA'>('SUBIDA');
  const [manualCode, setManualCode] = useState('');
  const [soundOn, setSoundOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<LecturaResponseDto | null>(null);
  const [history, setHistory] = useState<ScanEntry[]>([]);

  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });

  useEffect(() => {
    Promise.all([api.getTraslados(todayLimaDate()), api.getRutas(false)]).then(([t, r]) => {
      setTraslados(t);
      setRutas(r.rutas);
      if (t[0]) setTrasladoId(String(t[0].id));
    });
    return () => {
      void stopCamera();
    };
  }, []);

  const currentTraslado = useMemo(
    () => traslados.find((t) => String(t.id) === trasladoId) ?? null,
    [traslados, trasladoId],
  );
  const currentStops = useMemo(() => {
    if (!currentTraslado) return [];
    const r = rutas.find((x) => x.id === currentTraslado.rutaId);
    return r?.sentidos[currentTraslado.direction]?.paraderos ?? [];
  }, [rutas, currentTraslado]);

  async function processCode(rawCode: string) {
    const code = rawCode.trim();
    if (!code || !trasladoId || busy) return;

    // Prevent duplicate rapid camera callbacks on same code within 2s
    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.ts < 2000) return;
    lastScanRef.current = { code, ts: now };

    setBusy(true);
    try {
      const res = await api.postLectura({
        trasladoId: Number(trasladoId),
        codigoEscaneado: code,
        tipo,
        paraderoId: paraderoId ? Number(paraderoId) : null,
      });
      setLastResult(res);
      if (soundOn) playBeep(res.resEmbarque === 'verde');
      setHistory((prev) => [{ at: new Date().toLocaleTimeString('es-PE'), codigo: code, tipo, res }, ...prev.slice(0, 29)]);
    } catch (err) {
      const fallback: LecturaResponseDto = {
        ok: false,
        resEmbarque: 'rojo',
        motivo: 'error_red',
        mensaje: err instanceof Error ? err.message : 'Error registrando lectura.',
      };
      setLastResult(fallback);
      if (soundOn) playBeep(false);
    } finally {
      setBusy(false);
      setManualCode('');
      inputRef.current?.focus();
    }
  }

  async function startCamera() {
    setCamError(null);
    try {
      const scanner = new Html5Qrcode('qr-reader-box');
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void processCode(decodedText);
        },
        () => undefined,
      );
      setCamActive(true);
    } catch (err) {
      setCamError(err instanceof Error ? err.message : 'No se pudo acceder a la cámara.');
      setCamActive(false);
    }
  }

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setCamActive(false);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void processCode(manualCode);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Escáner de Embarque</h1>
          <p className="text-sm text-stone-500">
            Compatible con lector USB/Bluetooth y cámara del celular (QR opaco <code>UNI-B1.*</code> o carné).
          </p>
        </div>
        <button
          onClick={() => setSoundOn((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-semibold text-stone-700"
        >
          {soundOn ? <Volume2 className="h-4 w-4 text-emerald-700" /> : <VolumeX className="h-4 w-4 text-stone-400" />}
          {soundOn ? 'Sonido activo' : 'Silenciado'}
        </button>
      </div>

      {/* Controls */}
      <div className="grid gap-3 rounded-2xl border border-surface-border bg-white p-4 shadow-sm sm:grid-cols-3">
        <label className="text-xs font-semibold text-stone-600">
          Traslado activo
          <select
            value={trasladoId}
            onChange={(e) => {
              setTrasladoId(e.target.value);
              setParaderoId('');
            }}
            className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-xs"
          >
            {traslados.map((t) => (
              <option key={t.id} value={t.id}>
                {t.rutaNombre} · {t.direction} · {t.horaPartida} ({t.unidadCodigo})
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-semibold text-stone-600">
          Paradero actual (opcional)
          <select
            value={paraderoId}
            onChange={(e) => setParaderoId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-xs"
          >
            <option value="">Sin especificar</option>
            {currentStops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.seqOrder}. {s.name}
              </option>
            ))}
          </select>
        </label>

        <div className="text-xs font-semibold text-stone-600">
          Tipo de registro
          <div className="mt-1 grid grid-cols-2 overflow-hidden rounded-xl border border-surface-border">
            {(['SUBIDA', 'BAJADA'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTipo(m)}
                className={`py-2 text-xs font-bold transition ${
                  tipo === m ? 'bg-brand-900 text-white' : 'bg-white text-stone-600 hover:bg-surface-muted'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Giant traffic light card */}
      {lastResult && (
        <div
          className={`rounded-2xl border-2 p-6 text-center shadow-sm transition-all ${
            lastResult.resEmbarque === 'verde'
              ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
              : 'border-red-500 bg-red-50 text-red-950'
          }`}
        >
          <div className="flex flex-col items-center gap-2">
            {lastResult.resEmbarque === 'verde' ? (
              <CheckCircle2 className="h-14 w-14 text-emerald-600" />
            ) : (
              <XCircle className="h-14 w-14 text-red-600" />
            )}
            <div className="text-2xl font-black uppercase tracking-wide">
              {lastResult.resEmbarque === 'verde' ? 'VERDE · PASA' : 'ROJO · RECHAZADO'}
            </div>
            {lastResult.student && (
              <div className="text-base font-bold">
                {lastResult.student.fullName} ({lastResult.student.codAlumno} ·{' '}
                {lastResult.student.facultadAbreviatura})
              </div>
            )}
            <p className="text-sm opacity-90">{lastResult.mensaje ?? lastResult.motivo}</p>
            {lastResult.aforoVivo && (
              <div
                className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  lastResult.aforoVivo.sobreAforo
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-white/80 text-emerald-900'
                }`}
              >
                {lastResult.aforoVivo.sobreAforo && <AlertTriangle className="h-3.5 w-3.5" />}
                Ocupación referencial: {lastResult.aforoVivo.ocupacionActual}/
                {lastResult.aforoVivo.aforoReferencial}
                {lastResult.aforoVivo.sobreAforo ? ' (sobre aforo — informativo)' : ''}
              </div>
            )}
          </div>
        </div>
      )}

      {/* USB/Manual input + Camera */}
      <div className="grid gap-4 md:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-sm font-bold text-stone-800">
            <Keyboard className="h-4 w-4 text-brand-800" />
            Lector USB / Código manual
          </h2>
          <input
            ref={inputRef}
            autoFocus
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Escanea QR o código UNI y presiona Enter"
            className="w-full rounded-xl border border-surface-border bg-stone-50 px-3.5 py-3 font-mono text-sm outline-none focus:border-brand-700 focus:bg-white focus:ring-2 focus:ring-brand-100"
          />
          <button
            type="submit"
            disabled={busy || !manualCode.trim()}
            className="w-full rounded-xl bg-brand-900 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
          >
            {busy ? 'Validando…' : `Registrar ${tipo}`}
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <Camera className="h-4 w-4 text-brand-800" />
              Cámara del dispositivo
            </h2>
            <button
              type="button"
              onClick={() => (camActive ? void stopCamera() : void startCamera())}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                camActive ? 'bg-stone-700 hover:bg-stone-600' : 'bg-emerald-700 hover:bg-emerald-600'
              }`}
            >
              {camActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              {camActive ? 'Detener' : 'Activar cámara'}
            </button>
          </div>
          <div
            id="qr-reader-box"
            className="min-h-[160px] overflow-hidden rounded-xl border border-dashed border-surface-border bg-stone-50"
          />
          {camError && <p className="text-xs text-red-600">{camError}</p>}
        </div>
      </div>

      {/* History */}
      <div className="rounded-2xl border border-surface-border bg-white p-4 shadow-sm">
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-stone-500">
          Últimas lecturas ({history.length})
        </h3>
        <div className="max-h-60 divide-y divide-surface-border overflow-y-auto text-xs">
          {history.map((h, i) => (
            <div key={i} className="flex items-center justify-between gap-2 py-2">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    h.res.resEmbarque === 'verde' ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <span className="font-mono text-[11px] text-stone-500">{h.at}</span>
                <span className="font-semibold text-stone-800">{h.tipo}</span>
                <span className="truncate max-w-[200px] text-stone-600">
                  {h.res.student ? `${h.res.student.codAlumno} · ${h.res.student.fullName}` : h.codigo}
                </span>
              </div>
              <span className="text-[11px] font-medium text-stone-500">
                {h.res.resEmbarque === 'verde' ? 'OK' : h.res.motivo}
              </span>
            </div>
          ))}
          {history.length === 0 && (
            <p className="py-5 text-center text-stone-400">Aún no hay lecturas en esta sesión.</p>
          )}
        </div>
      </div>
    </div>
  );
}
