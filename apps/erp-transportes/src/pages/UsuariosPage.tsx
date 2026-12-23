import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Info, Plus, ShieldCheck, UserCheck, UserX, X } from 'lucide-react';
import { api } from '../lib/api';
import type { TransportesRoleCode, TransportesUsuarioDto } from '../types';

const ROLE_LABELS: Record<TransportesRoleCode, string> = {
  ADMIN_TRANSPORTES: 'Admin Transportes',
  OPERADOR_TRANSPORTES: 'Operador / Escáner',
  CONDUCTOR: 'Conductor',
};

export function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<TransportesUsuarioDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{ username: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [username, setUsername] = useState('');
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [roleCode, setRoleCode] = useState<TransportesRoleCode>('OPERADOR_TRANSPORTES');
  const [password, setPassword] = useState('');

  async function load() {
    setLoading(true);
    try {
      setUsuarios(await api.getUsuarios());
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error cargando usuarios.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setCreatedCreds(null);
    try {
      const created = await api.createUsuario({
        username: username.trim().toLowerCase(),
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        roleCode,
        password: password.trim() || undefined,
      });
      if (created.temporaryPassword) {
        setCreatedCreds({ username: created.username, password: created.temporaryPassword });
      } else {
        setMsg({ type: 'ok', text: `Usuario "${created.username}" creado con permiso ${ROLE_LABELS[roleCode]}.` });
      }
      setUsername('');
      setNombre('');
      setApellido('');
      setPassword('');
      setShowCreate(false);
      await load();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'No se pudo crear el usuario.' });
    }
  }

  async function handleRoleChange(user: TransportesUsuarioDto, nextRole: TransportesRoleCode) {
    setMsg(null);
    try {
      await api.updateUsuarioPermiso(user.username, { roleCode: nextRole, active: true });
      setMsg({ type: 'ok', text: `Permiso de "${user.username}" actualizado a ${ROLE_LABELS[nextRole]}.` });
      await load();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error actualizando permiso.' });
    }
  }

  async function handleToggleAccess(user: TransportesUsuarioDto, enable: boolean) {
    setMsg(null);
    try {
      await api.updateUsuarioPermiso(user.username, {
        roleCode: enable ? user.transportesRole ?? 'OPERADOR_TRANSPORTES' : null,
        active: enable,
      });
      setMsg({
        type: 'ok',
        text: enable
          ? `Acceso a Transportes habilitado para "${user.username}".`
          : `Acceso a Transportes revocado para "${user.username}".`,
      });
      await load();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error cambiando acceso.' });
    }
  }

  async function copyTempCreds() {
    if (!createdCreds) return;
    await navigator.clipboard.writeText(`Usuario: ${createdCreds.username}\nContraseña: ${createdCreds.password}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Usuarios y Permisos</h1>
          <p className="text-sm text-stone-500">
            Administra operadores, conductores y administradores exclusivos de Transportes (La Burra).
          </p>
        </div>
        <button
          onClick={() => {
            setShowCreate((v) => !v);
            setCreatedCreds(null);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" />
          Nuevo usuario
        </button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <div>
          <strong>Aislamiento por módulo:</strong> los usuarios creados aquí se registran con rol base{' '}
          <code>USUARIO</code> y permiso en <code>core.role_grant</code> (<code>scope_area = 'TRANSPORTES'</code>).
          Así pueden operar escáner y rutas sin recibir privilegios administrativos en ERP Comedor.
        </div>
      </div>

      {createdCreds && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 px-5 py-4">
          <div className="text-xs text-emerald-950">
            <div className="font-bold">Usuario creado — copia la contraseña temporal (se muestra una sola vez):</div>
            <div className="mt-1 font-mono text-sm">
              Usuario: <strong>{createdCreds.username}</strong> · Contraseña:{' '}
              <strong>{createdCreds.password}</strong>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void copyTempCreds()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
            <button onClick={() => setCreatedCreds(null)} className="rounded-lg p-1 text-emerald-800 hover:bg-emerald-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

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

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-stone-800">
              <ShieldCheck className="h-4 w-4 text-brand-800" />
              Registrar personal de Transportes
            </h2>
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg p-1 text-stone-400 hover:bg-surface-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-semibold text-stone-600">
              Usuario
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="operador_bus1"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Nombre
              <input
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Juan"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Apellido
              <input
                required
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                placeholder="Pérez"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Rol en Transportes
              <select
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value as TransportesRoleCode)}
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              >
                <option value="OPERADOR_TRANSPORTES">Operador / Escáner</option>
                <option value="CONDUCTOR">Conductor</option>
                <option value="ADMIN_TRANSPORTES">Admin Transportes</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-stone-600">
              Contraseña (opcional)
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Auto-generar"
                className="mt-1 w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-brand-900 px-5 py-2 text-xs font-semibold text-white hover:bg-brand-800"
            >
              Crear y habilitar
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-muted text-[11px] uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-3">Usuario</th>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Rol Global</th>
                <th className="px-4 py-3">Permiso Transportes</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {usuarios.map((u) => {
                const isGlobalAdmin = u.globalRol === 'ADMINISTRADOR';
                const grantActive = u.grantStatus === 'ACTIVE';
                return (
                  <tr key={u.id} className="hover:bg-surface-bg/70">
                    <td className="px-5 py-3 font-mono text-xs font-bold text-stone-900">{u.username}</td>
                    <td className="px-4 py-3 text-xs text-stone-700">
                      {u.nombre} {u.apellido}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isGlobalAdmin ? 'bg-brand-100 text-brand-900' : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {u.globalRol}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {isGlobalAdmin ? (
                        <span className="text-xs font-semibold text-brand-800">Admin global (acceso total)</span>
                      ) : (
                        <select
                          value={grantActive && u.transportesRole ? u.transportesRole : 'OPERADOR_TRANSPORTES'}
                          disabled={!grantActive}
                          onChange={(e) => void handleRoleChange(u, e.target.value as TransportesRoleCode)}
                          className="rounded-lg border border-surface-border px-2 py-1 text-xs disabled:bg-stone-100 disabled:text-stone-400"
                        >
                          <option value="OPERADOR_TRANSPORTES">Operador / Escáner</option>
                          <option value="CONDUCTOR">Conductor</option>
                          <option value="ADMIN_TRANSPORTES">Admin Transportes</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.hasAccess ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          <UserCheck className="h-3 w-3" />
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold text-stone-500">
                          <UserX className="h-3 w-3" />
                          Sin acceso
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isGlobalAdmin ? (
                        <span className="text-[11px] text-stone-400">Protegido</span>
                      ) : grantActive ? (
                        <button
                          onClick={() => void handleToggleAccess(u, false)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          Revocar
                        </button>
                      ) : (
                        <button
                          onClick={() => void handleToggleAccess(u, true)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                        >
                          Habilitar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && usuarios.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-stone-400">
                    No hay usuarios registrados.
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
