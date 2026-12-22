import { useEffect, useMemo, useRef, useState } from "react";
import { format, isToday, isFuture, isPast } from "date-fns";
import { es } from "date-fns/locale";
import {
  Trash,
  Pencil,
  Info,
  Search,
  Coffee,
  UtensilsCrossed,
  Moon,
  Star,
  CalendarDays,
} from "lucide-react";

import { AppButton } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FieldInput } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import ShowMessageModal from "@/components/ShowMessage";
import { Card, CardContent } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";

import ModalEditarTurnos from "@/components/ProgramarServicioComponents/ModalEditarTurnos";
import ModalEditarServicio from "@/components/ProgramarServicioComponents/ModalEditarServicio";
import ModalInfoServicio from "@/components/ProgramarServicioComponents/ModalInfoServicio";
import { useToast } from "@/hooks/use-toast";
import axios from "../api/axiosConfig";

import { useAuth } from "@/context/AuthContext";
// ====== Tipos ======
interface Turno {
  id: number;
  numero: number;
  horaInicio: string;
  horaFin: string;
}

interface Programacion {
  id: number;
  idTipoServicio: number;
  tipoServicio: string;
  nombrePlato: string;
  racionesProgLibre: number;
  racionesDisponLibre: number;
  racionesPresencial: number;
  racionesVirtual: number;
  energia: number;
  proteinas: number;
  lipidos: number;
  carbohidratos: number;
  fechaProgramacion: string; // yyyy-MM-dd
  fechaCreacion: string; // ISO
  turnos: Turno[];
}

// ====== Utilidades ======
const parseFechaLocal = (fecha?: string | null): Date | null => {
  if (!fecha) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? `${fecha}T00:00:00` : fecha;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

const formatFechaSegura = (fecha: string | null | undefined, pattern: string): string => {
  const d = parseFechaLocal(fecha);
  return d ? format(d, pattern) : "—";
};

const normalizarProgramizaciones = (data: unknown): Programacion[] => {
  if (!Array.isArray(data)) return [];
  return data.map((item: any) => ({
    id: item.id,
    idTipoServicio: item.idTipoServicio ?? item.id_tipo_servicio ?? 0,
    racionesPresencial: item.racionesPresencial ?? item.raciones_presencial ?? 0,
    racionesVirtual: item.racionesVirtual ?? item.raciones_virtual ?? 0,
    racionesProgLibre: item.racionesProgLibre ?? item.raciones_prog_libre ?? 0,
    racionesDisponLibre: item.racionesDisponLibre ?? item.raciones_dispon_libre ?? 0,
    fechaProgramacion: item.fechaProgramacion ?? item.fecha_programacion ?? "",
    fechaCreacion: item.fechaCreacion ?? item.fecha_creacion ?? "",
    tipoServicio: item.tipoServicio?.nombre ?? item.tipoServicio ?? "Desconocido",
    nombrePlato: item.menu?.nombrePlato ?? item.nombrePlato ?? "",
    energia: item.menu?.energia ?? item.energia ?? 0,
    proteinas: item.menu?.proteinas ?? item.proteinas ?? 0,
    lipidos: item.menu?.lipidos ?? item.lipidos ?? 0,
    carbohidratos: item.menu?.carbohidratos ?? item.carbohidratos ?? 0,
    turnos: item.turnos ?? [],
  }));
};

const buildDiff = (base: Programacion, cambios: Partial<Programacion>) =>
  Object.fromEntries(
    Object.entries(cambios).filter(
      ([k, v]) => v !== undefined && v !== (base as any)[k]
    )
  );

// ====== UI auxiliares ======
// Mismo esquema de color por tipo de servicio que los chips de Gestión de Pase Libre
// (GestionPaseLibre.tsx) — no se inventa una paleta nueva para esta pantalla.
function TipoServicioIcon({ tipo }: { tipo: string }) {
  const t = tipo.toLowerCase();
  const esEspecial = /especial/.test(t);
  const Icon = esEspecial
    ? Star
    : /desayuno/.test(t)
      ? Coffee
      : /almuerzo/.test(t)
        ? UtensilsCrossed
        : /cena|noche/.test(t)
          ? Moon
          : UtensilsCrossed;
  const colorClasses = esEspecial
    ? "bg-amber-50 text-amber-700"
    : /desayuno/.test(t)
      ? "bg-emerald-50 text-emerald-700"
      : /almuerzo/.test(t)
        ? "bg-blue-50 text-blue-700"
        : /cena|noche/.test(t)
          ? "bg-indigo-50 text-indigo-700"
          : "bg-amber-50 text-amber-700";
  return (
    <span className={cn("inline-flex h-7 w-7 items-center justify-center rounded-md", colorClasses)}>
      <Icon className="w-4 h-4" />
    </span>
  );
}

// Badges de Estado con relleno tonal (StatusBadge §1.6) — mismos pares -100/-800 ya
// usados en Historial de Tickets, sin tokens nuevos.
function EstadoPill({ fecha }: { fecha: string }) {
  const d = parseFechaLocal(fecha);
  const base = "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold";
  if (!d)
    return <span className={cn(base, "bg-surface-muted text-text-secondary")}>—</span>;
  if (isToday(d))
    return <span className={cn(base, "bg-green-100 text-green-800")}>Hoy</span>;
  if (isFuture(d))
    return <span className={cn(base, "bg-blue-100 text-blue-800")}>Próximo</span>;
  return <span className={cn(base, "bg-surface-muted text-text-secondary")}>Pasado</span>;
}

// ====== Página ======
export default function Servicios() {
  const { role } = useAuth();
  const { toast } = useToast();

  const [servicios, setServicios] = useState<Programacion[]>([]);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"todos" | "hoy" | "proximos" | "pasados">(
    "hoy"
  );
  const isAdmin = role === "ADMINISTRADOR";
  // Calendario como popover ligero
  const [mostrarCalendario, setMostrarCalendario] = useState(false);
  const [fechaFiltro, setFechaFiltro] = useState<Date | null>(null);
  const calBtnRef = useRef<HTMLButtonElement | null>(null);
  const calPopRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        mostrarCalendario &&
        !calPopRef.current?.contains(t) &&
        !calBtnRef.current?.contains(t)
      ) {
        setMostrarCalendario(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [mostrarCalendario]);

  // Paginación (10 por página)
  const pageSize = 10;
  const [page, setPage] = useState(1);

  // Editar servicio
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [editados, setEditados] = useState<
    Record<number, Partial<Programacion>>
  >({});
  const [modalEditarServicio, setModalEditarServicio] = useState(false);
  const [editErrorMsg, setEditErrorMsg] = useState<string | undefined>(undefined);
  const [editMinimoPresencial, setEditMinimoPresencial] = useState<number | undefined>(undefined);
  const [editMinimoVirtual, setEditMinimoVirtual] = useState<number | undefined>(undefined);

  // Turnos
  const [modalTurnosAbierto, setModalTurnosAbierto] = useState(false);
  const [programacionSeleccionada, setProgramacionSeleccionada] = useState<
    number | null
  >(null);

  // Eliminar
  const [programacionAEliminar, setProgramacionAEliminar] = useState<
    number | null
  >(null);
  const [loadingDelete, setLoadingDelete] = useState(false);

  // Info
  const [modalInfoAbierto, setModalInfoAbierto] = useState(false);
  const [servicioInfo, setServicioInfo] = useState<Programacion | null>(null);

  const cargarServicios = async () => {
    try {
      const res = await axios.get("/programacion/listar");
      const data = normalizarProgramizaciones(res.data);
      setServicios(
        data.sort(
          (a, b) =>
            (parseFechaLocal(b.fechaCreacion)?.getTime() ?? 0) -
            (parseFechaLocal(a.fechaCreacion)?.getTime() ?? 0)
        )
      );
    } catch {
      toast({ title: "Error al cargar servicios", variant: "destructive" });
    }
  };

  useEffect(() => {
    cargarServicios();
  }, []);

  // ====== Filtros ======
  const serviciosFiltrados = useMemo(() => {
    let base = [...servicios];

    if (q.trim()) {
      const qq = q.toLowerCase();
      base = base.filter(
        (s) =>
          s.nombrePlato.toLowerCase().includes(qq) ||
          s.tipoServicio.toLowerCase().includes(qq)
      );
    }

    base = base.filter((s) => {
      const d = parseFechaLocal(s.fechaProgramacion);
      if (tab === "todos") return true;
      if (!d) return false;
      if (tab === "hoy") return isToday(d);
      if (tab === "proximos") return isFuture(d) && !isToday(d);
      if (tab === "pasados") return isPast(d) && !isToday(d);
      return true;
    });

    if (fechaFiltro) {
      const key = format(fechaFiltro, "yyyy-MM-dd");
      base = base.filter((s) => s.fechaProgramacion === key);
    }
    return base;
  }, [servicios, q, tab, fechaFiltro]);

  useEffect(() => {
    setPage(1);
  }, [serviciosFiltrados.length, q, tab, fechaFiltro]);

  const serviciosPaginados = useMemo(
    () => serviciosFiltrados.slice((page - 1) * pageSize, page * pageSize),
    [serviciosFiltrados, page]
  );

  // ====== Edición ======
  const obtenerValor = <K extends keyof Programacion>(id: number, campo: K) =>
    editados[id]?.[campo] ?? servicios.find((s) => s.id === id)?.[campo] ?? "";

  const actualizarCampo = (
    id: number,
    campo: keyof Programacion,
    valor: any
  ) => {
    setEditados((prev) => ({
      ...prev,
      [id]: { ...prev[id], [campo]: valor },
    }));
  };

  const guardarCambios = async (
    id: number,
    overrides: Partial<Programacion> & { usarPaseLibre?: boolean; nombrePlato?: string } = {}
  ) => {
    const servicio = servicios.find((s) => s.id === id);
    if (!servicio) return;

    const cambios = { ...(editados[id] ?? {}), ...overrides };

    if (cambios.fechaProgramacion) {
      const hoyStr = new Date().toISOString().split("T")[0];
      const seleccionadaStr = new Date(cambios.fechaProgramacion as string)
        .toISOString()
        .split("T")[0];
      if (seleccionadaStr < hoyStr) {
        toast({
          title: "La fecha no puede ser anterior a hoy.",
          variant: "destructive",
        });
        return;
      }
    }

    const diff: Record<string, any> = buildDiff(servicio, {
      racionesPresencial: cambios.racionesPresencial,
      racionesVirtual: cambios.racionesVirtual,
      energia: cambios.energia,
      proteinas: cambios.proteinas,
      lipidos: cambios.lipidos,
      carbohidratos: cambios.carbohidratos,
      fechaProgramacion: cambios.fechaProgramacion as any,
      nombrePlato: cambios.nombrePlato ? cambios.nombrePlato : undefined,
    });

    // Dirty-check para Pase Libre (boolean)
    if (overrides.usarPaseLibre !== undefined) {
      const plOriginal = servicio.racionesProgLibre > 0;
      if (overrides.usarPaseLibre !== plOriginal) {
        diff["usarPaseLibre"] = overrides.usarPaseLibre;
      }
    }

    if (Object.keys(diff).length === 0) {
      toast({ title: "No hay cambios que guardar." });
      return;
    }

    try {
      await axios.put(`/programacion/${id}`, diff);
      toast({ title: "Servicio actualizado correctamente." });
      setEditErrorMsg(undefined);
      setEditMinimoPresencial(undefined);
      setEditMinimoVirtual(undefined);
      setEditados((prev) => {
        const clone = { ...prev };
        delete clone[id];
        return clone;
      });
      setEditandoId(null);
      setModalEditarServicio(false);
      await cargarServicios();
    } catch (e: any) {
      const msg: string =
        e.response?.data?.error ?? e.response?.data?.message ?? "Error al actualizar servicio";
      if (e.response?.status === 409) {
        setEditErrorMsg(msg);
        setEditMinimoPresencial(e.response?.data?.minimo_presencial);
        setEditMinimoVirtual(e.response?.data?.minimo_virtual);
      } else {
        setEditErrorMsg(undefined);
        setEditMinimoPresencial(undefined);
        setEditMinimoVirtual(undefined);
        toast({ title: msg, variant: "destructive" });
      }
    }
  };

  // ====== UI ======
  const fechasConProgramacion = new Set(
    servicios
      .map((s) => parseFechaLocal(s.fechaProgramacion))
      .filter((d): d is Date => d !== null)
      .map((d) => format(d, "yyyy-MM-dd"))
  );

  const changeTab = (t: "todos" | "hoy" | "proximos" | "pasados") => {
    setTab(t);
    if (t === "todos") setFechaFiltro(null);
  };

  const columnasServicios: Column<Programacion>[] = [
    {
      key: "fechaCreacion",
      header: "Creación",
      className: "whitespace-nowrap text-text-primary font-medium",
      accessor: (s) => formatFechaSegura(s.fechaCreacion, "yyyy-MM-dd, hh:mm a"),
    },
    {
      key: "tipoServicio",
      header: "Servicio",
      className: "whitespace-nowrap",
      accessor: (s) => (
        <span className="inline-flex items-center gap-2">
          <TipoServicioIcon tipo={s.tipoServicio} />
          <span className="font-medium text-text-primary">{s.tipoServicio}</span>
        </span>
      ),
    },
    {
      key: "nombrePlato",
      header: "Plato",
      className: "max-w-[320px]",
      accessor: (s) => (
        <span className="line-clamp-1 text-text-primary" title={s.nombrePlato}>
          {s.nombrePlato || "—"}
        </span>
      ),
    },
    {
      key: "raciones",
      header: "Raciones",
      className: "whitespace-nowrap",
      accessor: (s) => (
        <div className="inline-flex items-center gap-2">
          <Badge variant="secondary" title="R. Total">
            {s.racionesPresencial + s.racionesVirtual}
          </Badge>
          <span className="text-xs text-text-secondary">
            P:{s.racionesPresencial} · V:{s.racionesVirtual}
          </span>
        </div>
      ),
    },
    {
      key: "estado",
      header: "Estado",
      accessor: (s) => <EstadoPill fecha={s.fechaProgramacion} />,
    },
    {
      key: "fechaProgramacion",
      header: "Fecha",
      className: "whitespace-nowrap font-medium text-text-primary",
    },
    {
      key: "acciones",
      header: "Acciones",
      align: "center",
      accessor: (s) => (
        <div className="flex justify-center gap-2">
          <RowIconButton
            variant="info"
            icon={<Info className="w-4 h-4" />}
            label="Info"
            onClick={() => {
              setServicioInfo(s);
              setModalInfoAbierto(true);
            }}
          />
          {isAdmin && (
            <RowIconButton
              variant="edit"
              icon={<Pencil className="w-4 h-4" />}
              label="Editar servicio"
              onClick={() => {
                setEditandoId(s.id);
                setModalEditarServicio(true);
              }}
            />
          )}
          {isAdmin && (
            <AppButton
              variant="openModal"
              className="h-8 px-2 text-xs"
              onClick={() => {
                setProgramacionSeleccionada(s.id);
                setModalTurnosAbierto(true);
              }}
              title="Ver turnos"
            >
              Turnos
            </AppButton>
          )}
          {isAdmin && (
            <RowIconButton
              variant="delete"
              icon={<Trash className="w-4 h-4" />}
              label="Eliminar"
              onClick={() => setProgramacionAEliminar(s.id)}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    // ⬇️ Full-bleed wrapper: SOLO esta página pinta blanco toda la columna
    <div className="-m-6 min-h-full bg-surface-bg p-4 md:p-6">
      <div className="mx-auto max-w-[1200px]">
        <Card className="border border-surface-border bg-surface-card">
          <CardContent className="space-y-4 pt-6">
            <h2 className="text-lg font-semibold text-brand-700 text-center">Servicios Programados</h2>
            {/* Header: Tabs + Search + Calendario */}
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <SegmentedControl
                value={tab}
                onChange={changeTab}
                options={[
                  { value: "todos", label: "Todos" },
                  { value: "hoy", label: "Hoy" },
                  { value: "proximos", label: "Próximos" },
                  { value: "pasados", label: "Pasados" },
                ]}
              />

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                  <FieldInput
                    className="pl-8 w-[220px] md:w-[300px]"
                    placeholder="Buscar por plato o servicio..."
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>

                {/* Calendario como popover */}
                <div className="relative">
                  <AppButton
                    ref={calBtnRef}
                    variant="openModal"
                    onClick={() => setMostrarCalendario((p) => !p)}
                    title="Filtrar por calendario"
                  >
                    <CalendarDays className="w-4 h-4" />
                    Calendario
                  </AppButton>

                  {mostrarCalendario && (
                    <div
                      ref={calPopRef}
                      className="absolute right-0 z-50 mt-2 rounded-xl border border-surface-border bg-surface-card p-3 shadow-xl"
                    >
                      <Calendar
                        mode="single"
                        selected={fechaFiltro ?? undefined}
                        onSelect={(date) => setFechaFiltro(date ?? null)}
                        locale={es}
                        classNames={{
                          months: "space-y-4 text-text-primary",
                          month: "space-y-4",
                          caption:
                            "flex justify-center pt-1 relative items-center text-text-primary",
                          caption_label: "text-sm font-medium",
                          nav: "space-x-1 flex items-center",
                          nav_button:
                            "h-7 w-7 bg-surface-card text-text-primary border border-surface-border rounded-md hover:bg-surface-hover",
                          nav_button_previous: "absolute left-1",
                          nav_button_next: "absolute right-1",
                          table: "w-full border-collapse",
                          head_row: "flex",
                          head_cell:
                            "text-text-secondary rounded-md w-9 font-normal text-[12px]",
                          row: "flex w-full mt-2",
                          cell: "text-center text-sm p-0 relative",
                          day: "h-9 w-9 p-0 font-normal rounded-md hover:bg-surface-hover hover:text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-700/30",
                          day_selected:
                            "bg-brand-700 text-white hover:bg-brand-700 hover:text-white focus:bg-brand-700 focus:text-white",
                          day_today: "ring-1 ring-brand-700",
                          day_outside: "text-text-muted opacity-70",
                          day_disabled: "text-text-muted opacity-50",
                        }}
                        modifiers={{
                          programado: (date) =>
                            fechasConProgramacion.has(format(date, "yyyy-MM-dd")),
                        }}
                        modifiersClassNames={{
                          programado:
                            "relative before:content-[''] before:absolute before:-bottom-0.5 before:left-1/2 before:-translate-x-1/2 before:h-1 before:w-1.5 before:rounded-full before:bg-brand-700",
                        }}
                      />
                      <div className="mt-3 flex gap-2">
                        <AppButton variant="refresh" onClick={() => setFechaFiltro(null)}>
                          Limpiar
                        </AppButton>
                        <AppButton variant="cancel" onClick={() => setMostrarCalendario(false)}>
                          Cerrar
                        </AppButton>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <Separator />

            {/* Tabla */}
            <DataTable<Programacion>
              columns={columnasServicios}
              data={serviciosPaginados}
              keyField="id"
              emptyMessage="No se encontraron servicios con los filtros actuales."
              pagination={{
                page: page - 1,
                pageSize,
                total: serviciosFiltrados.length,
                onPageChange: (p) => setPage(p + 1),
              }}
            />

            {/* Modales */}
            <ModalInfoServicio
              open={modalInfoAbierto}
              onClose={() => {
                setModalInfoAbierto(false);
                setServicioInfo(null);
              }}
              data={servicioInfo ? { ...servicioInfo } : null}
            />

            {programacionSeleccionada !== null && (
              <ModalEditarTurnos
                idProgramacion={programacionSeleccionada}
                open={modalTurnosAbierto}
                onClose={() => {
                  setModalTurnosAbierto(false);
                  setProgramacionSeleccionada(null);
                  cargarServicios();
                }}
              />
            )}

            <ShowMessageModal
              open={programacionAEliminar !== null}
              title="Confirmar acción"
              message="¿Deseas eliminar esta programación?"
              confirmText="Aceptar"
              cancelText="Cancelar"
              loading={loadingDelete}
              onCancel={() => {
                if (loadingDelete) return;
                setProgramacionAEliminar(null);
              }}
              onConfirm={async () => {
                if (!programacionAEliminar) return;
                setLoadingDelete(true);
                try {
                  await axios.delete(
                    `/programacion/eliminar/${programacionAEliminar}`
                  );
                  toast({ title: "Programación eliminada correctamente." });
                  await cargarServicios();
                } catch {
                  toast({
                    title: "Error de red",
                    description: "No se pudo eliminar la programación.",
                    variant: "destructive",
                  });
                } finally {
                  setLoadingDelete(false);
                  setProgramacionAEliminar(null);
                }
              }}
            />

            {editandoId !== null && (() => {
              const svc = servicios.find((s) => s.id === editandoId);
              const yaUsadosPL = svc
                ? svc.racionesProgLibre - svc.racionesDisponLibre
                : 0;
              return (
                <ModalEditarServicio
                  open={modalEditarServicio}
                  onClose={() => {
                    setModalEditarServicio(false);
                    setEditErrorMsg(undefined);
                    setEditMinimoPresencial(undefined);
                    setEditMinimoVirtual(undefined);
                  }}
                  values={{
                    nombrePlato: String(obtenerValor(editandoId, "nombrePlato") ?? ""),
                    racionesPresencial: String(obtenerValor(editandoId, "racionesPresencial") ?? ""),
                    racionesVirtual: String(obtenerValor(editandoId, "racionesVirtual") ?? ""),
                    racionesPaseLibre: String(obtenerValor(editandoId, "racionesProgLibre") ?? ""),
                    energia: String(obtenerValor(editandoId, "energia") ?? ""),
                    proteinas: String(obtenerValor(editandoId, "proteinas") ?? ""),
                    lipidos: String(obtenerValor(editandoId, "lipidos") ?? ""),
                    carbohidratos: String(obtenerValor(editandoId, "carbohidratos") ?? ""),
                    fechaProgramacion: String(obtenerValor(editandoId, "fechaProgramacion") ?? ""),
                  }}
                  yaUsadosPL={yaUsadosPL}
                  idTipoServicio={svc?.idTipoServicio ?? 0}
                  paseLibreActivo={(svc?.racionesProgLibre ?? 0) > 0}
                  errorMsg={editErrorMsg}
                  minimoPresencial={editMinimoPresencial}
                  minimoVirtual={editMinimoVirtual}
                  onFieldChange={(campo, valor) => {
                    const campoReal = campo === "racionesPaseLibre" ? "racionesProgLibre" : campo;
                    actualizarCampo(editandoId, campoReal as keyof Programacion, valor);
                  }}
                  onConfirm={async (overrideNombrePlato, usarPaseLibre) => {
                    await guardarCambios(editandoId, {
                      nombrePlato: overrideNombrePlato,
                      usarPaseLibre,
                    });
                  }}
                />
              );
            })()}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
