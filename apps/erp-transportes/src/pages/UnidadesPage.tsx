import { useEffect, useState, type FormEvent } from 'react';
import { Bus, Info, Pencil, Plus, Save, X } from 'lucide-react';
import { api } from '../lib/api';
import type { UnidadDto } from '../types';

export function UnidadesPage() {
  const [unidades, setUnidades] = useState<UnidadDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editing, setEditing] = useState<UnidadDto | null>(null);
  const [creating, setCreating] = useState(false);

  const [codigo, setCodigo] = useState('');
  const [placa, setPlaca] = useState('');
  const [aforo, setAforo] = useState('80');
  const [gpsDeviceId, setGpsDeviceId] = useState('');
  const [status, setStatus] = useState<UnidadDto['status']>('ACTIVO');

  async function load() {
    setLoading(true);
    try {
      setUnidades(await api.getUnidades());
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error cargando unidades.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openEdit(u: UnidadDto) {
    setCreating(false);
    setEditing(u);
    setCodigo(u.codigo);
    setPlaca(u.placa);
    setAforo(String(u.aforoReferencial));
    setGpsDeviceId(u.gpsDeviceId ?? '');
    setStatus(u.status);
  }

  function openCreate() {
    setEditing(null);
    setCreating(true);
    setCodigo('');
    setPlaca('');
    setAforo('80');
    setGpsDeviceId('');
    setStatus('ACTIVO');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const aforoNum = Math.max(1, Number(aforo) || 80);
      if (editing) {
        await api.updateUnidad(editing.id, {
          placa: placa.trim().toUpperCase(),
          aforoReferencial: aforoNum,
          gpsDeviceId: gpsDeviceId.trim() || null,
          status,
        });
        setMsg({ type: 'ok', text: `Unidad ${editing.codigo} actualizada.` });
      } else {
        await api.createUnidad({
          codigo: codigo.trim().toUpperCase(),
          placa: placa.trim().toUpperCase(),
          aforoReferencial: aforoNum,
          gpsDeviceId: gpsDeviceId.trim() || null,
          status,
        });
        setMsg({ type: 'ok', text: `Unidad ${codigo.toUpperCase()} creada.` });
      }
      setEditing(null);
      setCreating(false);
      await load();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error guardando unidad.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Flota y Aforo Referencial</h1>
          <p className="text-sm text-stone-500">Gestiona placas, dispositivos GPS y aforo por unidad.</p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" />
          Nueva unidad
        </button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <div>
          <strong>Aforo solo para seguimiento:</strong> el valor <code>aforo_referencial</code> permite monitorear la
          ocupación y detectar sobrecarga en los reportes, pero <strong>nunca bloquea el abordaje</strong> de
          estudiantes.
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {(creating || editing) && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-surface-border bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-800">
              {editing ? `Editar unidad ${editing.codigo}` : 'Registrar nueva unidad'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setCreating(false);
              }}
              className="rounded-lg p-1 text-stone-400 hover:bg-surface-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-semibold text-stone-600">
              Código
              <input
                required
                disabled={Boolean(editing)}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="U06"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm disabled:bg-stone-100"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Placa
              <input
                required
                value={placa}
                onChange={(e) => setPlaca(e.target.value)}
                placeholder="EGD-123"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Aforo referencial
              <input
                type="number"
                min={1}
                max={300}
                required
                value={aforo}
                onChange={(e) => setAforo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              ID Dispositivo GPS
              <input
                value={gpsDeviceId}
                onChange={(e) => setGpsDeviceId(e.target.value)}
                placeholder="Opcional"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Estado
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as UnidadDto['status'])}
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              >
                <option value="ACTIVO">ACTIVO</option>
                <option value="MANTENIMIENTO">MANTENIMIENTO</option>
                <option value="FUERA_SERVICIO">FUERA_SERVICIO</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
            >
              <Save className="h-3.5 w-3.5" />
              Guardar unidad
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {unidades.map((u) => (
          <div
            key={u.id}
            className="flex flex-col justify-between rounded-2xl border border-surface-border bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-900">
                  <Bus className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-base font-bold text-stone-900">{u.codigo}</div>
                  <div className="font-mono text-xs text-stone-500">{u.placa}</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  u.status === 'ACTIVO'
                    ? 'bg-emerald-50 text-emerald-700'
                    : u.status === 'MANTENIMIENTO'
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-red-50 text-red-700'
                }`}
              >
                {u.status}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-surface-border pt-3 text-xs text-stone-600">
              <div>
                Aforo ref.: <strong className="text-stone-900">{u.aforoReferencial}</strong>
                {u.gpsDeviceId && (
                  <span className="ml-2 text-stone-400">GPS: {u.gpsDeviceId}</span>
                )}
              </div>
              <button
                onClick={() => openEdit(u)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </button>
            </div>
          </div>
        ))}
        {!loading && unidades.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-surface-border p-10 text-center text-sm text-stone-400">
            No hay unidades registradas.
          </div>
        )}
      </div>
    </div>
  );
}
