import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bus, Map as MapIcon, Navigation, QrCode, Radio, RefreshCw, Users } from 'lucide-react';
import { api, todayLimaDate } from '../lib/api';
import type { ReportesResumenDto, TrasladoDto, UnidadDto } from '../types';

export function DashboardPage() {
  const [traslados, setTraslados] = useState<TrasladoDto[]>([]);
  const [unidades, setUnidades] = useState<UnidadDto[]>([]);
  const [resumen, setResumen] = useState<ReportesResumenDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [t, u, r] = await Promise.all([
        api.getTraslados(todayLimaDate()),
        api.getUnidades(),
        api.getReportesResumen(),
      ]);
      setTraslados(t);
      setUnidades(u);
      setResumen(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const enCurso = traslados.filter((t) => t.estadoTraslado === 'en_curso').length;
  const ocupacionTotal = traslados.reduce((acc, t) => acc + t.ocupacionActual, 0);
  const sobreAforo = traslados.filter((t) => t.sobreAforo).length;
  const unidadesActivas = unidades.filter((u) => u.active && u.status === 'ACTIVO').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Panel Operativo · La Burra</h1>
          <p className="text-sm text-stone-500">Operación del día {todayLimaDate()} (actualización cada 15s)</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/centro-control"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-900"
          >
            <Radio className="h-4 w-4 text-amber-300" />
            Centro de Control
          </Link>
          <Link
            to="/rutas"
            className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-muted"
          >
            <MapIcon className="h-4 w-4 text-brand-800" />
            Editor de rutas
          </Link>
          <Link
            to="/escaner"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <QrCode className="h-4 w-4" />
            Abrir escáner
          </Link>
          <button
            onClick={() => void load()}
            className="rounded-xl border border-surface-border bg-white p-2 text-stone-600 hover:bg-surface-muted"
            title="Actualizar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Traslados en curso"
          value={`${enCurso} / ${traslados.length}`}
          hint="IDA y RETORNO programados hoy"
          icon={Navigation}
          tone="brand"
        />
        <KpiCard
          label="Flota operativa"
          value={`${unidadesActivas} / ${unidades.length}`}
          hint="Unidades con estado ACTIVO"
          icon={Bus}
          tone="slate"
        />
        <KpiCard
          label="Estudiantes a bordo (hoy)"
          value={String(ocupacionTotal)}
          hint={`${resumen?.totalViajes ?? 0} viajes históricos`}
          icon={Users}
          tone="green"
        />
        <KpiCard
          label="Sobre aforo referencial"
          value={String(sobreAforo)}
          hint="Solo seguimiento (no bloquea)"
          icon={AlertTriangle}
          tone={sobreAforo > 0 ? 'amber' : 'slate'}
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-surface-border px-5 py-3.5">
          <h2 className="text-sm font-bold text-stone-800">Traslados del día</h2>
          <span className="text-xs text-stone-400">
            El aforo referencial es informativo: los estudiantes pueden abordar igual.
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-muted text-[11px] uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-3">Ruta</th>
                <th className="px-4 py-3">Sentido</th>
                <th className="px-4 py-3">Salida</th>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Ocupación (ref.)</th>
                <th className="px-4 py-3">GPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {traslados.map((t) => {
                const pct = Math.min(140, Math.round(t.porcentajeAforo || 0));
                return (
                  <tr key={t.id} className="hover:bg-surface-bg/70">
                    <td className="px-5 py-3 font-medium text-stone-900">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: t.colorHex }}
                        />
                        {t.rutaNombre}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                        {t.direction}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-700">
                      {t.horaPartida}
                      {t.horarioPorConfirmar && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-800">
                          Por confirmar
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      {t.unidadCodigo ? `${t.unidadCodigo} (${t.unidadPlaca})` : 'Sin asignar'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge estado={t.estadoTraslado} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-[140px] items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                          <div
                            className={`h-full rounded-full ${
                              t.sobreAforo ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-stone-700">
                          {t.ocupacionActual}/{t.aforoReferencial}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {!t.posicion ? (
                        <span className="text-stone-400">Sin pings</span>
                      ) : t.posicion.sinSenal ? (
                        <span className="font-semibold text-amber-700">Sin señal ({t.posicion.ageSec}s)</span>
                      ) : (
                        <span className="font-semibold text-emerald-700">
                          {t.posicion.source === 'SIMULATED' ? 'SIM' : 'LIVE'} · {t.posicion.ageSec}s
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && traslados.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-stone-400">
                    No hay traslados programados para hoy.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: typeof Bus;
  tone: 'brand' | 'slate' | 'green' | 'amber';
}) {
  const styles = {
    brand: 'bg-brand-50 text-brand-900',
    slate: 'bg-stone-100 text-stone-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
  }[tone];
  return (
    <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-stone-900">{value}</p>
          <p className="mt-1 text-xs text-stone-400">{hint}</p>
        </div>
        <div className={`rounded-xl p-2.5 ${styles}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function StatusBadge({ estado }: { estado: TrasladoDto['estadoTraslado'] }) {
  const map: Record<TrasladoDto['estadoTraslado'], string> = {
    programado: 'bg-sky-50 text-sky-700 border-sky-200',
    en_curso: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cerrado: 'bg-stone-100 text-stone-600 border-stone-200',
    cancelado: 'bg-red-50 text-red-700 border-red-200',
    suspendido: 'bg-amber-50 text-amber-800 border-amber-200',
  };
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${map[estado]}`}>
      {estado.replace('_', ' ')}
    </span>
  );
}
