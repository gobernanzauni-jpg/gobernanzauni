import { useEffect, useState } from 'react';
import { BarChart3, Save, SlidersHorizontal } from 'lucide-react';
import { api } from '../lib/api';
import type { ParametroDto, ReportesResumenDto } from '../types';

export function ReportesPage() {
  const [resumen, setResumen] = useState<ReportesResumenDto | null>(null);
  const [params, setParams] = useState<ParametroDto[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedKey, setSavedKey] = useState<string | null>(null);

  async function load() {
    const [r, p] = await Promise.all([api.getReportesResumen(), api.getParametros()]);
    setResumen(r);
    setParams(p);
    const map: Record<string, string> = {};
    for (const item of p) map[item.key] = item.value;
    setDrafts(map);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleSaveParam(key: string) {
    const val = (drafts[key] ?? '').trim();
    if (!val) return;
    await api.updateParametro(key, val);
    setSavedKey(key);
    window.setTimeout(() => setSavedKey(null), 2000);
    await load();
  }

  const maxSubidas = Math.max(1, ...(resumen?.porRuta.map((x) => Number(x.subidas)) ?? [1]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Reportes y Parámetros</h1>
        <p className="text-sm text-stone-500">
          Seguimiento de abordajes, aforo referencial y configuración dinámica del módulo.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-stone-800">
            <BarChart3 className="h-4 w-4 text-brand-800" />
            Subidas válidas por ruta y sentido (Total viajes: {resumen?.totalViajes ?? 0})
          </h2>
          <div className="space-y-3">
            {resumen?.porRuta.map((row) => (
              <div key={`${row.rutaNombre}-${row.direction}`}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-stone-700">
                    {row.rutaNombre} · <span className="text-stone-400">{row.direction}</span>
                  </span>
                  <span className="font-bold text-stone-900">{row.subidas}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(2, (Number(row.subidas) / maxSubidas) * 100)}%`,
                      backgroundColor: row.colorHex,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-surface-border bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-stone-800">
            <SlidersHorizontal className="h-4 w-4 text-brand-800" />
            Parámetros dinámicos (transportes.parametro)
          </h2>
          <div className="space-y-3">
            {params.map((p) => (
              <div key={p.key} className="rounded-xl border border-surface-border p-3">
                <div className="text-xs font-bold text-stone-800">
                  <code>{p.key}</code>
                </div>
                <p className="mt-0.5 text-[11px] text-stone-500">{p.description}</p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    value={drafts[p.key] ?? ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [p.key]: e.target.value }))}
                    className="flex-1 rounded-lg border border-surface-border px-2.5 py-1.5 text-xs"
                  />
                  <button
                    onClick={() => void handleSaveParam(p.key)}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savedKey === p.key ? 'Guardado' : 'Guardar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
