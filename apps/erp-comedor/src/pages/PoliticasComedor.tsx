import { useCallback, useEffect, useState } from "react";
import { Save, QrCode, CalendarDays, Settings2, CheckCircle2, XCircle, RefreshCw } from "lucide-react";
import axios from "@/api/axiosConfig";
import { AppButton } from "@/components/ui/AppButton";
import { Card, CardContent } from "@/components/ui/card";
import { FieldInput, FieldLabel, FieldSelect } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/AuthContext";

interface ServicePolicy {
  idTipoServicio: number;
  nombreServicio: string;
  requiereReserva: boolean;
  minutosAperturaSala: number;
  maxActivosSala: number;
  ttlSeleccionSeg: number;
  horaInicioReserva: string;
  horaFinReserva: string;
  horaInicioServicio: string;
  horaFinServicio: string;
  horaInicioCambio: string;
  horaFinCambio: string;
  horaInicioCancelacion: string;
  horaFinCancelacion: string;
  maxCambiosTurno: number;
  horaInicioTurnoLibre: string | null;
  habilitarSanciones: boolean;
}

interface AcademicPeriod {
  id: number;
  code: string;
  startsOn: string;
  endsOn: string;
  active: boolean;
}

interface AreaRow {
  id: number;
  area: string;
  activo?: boolean;
}

interface ProgItem {
  id: number;
  idTipoServicio: number;
  tipoServicio: string;
  fechaProgramacion: string;
  turnoLibreActivo?: boolean;
  racionesTurnoLibre?: number;
  turnos?: Array<{ id: number; numero: number; horaInicio: string; horaFin: string }>;
}

interface ScanResult {
  ok: boolean;
  code: string;
  mensaje: string;
  student?: { codAlumno: string; fullName: string; facultadAbreviatura: string };
}

export default function PoliticasComedor() {
  const { role } = useAuth();
  const isAdmin = role === "ADMINISTRADOR";
  const { toast } = useToast();
  const [tab, setTab] = useState<"politicas" | "escaner">("politicas");

  const [policies, setPolicies] = useState<ServicePolicy[]>([]);
  const [periodos, setPeriodos] = useState<AcademicPeriod[]>([]);
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [progsHoy, setProgsHoy] = useState<ProgItem[]>([]);
  const [savingId, setSavingId] = useState<number | null>(null);

  // Scanner state
  const [scanProgId, setScanProgId] = useState<string>("");
  const [scanAreaId, setScanAreaId] = useState<string>("");
  const [scanTurno, setScanTurno] = useState<string>("");
  const [scanInput, setScanInput] = useState<string>("");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanning, setScanning] = useState(false);

  const hoyLima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());

  const loadAll = useCallback(async () => {
    try {
      const [pRes, perRes, aRes, prRes] = await Promise.all([
        axios.get<ServicePolicy[]>("/comedor/politicas"),
        axios.get<AcademicPeriod[]>("/comedor/periodos"),
        axios.get<AreaRow[]>("/area/activos"),
        axios.get<ProgItem[]>("/programacion/listar"),
      ]);
      setPolicies(pRes.data);
      setPeriodos(perRes.data);
      setAreas(aRes.data);
      const todayProgs = prRes.data.filter((x) => x.fechaProgramacion === hoyLima);
      setProgsHoy(todayProgs);
      if (todayProgs.length > 0 && !scanProgId) {
        const alm = todayProgs.find((x) => x.tipoServicio.toLowerCase().includes("almuerzo")) ?? todayProgs[0];
        setScanProgId(String(alm.id));
      }
      if (aRes.data.length > 0 && !scanAreaId) {
        setScanAreaId(String(aRes.data[0].id));
      }
    } catch {
      toast({ title: "Error cargando políticas del comedor", variant: "destructive" });
    }
  }, [hoyLima, scanAreaId, scanProgId, toast]);

  useEffect(() => {
    loadAll();
  }, []);

  const updateField = <K extends keyof ServicePolicy>(id: number, key: K, value: ServicePolicy[K]) => {
    setPolicies((prev) => prev.map((p) => (p.idTipoServicio === id ? { ...p, [key]: value } : p)));
  };

  const savePolicy = async (p: ServicePolicy) => {
    setSavingId(p.idTipoServicio);
    try {
      await axios.put(`/comedor/politicas/${p.idTipoServicio}`, p);
      toast({ title: `Política de ${p.nombreServicio} guardada` });
      await loadAll();
    } catch (e: any) {
      toast({
        title: "No se pudo guardar la política",
        description: e.response?.data?.message ?? "Revisa que los horarios sean coherentes.",
        variant: "destructive",
      });
    } finally {
      setSavingId(null);
    }
  };

  const syncTurnosHoy = async (p: ServicePolicy) => {
    setSavingId(p.idTipoServicio);
    try {
      const res = await axios.post(`/comedor/politicas/${p.idTipoServicio}/sincronizar-turnos`);
      toast({
        title: `Turnos de ${p.nombreServicio} sincronizados`,
        description: `Rango ${res.data.rangoServicio} (${res.data.updatedProgramados} turnos de hoy actualizados)`,
      });
      await loadAll();
    } catch (e: any) {
      toast({
        title: "No se pudo sincronizar turnos",
        description: e.response?.data?.message ?? "Error inesperado.",
        variant: "destructive",
      });
    } finally {
      setSavingId(null);
    }
  };

  const activarPeriodo = async (code: string) => {
    try {
      await axios.post(`/comedor/periodos/${encodeURIComponent(code)}/activar`);
      toast({ title: `Periodo activo cambiado a ${code}` });
      await loadAll();
    } catch {
      toast({ title: "No se pudo activar el periodo", variant: "destructive" });
    }
  };

  const toggleTurnoLibre = async (progId: number, activo: boolean) => {
    try {
      const res = await axios.post(`/comedor/programacion/${progId}/turno-libre`, { activo });
      toast({
        title: activo ? "Turno Libre habilitado" : "Turno Libre desactivado",
        description: `Bolsa actual: ${res.data.racionesTurnoLibre} ración(es)`,
      });
      await loadAll();
    } catch {
      toast({ title: "Error actualizando Turno Libre", variant: "destructive" });
    }
  };

  const ejecutarEscaneo = async () => {
    if (!scanInput.trim() || !scanProgId || !scanAreaId) return;
    setScanning(true);
    try {
      const res = await axios.post<ScanResult>("/comedor/escaner/validar", {
        codigoEscaneado: scanInput.trim(),
        idProgramacion: Number(scanProgId),
        idArea: Number(scanAreaId),
        turnoActualNumero: scanTurno ? Number(scanTurno) : null,
      });
      setScanResult(res.data);
      setScanInput("");
    } catch (e: any) {
      setScanResult({
        ok: false,
        code: "ERROR",
        mensaje: e.response?.data?.message ?? "Error al validar escaneo",
      });
    } finally {
      setScanning(false);
    }
  };

  const selectedProg = progsHoy.find((p) => String(p.id) === scanProgId);

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-brand-700">Políticas Dinámicas y Escáner Comedor</h2>
          <p className="text-sm text-text-secondary">
            Configuración de ventanas horarias, sala de espera (50 activos), periodos y validación QR / barras ({hoyLima}).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: "politicas", label: "Políticas y Periodos", icon: <Settings2 className="w-4 h-4" /> },
              { value: "escaner", label: "Escáner QR / Barras", icon: <QrCode className="w-4 h-4" /> },
            ]}
          />
          <AppButton variant="refresh" onClick={loadAll}>
            <RefreshCw className="w-4 h-4" />
          </AppButton>
        </div>
      </div>

      {tab === "politicas" ? (
        <div className="space-y-5">
          {/* Periodos académicos */}
          <Card className="border border-surface-border bg-surface-card">
            <CardContent className="pt-5 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-text-primary">
                <CalendarDays className="w-4 h-4 text-brand-700" />
                Periodo académico activo
              </div>
              <div className="flex flex-wrap gap-2">
                {periodos.map((per) => (
                  <button
                    key={per.id}
                    type="button"
                    disabled={!isAdmin || per.active}
                    onClick={() => activarPeriodo(per.code)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold border transition ${
                      per.active
                        ? "bg-brand-700 text-white border-brand-700"
                        : "bg-surface-muted text-text-primary border-surface-border hover:bg-surface-hover"
                    }`}
                  >
                    {per.code} {per.active ? "· Activo" : `(${per.startsOn} – ${per.endsOn})`}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Políticas por servicio */}
          <div className="grid gap-4">
            {policies.map((p) => {
              const progHoy = progsHoy.find((x) => x.idTipoServicio === p.idTipoServicio);
              const tList = progHoy?.turnos ?? [];
              const tMin = tList.length > 0 ? tList[0].horaInicio.slice(0, 5) : null;
              const tMax = tList.length > 0 ? tList[tList.length - 1].horaFin.slice(0, 5) : null;
              const desfasado =
                p.requiereReserva &&
                tMin !== null &&
                tMax !== null &&
                (tMin !== p.horaInicioServicio.slice(0, 5) || tMax !== p.horaFinServicio.slice(0, 5));

              return (
              <Card key={p.idTipoServicio} className="border border-surface-border bg-surface-card">
                <CardContent className="pt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-text-primary">{p.nombreServicio}</h3>
                      {tMin && tMax && (
                        <p className={`text-xs mt-0.5 ${desfasado ? "text-amber-700 font-medium" : "text-text-secondary"}`}>
                          {desfasado
                            ? `⚠ Turnos de hoy desfasados: ${tMin} – ${tMax} (política: ${p.horaInicioServicio} – ${p.horaFinServicio})`
                            : `Turnos de hoy alineados: ${tMin} – ${tMax} (${tList.length} turnos)`}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs text-text-secondary">
                        <Switch
                          checked={p.requiereReserva}
                          disabled={!isAdmin}
                          onCheckedChange={(v) => updateField(p.idTipoServicio, "requiereReserva", v)}
                        />
                        Requiere reserva
                      </label>
                      <label className="flex items-center gap-2 text-xs text-text-secondary">
                        <Switch
                          checked={p.habilitarSanciones}
                          disabled={!isAdmin}
                          onCheckedChange={(v) => updateField(p.idTipoServicio, "habilitarSanciones", v)}
                        />
                        Bloquear por sanción
                      </label>
                      {isAdmin && p.requiereReserva && (
                        <AppButton
                          variant="refresh"
                          onClick={() => syncTurnosHoy(p)}
                          disabled={savingId === p.idTipoServicio}
                        >
                          <RefreshCw className="w-4 h-4" />
                          Sincronizar turnos
                        </AppButton>
                      )}
                      {isAdmin && (
                        <AppButton
                          variant="primary"
                          onClick={() => savePolicy(p)}
                          disabled={savingId === p.idTipoServicio}
                        >
                          <Save className="w-4 h-4" />
                          Guardar
                        </AppButton>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <FieldLabel>Sala activa (máx.)</FieldLabel>
                      <FieldInput
                        type="number"
                        disabled={!isAdmin}
                        value={String(p.maxActivosSala)}
                        onChange={(e) => updateField(p.idTipoServicio, "maxActivosSala", Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <FieldLabel>Apertura sala (min antes)</FieldLabel>
                      <FieldInput
                        type="number"
                        disabled={!isAdmin}
                        value={String(p.minutosAperturaSala)}
                        onChange={(e) => updateField(p.idTipoServicio, "minutosAperturaSala", Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <FieldLabel>TTL selección (seg)</FieldLabel>
                      <FieldInput
                        type="number"
                        disabled={!isAdmin}
                        value={String(p.ttlSeleccionSeg)}
                        onChange={(e) => updateField(p.idTipoServicio, "ttlSeleccionSeg", Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <FieldLabel>Máx. cambios turno</FieldLabel>
                      <FieldInput
                        type="number"
                        disabled={!isAdmin}
                        value={String(p.maxCambiosTurno)}
                        onChange={(e) => updateField(p.idTipoServicio, "maxCambiosTurno", Number(e.target.value))}
                      />
                    </div>

                    <div>
                      <FieldLabel>Reserva (inicio / fin)</FieldLabel>
                      <div className="flex gap-1">
                        <FieldInput type="time" disabled={!isAdmin} value={p.horaInicioReserva} onChange={(e) => updateField(p.idTipoServicio, "horaInicioReserva", e.target.value)} />
                        <FieldInput type="time" disabled={!isAdmin} value={p.horaFinReserva} onChange={(e) => updateField(p.idTipoServicio, "horaFinReserva", e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <FieldLabel>Cambio / Cancel. (inicio / fin)</FieldLabel>
                      <div className="flex gap-1">
                        <FieldInput
                          type="time"
                          disabled={!isAdmin}
                          value={p.horaInicioCambio}
                          onChange={(e) => {
                            updateField(p.idTipoServicio, "horaInicioCambio", e.target.value);
                            updateField(p.idTipoServicio, "horaInicioCancelacion", e.target.value);
                          }}
                        />
                        <FieldInput
                          type="time"
                          disabled={!isAdmin}
                          value={p.horaFinCambio}
                          onChange={(e) => {
                            updateField(p.idTipoServicio, "horaFinCambio", e.target.value);
                            updateField(p.idTipoServicio, "horaFinCancelacion", e.target.value);
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <FieldLabel>Servicio (inicio / fin)</FieldLabel>
                      <div className="flex gap-1">
                        <FieldInput type="time" disabled={!isAdmin} value={p.horaInicioServicio} onChange={(e) => updateField(p.idTipoServicio, "horaInicioServicio", e.target.value)} />
                        <FieldInput type="time" disabled={!isAdmin} value={p.horaFinServicio} onChange={(e) => updateField(p.idTipoServicio, "horaFinServicio", e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <FieldLabel>Inicio Turno Libre</FieldLabel>
                      <FieldInput
                        type="time"
                        disabled={!isAdmin}
                        value={p.horaInicioTurnoLibre ?? ""}
                        onChange={(e) => updateField(p.idTipoServicio, "horaInicioTurnoLibre", e.target.value || null)}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border border-surface-border bg-surface-card">
            <CardContent className="pt-5 space-y-4">
              <h3 className="text-base font-bold text-text-primary">Validar QR / Código de barras</h3>
              <div>
                <FieldLabel>Servicio de hoy</FieldLabel>
                <FieldSelect value={scanProgId} onChange={(e) => setScanProgId(e.target.value)}>
                  {progsHoy.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.tipoServicio} ({p.fechaProgramacion})
                    </option>
                  ))}
                </FieldSelect>
              </div>
              <div>
                <FieldLabel>Área / Punto de entrega</FieldLabel>
                <FieldSelect value={scanAreaId} onChange={(e) => setScanAreaId(e.target.value)}>
                  {areas.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.area}
                    </option>
                  ))}
                </FieldSelect>
              </div>
              <div>
                <FieldLabel>Turno activo exacto (opcional si es Residente/PL/Desayuno)</FieldLabel>
                <FieldSelect value={scanTurno} onChange={(e) => setScanTurno(e.target.value)}>
                  <option value="">Sin filtro de turno</option>
                  {(selectedProg?.turnos ?? []).map((t) => (
                    <option key={t.id} value={String(t.numero)}>
                      Turno {t.numero} ({t.horaInicio}–{t.horaFin})
                    </option>
                  ))}
                </FieldSelect>
              </div>
              <div>
                <FieldLabel>Código UNI (barras) o token QR (UNI-T1....)</FieldLabel>
                <FieldInput
                  autoFocus
                  placeholder="Ej. 20261280A o UNI-T1...."
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") ejecutarEscaneo();
                  }}
                />
              </div>
              <AppButton variant="primary" className="w-full justify-center" onClick={ejecutarEscaneo} disabled={scanning}>
                <QrCode className="w-4 h-4" />
                {scanning ? "Validando..." : "Validar ingreso"}
              </AppButton>

              {scanResult && (
                <div
                  className={`rounded-xl border p-4 text-sm ${
                    scanResult.ok
                      ? "bg-green-50 border-green-200 text-green-900"
                      : "bg-red-50 border-red-200 text-red-900"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {scanResult.ok ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                    {scanResult.code}
                  </div>
                  <p className="mt-1">{scanResult.mensaje}</p>
                  {scanResult.student && (
                    <p className="mt-1 text-xs opacity-80">
                      {scanResult.student.codAlumno} · {scanResult.student.fullName} ({scanResult.student.facultadAbreviatura})
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border border-surface-border bg-surface-card">
            <CardContent className="pt-5 space-y-3">
              <h3 className="text-base font-bold text-text-primary">Control Turno Libre (hoy)</h3>
              <p className="text-xs text-text-secondary">
                Las cancelaciones oportunas suman +1 a la bolsa de Turno Libre. Activa el interruptor para permitir el ingreso con esa bolsa.
              </p>
              {progsHoy.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-surface-border p-3">
                  <div>
                    <div className="font-semibold text-sm text-text-primary">{p.tipoServicio}</div>
                    <div className="text-xs text-text-secondary">
                      Bolsa Turno Libre: {p.racionesTurnoLibre ?? 0} ración(es)
                    </div>
                  </div>
                  <Switch
                    checked={Boolean(p.turnoLibreActivo)}
                    onCheckedChange={(v) => toggleTurnoLibre(p.id, v)}
                  />
                </div>
              ))}
              {progsHoy.length === 0 && (
                <p className="text-sm text-text-secondary">No hay servicios programados hoy.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
