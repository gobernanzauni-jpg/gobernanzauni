import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { AppButton } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { FieldLabel, FieldInput, FieldSelect } from "@/components/ui/Field";
import {
  Upload,
  Download,
  Trash,
  RotateCcw,
  Search,
  Plus,
  Pencil,
  Info,
  ArrowUpDown,
  Coffee,
  UtensilsCrossed,
  Moon,
  Star,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { DataTable, type Column } from "@/components/ui/DataTable";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ShowMessageModal from "@/components/ShowMessage";
import axios from "../api/axiosConfig";

const DIAS_SEMANA = ["LUN", "MAR", "MIE", "JUE", "VIE", "SAB", "DOM"] as const;
type DiaSemana = typeof DIAS_SEMANA[number];

const DIAS_SEMANA_LABEL: Record<DiaSemana, string> = {
  LUN: "Lun", MAR: "Mar", MIE: "Mié", JUE: "Jue", VIE: "Vie", SAB: "Sáb", DOM: "Dom",
};

/** Resumen compacto de días (ej. "Todos los días", "Lun-Vie", "Lun, Mié"). */
function diasResumen(diasSemana?: string | null): string {
  const dias = (diasSemana ?? "").split(",").map(d => d.trim()).filter(Boolean) as DiaSemana[];
  if (dias.length === 0) return "Sin días";
  if (dias.length === 7) return "Todos los días";
  const set = new Set(dias);
  const esLunVie = dias.length === 5 && DIAS_SEMANA.slice(0, 5).every(d => set.has(d));
  if (esLunVie) return "Lun-Vie";
  return dias.map(d => DIAS_SEMANA_LABEL[d] ?? d).join(", ");
}

/** Serializa un array de días respetando el orden canónico LUN..DOM (para comparar contra el original). */
function diasArrayAString(dias: DiaSemana[]): string {
  return DIAS_SEMANA.filter(d => dias.includes(d)).join(",");
}

interface ServicioItem {
  plId: number;
  id: number;
  nombre: string;
  idArea?: number;
  nombreArea?: string;
  diasSemana?: string | null;
  motivo?: string;
}

interface AlumnoPL {
  codigoAlumno: string;
  nombreAlumno: string;
  apellidoAlumno: string;
  facultad: string;
  especialidad: string;
  fechaRegistro: string;
  area: number;
  motivo?: string;
  servicios: ServicioItem[];
}

/**
 * Ícono "info" de la fila + popover corto de solo lectura con el resumen del/los PL del
 * alumno (días, tipo de servicio y área — especificacion_comedor_uni.md §2.1). Portal a
 * `document.body` con posición `fixed` calculada desde el botón: el `DataTable` envuelve
 * sus filas en `overflow-x-auto`/`overflow-hidden` (design.md §3.4), así que un popover
 * `absolute` normal quedaría recortado. Mismo patrón de "cerrar al hacer clic afuera" que
 * ya usa `DateField.tsx`/el calendario de `Servicios.tsx` — sin dependencias nuevas
 * (no hay `@radix-ui/react-popover` instalado).
 */
function PLInfoPopover({ alumno }: { alumno: AlumnoPL }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      setCoords({
        top: rect.bottom + 6,
        left: Math.min(rect.left, window.innerWidth - 296),
      });
    }
    setOpen((v) => !v);
  };

  return (
    <>
      <RowIconButton
        ref={btnRef}
        variant="info"
        icon={<Info className="h-4 w-4" />}
        label={`Ver resumen de pase libre de ${alumno.nombreAlumno} ${alumno.apellidoAlumno}`}
        onClick={toggle}
      />
      {open && coords && createPortal(
        <div
          ref={popRef}
          style={{ position: "fixed", top: coords.top, left: coords.left }}
          className="z-50 w-72 rounded-xl border border-surface-border bg-surface-card p-3 shadow-xl"
        >
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Pase Libre — {alumno.nombreAlumno} {alumno.apellidoAlumno}
          </p>
          <div className="space-y-2">
            {alumno.servicios.map((svc) => (
              <div key={svc.plId} className="border-b border-surface-border pb-2 text-sm last:border-0 last:pb-0">
                <p className="font-semibold text-text-primary">{svc.nombre}</p>
                <p className="text-text-secondary">Área: {svc.nombreArea ?? "—"}</p>
                <p className="text-text-secondary">Días: {diasResumen(svc.diasSemana)}</p>
              </div>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

interface AreaOption {
  id: number;
  nombre: string;
}

interface TipoServicioItem {
  id: number;
  nombre: string;
}

// ================= Modal de creación (Asignar PL) =================
interface ModalData {
  codigoAlumno: string;
  motivo: string;
  idTipoServicio: number | "";
  idArea: number | "";
  diasSemana: DiaSemana[];
}

const MODAL_VACIO: ModalData = {
  codigoAlumno: "",
  motivo: "",
  idTipoServicio: "",
  idArea: "",
  diasSemana: [],
};

// ================= Panel de edición inline (pestañas por servicio) =================
/**
 * Un tab = un Pase Libre del alumno (existente) o una alta pendiente (esNuevo=true).
 * Todo cambio (edición de campos, alta, baja) vive solo en este estado local hasta
 * pulsar Guardar — ver handleGuardarEdicion, que aplica todo en una sola tanda.
 */
interface TabServicio {
  key: string; // `pl-{plId}` para existentes, `new-{id}` para altas pendientes
  plId: number | null;
  idTipoServicio: number | "";
  nombreServicio: string;
  idArea: number | "";
  motivo: string;
  diasSemana: DiaSemana[];
  eliminar: boolean; // marcado para borrado (solo aplica a tabs existentes)
  esNuevo: boolean;
  original: { idArea: number | ""; motivo: string; diasSemana: DiaSemana[] } | null;
}

interface PanelEdicion {
  codigoAlumno: string;
  nombreCompleto: string;
  tabs: TabServicio[];
  tabActivaKey: string;
}

function construirPanelEdicion(alumno: AlumnoPL): PanelEdicion {
  const tabs: TabServicio[] = alumno.servicios.map((svc) => {
    const dias = svc.diasSemana
      ? (svc.diasSemana.split(",").map(d => d.trim()) as DiaSemana[])
      : [];
    const motivo = svc.motivo ?? alumno.motivo ?? "";
    const idArea = svc.idArea ?? "";
    return {
      key: `pl-${svc.plId}`,
      plId: svc.plId,
      idTipoServicio: svc.id,
      nombreServicio: svc.nombre,
      idArea,
      motivo,
      diasSemana: dias,
      eliminar: false,
      esNuevo: false,
      original: { idArea, motivo, diasSemana: dias },
    };
  });
  return {
    codigoAlumno: alumno.codigoAlumno,
    nombreCompleto: `${alumno.nombreAlumno} ${alumno.apellidoAlumno}`,
    tabs,
    tabActivaKey: tabs[0]?.key ?? "",
  };
}

let contadorTabsNuevas = 0;

export default function PaseLibre() {
  const [areas, setAreas] = useState<AreaOption[]>([]);
  const [tiposServicio, setTiposServicio] = useState<TipoServicioItem[]>([]);
  const [alumnos, setAlumnos] = useState<AlumnoPL[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [pagina, setPagina] = useState(1);
  const [ordenAsc, setOrdenAsc] = useState(false);
  const [totalPasesLibres, setTotalPasesLibres] = useState<number>(0);
  const porPagina = 20;
  const { toast } = useToast();
  const baseUrl = "/pases_libres";

  // Upload
  const [selectedFilePL, setSelectedFilePL] = useState<File | null>(null);
  const fileInputRefPL = useRef<HTMLInputElement | null>(null);

  interface FallidoCarga { cod_alumno: string; fila_excel: number; motivo: string; }
  interface UploadWarning { procesados: number; fallidos: FallidoCarga[]; }
  const [uploadWarning, setUploadWarning] = useState<UploadWarning | null>(null);

  // Estado-hoy banner
  interface EstadoHoy {
    idTipoServicio: number; nombreServicio: string;
    alumnosConPL: number; slotsProgHoy: number; hayProgramacionHoy: boolean;
  }
  const [estadoHoy, setEstadoHoy] = useState<EstadoHoy[]>([]);
  const fetchEstadoHoy = useCallback(async () => {
    try {
      const res = await axios.get<EstadoHoy[]>("/pases_libres/estado-hoy");
      setEstadoHoy(res.data);
    } catch { /* silencioso */ }
  }, []);
  const estadoHoyIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    fetchEstadoHoy();
    estadoHoyIntervalRef.current = setInterval(fetchEstadoHoy, 60_000);
    return () => { if (estadoHoyIntervalRef.current) clearInterval(estadoHoyIntervalRef.current); };
  }, [fetchEstadoHoy]);

  const inicializado = useRef(false);

  const normalizeText = (t: string) =>
    t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // ================= Confirm Modal (restablecer / quitar todos) =================
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState("");
  const [confirmAction, setConfirmAction] = useState<"restablecer" | "quitar" | null>(null);
  const [confirmCodigo, setConfirmCodigo] = useState<string | null>(null);

  const abrirConfirmacion = (accion: "restablecer" | "quitar", codigoAlumno?: string) => {
    setConfirmAction(accion);
    setConfirmCodigo(codigoAlumno ?? null);
    setConfirmMessage(
      accion === "restablecer"
        ? "¿Deseas restablecer el pase libre de TODOS los estudiantes?"
        : `¿Deseas quitar TODOS los pases libres del estudiante ${codigoAlumno}?`,
    );
    setConfirmOpen(true);
  };

  const cancelarConfirm = () => {
    if (confirmLoading) return;
    setConfirmOpen(false);
    setConfirmAction(null);
    setConfirmCodigo(null);
  };

  const confirmarAccion = async () => {
    if (!confirmAction) return;
    setConfirmLoading(true);
    try {
      if (confirmAction === "restablecer") {
        await axios.delete(`${baseUrl}/restablecer`);
        toast({ title: "Pases libres restablecidos" });
      } else {
        if (!confirmCodigo) throw new Error("Código faltante.");
        await axios.delete(`${baseUrl}/quitar-todos/${confirmCodigo}`);
        toast({ title: "Pases libres quitados", description: confirmCodigo });
      }
      await obtenerAlumnos(true);
      fetchTotal();
    } catch (e: any) {
      toast({
        title: "Error",
        description: e?.response?.data || e?.message || "No se pudo completar la acción.",
        variant: "destructive",
      });
    } finally {
      setConfirmLoading(false);
      cancelarConfirm();
    }
  };

  // ================= Modal de creación (Asignar PL) =================
  const [modalOpen, setModalOpen] = useState(false);
  const [modalData, setModalData] = useState<ModalData>(MODAL_VACIO);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");

  const abrirModalCrear = () => {
    setModalData(MODAL_VACIO);
    setModalError("");
    setModalOpen(true);
  };

  const toggleDia = (dia: DiaSemana) => {
    setModalData(prev => ({
      ...prev,
      diasSemana: prev.diasSemana.includes(dia)
        ? prev.diasSemana.filter(d => d !== dia)
        : [...prev.diasSemana, dia],
    }));
  };

  const handleGuardarModal = async () => {
    if (modalData.diasSemana.length === 0) {
      setModalError("Debe seleccionar al menos un día.");
      return;
    }
    if (!modalData.codigoAlumno.trim()) {
      setModalError("Debe ingresar el código de estudiante.");
      return;
    }
    if (modalData.idTipoServicio === "" || modalData.idArea === "") {
      setModalError("Debe seleccionar servicio y área.");
      return;
    }

    const diasStr = diasArrayAString(modalData.diasSemana);

    setModalLoading(true);
    setModalError("");
    try {
      const res = await axios.post(`${baseUrl}/asignar`, {}, {
        params: {
          codigoAlumno: modalData.codigoAlumno.toUpperCase(),
          idArea: modalData.idArea,
          motivo: modalData.motivo || undefined,
          idTipoServicio: modalData.idTipoServicio,
          diasSemana: diasStr,
        },
      });
      const data = res.data ?? {};
      if (data.advertencia) {
        const { dismiss } = toast({
          title: "⚠️ Pase asignado — revisar cuota",
          description: data.advertencia,
          variant: "warning" as any,
        });
        setTimeout(dismiss, 8000);
      } else {
        toast({ title: "Pase libre asignado.", variant: "default" });
      }
      setModalOpen(false);
      obtenerAlumnos(true);
      fetchTotal();
    } catch (err: any) {
      const msg = err?.response?.data?.mensaje || err?.response?.data?.message
        || err?.response?.data || err?.message || "Error al asignar.";
      setModalError(typeof msg === "string" ? msg : JSON.stringify(msg));
    } finally {
      setModalLoading(false);
    }
  };

  // ================= Panel de edición inline (Editar PL) =================
  // modo === "edicion" oculta por completo la barra de acciones superior y la
  // reemplaza por este panel; la tabla ya no muestra la columna de servicios en
  // ningún modo (se accede a la edición desde el lápiz de la columna Acción).
  const [modo, setModo] = useState<"lista" | "edicion">("lista");
  const [panel, setPanel] = useState<PanelEdicion | null>(null);
  const [edicionLoading, setEdicionLoading] = useState(false);
  const [edicionError, setEdicionError] = useState("");
  // Mini-confirmación inline ("¿Quitar este servicio?") para el tab activo.
  const [confirmandoQuitarKey, setConfirmandoQuitarKey] = useState<string | null>(null);

  // Diálogo de confirmación al descartar cambios sin guardar.
  // pendienteNuevoPanel !== null → el usuario intentó editar OTRO alumno mientras
  // había cambios sin guardar; al confirmar "Descartar" se carga ese alumno en su lugar.
  // pendienteNuevoPanel === null → el usuario pulsó "Cancelar"; al confirmar se
  // vuelve al modo lista.
  const [confirmDescartarOpen, setConfirmDescartarOpen] = useState(false);
  const [pendienteNuevoPanel, setPendienteNuevoPanel] = useState<PanelEdicion | null>(null);

  const tabActiva = panel?.tabs.find(t => t.key === panel.tabActivaKey) ?? null;

  // Servicios que el alumno aún no tiene (para el selector de una alta nueva y
  // para deshabilitar "+ Añadir servicio" cuando ya los tiene todos).
  const tiposServicioDisponibles = useMemo(() => {
    if (!panel) return tiposServicio;
    const usados = new Set(panel.tabs.map(t => t.idTipoServicio).filter(v => v !== ""));
    return tiposServicio.filter(ts => !usados.has(ts.id));
  }, [panel, tiposServicio]);

  const isDirty = useMemo(() => {
    if (!panel) return false;
    return panel.tabs.some(tab => {
      if (tab.esNuevo) return true;
      if (tab.eliminar) return true;
      if (!tab.original) return false;
      return (
        tab.motivo !== tab.original.motivo ||
        diasArrayAString(tab.diasSemana) !== diasArrayAString(tab.original.diasSemana) ||
        (tab.idArea !== "" && tab.idArea !== tab.original.idArea)
      );
    });
  }, [panel]);

  const cerrarEdicion = () => {
    setPanel(null);
    setEdicionError("");
    setConfirmandoQuitarKey(null);
    setModo("lista");
  };

  /** Punto de entrada único al panel — lápiz de la columna Acción de cada fila. */
  const abrirEdicion = (alumno: AlumnoPL) => {
    const nuevoPanel = construirPanelEdicion(alumno);
    if (modo === "edicion" && isDirty) {
      setPendienteNuevoPanel(nuevoPanel);
      setConfirmDescartarOpen(true);
      return;
    }
    setPanel(nuevoPanel);
    setEdicionError("");
    setConfirmandoQuitarKey(null);
    setModo("edicion");
  };

  const solicitarCancelarEdicion = () => {
    if (isDirty) {
      setPendienteNuevoPanel(null);
      setConfirmDescartarOpen(true);
    } else {
      cerrarEdicion();
    }
  };

  const cancelarDescartarCambios = () => {
    // "Seguir editando": no se pierde nada, el panel actual queda intacto.
    setConfirmDescartarOpen(false);
    setPendienteNuevoPanel(null);
  };

  const confirmarDescartarCambios = () => {
    setConfirmDescartarOpen(false);
    setConfirmandoQuitarKey(null);
    if (pendienteNuevoPanel) {
      setPanel(pendienteNuevoPanel);
      setEdicionError("");
      setPendienteNuevoPanel(null);
    } else {
      cerrarEdicion();
    }
  };

  const seleccionarTab = (key: string) => {
    setPanel(prev => prev && ({ ...prev, tabActivaKey: key }));
    setConfirmandoQuitarKey(null);
  };

  const actualizarTabActiva = (cambios: Partial<TabServicio>) => {
    setPanel(prev => {
      if (!prev) return prev;
      return { ...prev, tabs: prev.tabs.map(t => t.key === prev.tabActivaKey ? { ...t, ...cambios } : t) };
    });
  };

  const toggleDiaTabActiva = (dia: DiaSemana) => {
    setPanel(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        tabs: prev.tabs.map(t => t.key === prev.tabActivaKey
          ? { ...t, diasSemana: t.diasSemana.includes(dia) ? t.diasSemana.filter(d => d !== dia) : [...t.diasSemana, dia] }
          : t),
      };
    });
  };

  /** Añade una pestaña nueva (sin persistir hasta Guardar) y la deja activa. */
  const agregarServicio = () => {
    if (tiposServicioDisponibles.length === 0) return;
    contadorTabsNuevas += 1;
    const key = `new-${contadorTabsNuevas}`;
    const nuevaTab: TabServicio = {
      key,
      plId: null,
      idTipoServicio: "",
      nombreServicio: "",
      idArea: "",
      motivo: "",
      diasSemana: [],
      eliminar: false,
      esNuevo: true,
      original: null,
    };
    setPanel(prev => prev && ({ ...prev, tabs: [...prev.tabs, nuevaTab], tabActivaKey: key }));
    setConfirmandoQuitarKey(null);
  };

  /** Tabs nuevas (sin plId) se quitan directamente; tabs existentes se marcan para borrado. */
  const quitarTab = (key: string) => {
    setPanel(prev => {
      if (!prev) return prev;
      const tab = prev.tabs.find(t => t.key === key);
      if (!tab) return prev;
      const nuevosTabs = tab.esNuevo
        ? prev.tabs.filter(t => t.key !== key)
        : prev.tabs.map(t => t.key === key ? { ...t, eliminar: true } : t);
      const activaSigue = nuevosTabs.some(t => t.key === prev.tabActivaKey);
      const tabActivaKey = activaSigue ? prev.tabActivaKey : (nuevosTabs[0]?.key ?? "");
      return { ...prev, tabs: nuevosTabs, tabActivaKey };
    });
    setConfirmandoQuitarKey(null);
  };

  const deshacerEliminar = (key: string) => {
    setPanel(prev => prev && ({
      ...prev,
      tabs: prev.tabs.map(t => t.key === key ? { ...t, eliminar: false } : t),
    }));
  };

  const handleGuardarEdicion = async () => {
    if (!panel) return;

    // Validación de tabs activos (los marcados para eliminar no se validan).
    for (const tab of panel.tabs) {
      if (tab.eliminar) continue;
      if (tab.esNuevo && (tab.idTipoServicio === "" || tab.idArea === "")) {
        setEdicionError("Completa servicio y área del servicio nuevo antes de guardar.");
        return;
      }
      if (tab.diasSemana.length === 0) {
        setEdicionError(`Selecciona al menos un día para "${tab.nombreServicio || "el servicio nuevo"}".`);
        return;
      }
    }

    const tabsExistentes = panel.tabs.filter(t => !t.esNuevo);
    const tabsNuevos = panel.tabs.filter(t => t.esNuevo && !t.eliminar);
    const tabsAEliminar = tabsExistentes.filter(t => t.eliminar);
    const tabsAActualizar = tabsExistentes.filter(t => !t.eliminar && t.original && (
      t.motivo !== t.original.motivo ||
      diasArrayAString(t.diasSemana) !== diasArrayAString(t.original.diasSemana) ||
      (t.idArea !== "" && t.idArea !== t.original.idArea)
    ));

    if (tabsAEliminar.length === 0 && tabsAActualizar.length === 0 && tabsNuevos.length === 0) {
      cerrarEdicion();
      return;
    }

    setEdicionLoading(true);
    setEdicionError("");
    try {
      // 1) Bajas primero.
      await Promise.all(
        tabsAEliminar.map(t => axios.delete(`${baseUrl}/by-id/${t.plId}`)),
      );

      // 2) Ediciones de servicios existentes que no se eliminaron.
      await Promise.all(
        tabsAActualizar.flatMap((t) => {
          const calls: Promise<any>[] = [];
          const motivoCambio = t.motivo !== t.original!.motivo;
          const diasCambio = diasArrayAString(t.diasSemana) !== diasArrayAString(t.original!.diasSemana);
          const areaCambio = t.idArea !== "" && t.idArea !== t.original!.idArea;
          if (motivoCambio) {
            calls.push(axios.put(`${baseUrl}/actualizar_motivo`, {}, {
              params: { codigoAlumno: panel.codigoAlumno, motivo: t.motivo, idTipoServicio: t.idTipoServicio },
            }));
          }
          if (diasCambio) {
            calls.push(axios.put(`${baseUrl}/actualizar_dias`, {}, {
              params: { codigoAlumno: panel.codigoAlumno, idTipoServicio: t.idTipoServicio, diasSemana: diasArrayAString(t.diasSemana) },
            }));
          }
          if (areaCambio) {
            calls.push(axios.put(`${baseUrl}/actualizar_area`,
              { codigoAlumno: panel.codigoAlumno, idArea: t.idArea },
              { params: { idTipoServicio: t.idTipoServicio } },
            ));
          }
          return calls;
        }),
      );

      // 3) Altas nuevas.
      await Promise.all(
        tabsNuevos.map(t => axios.post(`${baseUrl}/asignar`, {}, {
          params: {
            codigoAlumno: panel.codigoAlumno,
            idArea: t.idArea,
            motivo: t.motivo || undefined,
            idTipoServicio: t.idTipoServicio,
            diasSemana: diasArrayAString(t.diasSemana),
          },
        })),
      );

      toast({ title: "Pase libre actualizado.", variant: "default" });
      obtenerAlumnos(true);
      fetchTotal();
      cerrarEdicion();
    } catch (err: any) {
      const msg = err?.response?.data?.mensaje || err?.response?.data?.message
        || err?.response?.data || err?.message || "Error al guardar los cambios.";
      setEdicionError(typeof msg === "string" ? msg : JSON.stringify(msg));
    } finally {
      setEdicionLoading(false);
    }
  };

  // =====================================================

  // Carga de datos
  const obtenerAlumnos = useCallback(
    async (silent = false) => {
      try {
        const res = await axios.get<AlumnoPL[]>(`${baseUrl}/listar-agrupado`);
        setAlumnos(res.data);
        fetchEstadoHoy();
        if (!silent && !inicializado.current) {
          toast({ title: "Lista cargada", description: "Pases libres obtenidos correctamente.", variant: "default" });
          inicializado.current = true;
        }
      } catch {
        toast({ title: "Error", description: "No se pudo cargar la lista.", variant: "destructive" });
      }
    },
    [toast, fetchEstadoHoy],
  );

  const obtenerAreas = useCallback(async () => {
    try {
      const res = await axios.get<any[]>(`/area/obtener`);
      setAreas(res.data.map((a: any) => ({ id: a.id, nombre: a.area })));
    } catch {
      toast({ title: "Error", description: "No se pudieron cargar las áreas.", variant: "destructive" });
    }
  }, [toast]);

  const obtenerTiposServicio = useCallback(async () => {
    try {
      const res = await axios.get<any[]>(`/tipo_servicio/obtener`);
      setTiposServicio(res.data.map((s: any) => ({ id: s.id, nombre: s.nombre })));
    } catch {
      toast({ title: "Error", description: "No se pudieron cargar los tipos de servicio.", variant: "destructive" });
    }
  }, [toast]);

  const fetchTotal = useCallback(async () => {
    try {
      const res = await axios.get(`${baseUrl}/contar`);
      setTotalPasesLibres(res.data);
    } catch { /* silencioso */ }
  }, []);

  useEffect(() => {
    obtenerAlumnos();
    obtenerAreas();
    obtenerTiposServicio();
    fetchTotal();
  }, [obtenerAlumnos, obtenerAreas, obtenerTiposServicio, fetchTotal]);

  // Upload Excel
  const handleFileChangePL = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedFilePL(e.target.files?.[0] || null);
  };

  const handleUploadPL = async () => {
    if (!selectedFilePL) {
      toast({ title: "Archivo no seleccionado", description: "Seleccione un archivo .xlsx.", variant: "destructive" });
      return;
    }
    const form = new FormData();
    form.append("file", selectedFilePL);
    try {
      const res = await axios.post(`${baseUrl}/cargar_excel`, form);
      const result = res.data as { procesados: number; fallidos: FallidoCarga[] };
      const procesados = result?.procesados ?? 0;
      const fallidos: FallidoCarga[] = result?.fallidos ?? [];
      setUploadWarning(null);
      if (fallidos.length > 0) {
        setUploadWarning({ procesados, fallidos });
      } else {
        toast({ title: "Carga exitosa", description: `${procesados} registro(s) procesado(s).` });
      }
      obtenerAlumnos(true);
      fetchTotal();
    } catch (err: any) {
      toast({
        title: "Error inesperado",
        description: err.response?.data?.message || "No se pudo subir el archivo.",
        variant: "destructive",
      });
    } finally {
      setSelectedFilePL(null);
      if (fileInputRefPL.current) fileInputRefPL.current.value = "";
    }
  };

  // Ordenamiento + filtros + paginación
  const alumnosOrdenados = [...alumnos].sort((a, b) => {
    if (!a.fechaRegistro || !b.fechaRegistro) return 0;
    const fa = new Date(a.fechaRegistro).getTime();
    const fb = new Date(b.fechaRegistro).getTime();
    return ordenAsc ? fa - fb : fb - fa;
  });

  const alumnosFiltrados = useMemo(() => {
    const q = normalizeText(busqueda);
    if (!q) return alumnosOrdenados;
    return alumnosOrdenados.filter(a =>
      normalizeText(a.codigoAlumno || "").includes(q) ||
      normalizeText(a.nombreAlumno || "").includes(q) ||
      normalizeText(a.apellidoAlumno || "").includes(q) ||
      normalizeText(a.facultad || "").includes(q) ||
      normalizeText(a.especialidad || "").includes(q),
    );
  }, [busqueda, alumnosOrdenados]);

  useEffect(() => { setPagina(1); }, [busqueda, alumnosFiltrados.length]);

  const mostrar = useMemo(
    () => alumnosFiltrados.slice((pagina - 1) * porPagina, pagina * porPagina),
    [alumnosFiltrados, pagina],
  );

  // Columnas del DataTable — sin columna de servicios; la edición se dispara desde
  // el lápiz de la columna Acción (junto al botón de eliminar todos los PL).
  const columns: Column<AlumnoPL>[] = [
    {
      key: "codigoAlumno",
      header: "Código",
      width: "12%",
      className: "font-bold text-text-primary font-mono whitespace-nowrap",
    },
    {
      key: "estudiante",
      header: "Estudiante",
      width: "26%",
      className: "font-semibold text-text-primary",
      accessor: (a) => (
        <span>
          {a.apellidoAlumno}
          {", "}
          {a.nombreAlumno}
        </span>
      ),
    },
    {
      key: "facultad",
      header: "Facultad",
      width: "24%",
      accessor: (a) => (
        <span className="block max-w-[240px] truncate text-text-primary" title={a.facultad}>
          {a.facultad}
        </span>
      ),
    },
    {
      key: "fechaRegistro",
      header: "Fecha Registro",
      width: "20%",
      className: "text-text-secondary font-medium whitespace-nowrap",
      accessor: (a) => (a.fechaRegistro ? new Date(a.fechaRegistro).toLocaleString("es-PE") : "—"),
    },
    {
      key: "accion",
      header: "Acción",
      width: "18%",
      align: "center",
      accessor: (a) => (
        <div className="flex items-center justify-center gap-1.5">
          <PLInfoPopover alumno={a} />
          <RowIconButton
            variant="edit"
            icon={<Pencil className="h-4 w-4" />}
            label="Editar pases libres del estudiante"
            onClick={() => abrirEdicion(a)}
          />
          <RowIconButton
            variant="delete"
            icon={<Trash className="h-4 w-4" />}
            label="Quitar todos los pases libres"
            onClick={() => abrirConfirmacion("quitar", a.codigoAlumno)}
          />
        </div>
      ),
    },
  ];

  // ====== RENDER ======
  return (
    <div className="bg-surface-bg min-h-screen p-4 md:p-6">
      <div className="max-w-[1200px] mx-auto">
      <Card className="bg-surface-card shadow-sm rounded-xl border border-surface-border w-full">
        <CardContent className="space-y-6 pt-6">
          <h2 className="text-lg font-semibold text-brand-700 text-center">Gestión de Pase Libre</h2>          
          {/* ======= BANNER ESTADO HOY (solo en modo lista) ======= */}
          {modo === "lista" && estadoHoy.length > 0 && (
            <div className="rounded-xl border border-surface-border bg-surface-muted px-4 py-3 flex flex-wrap gap-3">
              {estadoHoy.map((e) => {
                const sinProg = !e.hayProgramacionHoy;
                const lleno = e.hayProgramacionHoy && e.alumnosConPL >= e.slotsProgHoy;
                const nombre = e.nombreServicio.toLowerCase();
                const esEspecial = /especial/.test(nombre);
                const Icon = esEspecial ? Star : /desayuno/.test(nombre) ? Coffee
                  : /almuerzo/.test(nombre) ? UtensilsCrossed : /cena|noche/.test(nombre) ? Moon : Star;
                const colorClasses = sinProg
                  ? "bg-surface-muted border-surface-border text-text-muted"
                  : esEspecial ? "bg-amber-50 border-amber-300 text-amber-700"
                  : /desayuno/.test(nombre) ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                  : /almuerzo/.test(nombre) ? "bg-blue-50 border-blue-300 text-blue-700"
                  : /cena|noche/.test(nombre) ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                  : "bg-amber-50 border-amber-300 text-amber-700";
                return (
                  <div
                    key={e.idTipoServicio}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium ${colorClasses}${lleno ? " ring-2 ring-emerald-400" : ""}`}
                  >
                    <Icon size={16} />
                    <span>{e.nombreServicio}</span>
                    <span className="ml-1 font-semibold">
                      {sinProg
                        ? `${e.alumnosConPL} con PL · sin prog. hoy`
                        : `${e.alumnosConPL} / ${e.slotsProgHoy} slots`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* ======= ZONA SUPERIOR: barra de acciones (lista) o panel de edición ======= */}
          {modo === "lista" ? (
            <div className="flex flex-wrap justify-center items-start gap-x-14 gap-y-6 bg-surface-muted p-6 rounded-xl shadow-sm">
              {/* Bloque izquierdo: acciones del día a día — asignar + plantilla/reporte/subir, una sola fila */}
              <div className="flex flex-wrap items-center gap-3">
                  <AppButton variant="primary" className="h-10" onClick={abrirModalCrear}>
                    <Plus className="w-4 h-4" />
                    Asignar PL
                  </AppButton>

                  <AppButton
                    variant="exportTemplate"
                    onClick={async () => {
                      try {
                        const res = await axios.get(`${baseUrl}/descargar_plantilla`, { responseType: "blob" });
                        const url = window.URL.createObjectURL(res.data);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "plantilla_pases_libres.xlsx";
                        a.click();
                        window.URL.revokeObjectURL(url);
                        toast({ title: "Descarga exitosa", description: "Se ha descargado la plantilla." });
                      } catch {
                        toast({ title: "Error", description: "No se pudo descargar la plantilla.", variant: "destructive" });
                      }
                    }}
                  >
                    <Download className="w-4 h-4" />
                    Descargar Plantilla
                  </AppButton>

                  <AppButton
                    variant="exportReport"
                    onClick={async () => {
                      try {
                        const res = await axios.get(`${baseUrl}/exportar_excel`, { responseType: "blob" });
                        const url = window.URL.createObjectURL(res.data);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "pases_libres.xlsx";
                        a.click();
                        window.URL.revokeObjectURL(url);
                        toast({ title: "Descarga exitosa", description: "Se ha descargado el reporte." });
                      } catch {
                        toast({ title: "Error", description: "No se pudo descargar el archivo.", variant: "destructive" });
                      }
                    }}
                  >
                    <Download className="w-4 h-4" />
                    Descargar Reporte
                  </AppButton>

                  <div className="relative w-64 border border-field-border rounded-lg overflow-hidden flex items-center px-3 h-10 bg-field-bg hover:bg-surface-hover cursor-pointer transition-colors duration-300 ease-out">
                    <Upload className="w-5 h-5 text-text-secondary mr-2 flex-shrink-0" />
                    <span className="text-sm text-text-primary truncate">
                      {selectedFilePL ? selectedFilePL.name : "Seleccione archivo .xlsx"}
                    </span>
                    <input
                      type="file"
                      accept=".xlsx"
                      onChange={handleFileChangePL}
                      ref={fileInputRefPL}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                  <AppButton
                    variant="confirm"
                    className="h-10"
                    onClick={handleUploadPL}
                    disabled={!selectedFilePL}
                  >
                    <Upload className="w-4 h-4" />
                    Subir
                  </AppButton>
              </div>

              {/* Bloque derecho: acción masiva, poco frecuente — separada a propósito */}
              <div className="flex flex-col items-center gap-2">
                <FieldLabel className="text-center">
                  Restablecer el pase libre de todos los estudiantes
                </FieldLabel>
                <AppButton
                  variant="destructive"
                  className="h-10"
                  onClick={() => abrirConfirmacion("restablecer")}
                >
                  <RotateCcw className="w-4 h-4" />
                  Restablecer
                </AppButton>
                <div className="mt-2 flex flex-col items-center gap-1">
                  <span className="text-sm text-text-secondary font-medium">
                    Total estudiantes con Pase Libre
                  </span>
                  <span className="text-3xl font-bold text-brand-600">
                    {totalPasesLibres}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            panel && tabActiva && (
              <div className="mx-auto max-w-2xl bg-surface-muted rounded-xl shadow-sm p-6 space-y-4">
                {/* Encabezado compacto: solo nombre + código */}
                <div className="flex items-baseline gap-2 border-b border-surface-border pb-3">
                  <p className="text-lg font-bold text-text-primary">{panel.nombreCompleto}</p>
                  <span className="font-mono text-sm font-semibold text-brand-700">{panel.codigoAlumno}</span>
                </div>

                {/* Pestañas de servicio + "Añadir servicio" */}
                <div className="flex flex-wrap items-center gap-2">
                  {panel.tabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => seleccionarTab(tab.key)}
                      className={
                        tab.eliminar
                          ? "inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-400 line-through transition-colors"
                          : tab.key === panel.tabActivaKey
                            ? "inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3 py-1.5 text-sm font-medium text-white transition-colors"
                            : "inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-white px-3 py-1.5 text-sm font-medium text-text-primary transition-colors hover:border-brand-700"
                      }
                    >
                      {tab.nombreServicio || "Nuevo servicio"}
                      {tab.esNuevo && !tab.eliminar && (
                        <span className="h-1.5 w-1.5 rounded-full bg-action-primary" title="Sin guardar" />
                      )}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={agregarServicio}
                    disabled={tiposServicioDisponibles.length === 0}
                    title={tiposServicioDisponibles.length === 0 ? "Ya tiene Pase Libre para todos los servicios" : "Añadir servicio"}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-surface-border px-3 py-1.5 text-sm font-medium text-brand-700 transition-colors hover:border-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-border disabled:hover:bg-transparent"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir servicio
                  </button>
                </div>

                {/* Campos del servicio (tab) activo */}
                <div className="space-y-4 rounded-lg border border-surface-border bg-white p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-text-primary">
                      {tabActiva.esNuevo ? "Nuevo servicio" : tabActiva.nombreServicio}
                    </p>
                    {tabActiva.eliminar ? (
                      <button
                        type="button"
                        onClick={() => deshacerEliminar(tabActiva.key)}
                        className="text-xs font-medium text-brand-700 hover:underline"
                      >
                        Deshacer eliminación
                      </button>
                    ) : confirmandoQuitarKey === tabActiva.key ? (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-text-secondary">¿Quitar este servicio?</span>
                        <button
                          type="button"
                          onClick={() => quitarTab(tabActiva.key)}
                          className="font-semibold text-danger hover:underline"
                        >
                          Sí, quitar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmandoQuitarKey(null)}
                          className="text-text-secondary hover:underline"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmandoQuitarKey(tabActiva.key)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-danger hover:underline"
                      >
                        <Trash className="h-3 w-3" />
                        Quitar servicio
                      </button>
                    )}
                  </div>

                  {tabActiva.eliminar ? (
                    <p className="text-sm text-text-secondary">Este servicio se eliminará al guardar.</p>
                  ) : (
                    <>
                      {tabActiva.esNuevo && (
                        <div>
                          <FieldLabel htmlFor="pl-edit-servicio">
                            Servicio
                          </FieldLabel>
                          <FieldSelect
                            id="pl-edit-servicio"
                            value={tabActiva.idTipoServicio}
                            onChange={(e) => {
                              const id = e.target.value === "" ? "" : parseInt(e.target.value);
                              const nombre = tiposServicio.find(ts => ts.id === id)?.nombre ?? "";
                              actualizarTabActiva({ idTipoServicio: id, nombreServicio: nombre });
                            }}
                          >
                            <option value="">Seleccione servicio</option>
                            {tiposServicioDisponibles.map(ts => (
                              <option key={ts.id} value={ts.id}>{ts.nombre}</option>
                            ))}
                          </FieldSelect>
                        </div>
                      )}

                      {/* Área (corta) + Motivo (flexible) en una fila */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[8rem_1fr]">
                        <div>
                          <FieldLabel htmlFor="pl-edit-area">
                            Área
                          </FieldLabel>
                          <FieldSelect
                            id="pl-edit-area"
                            value={tabActiva.idArea}
                            onChange={(e) => actualizarTabActiva({ idArea: e.target.value === "" ? "" : parseInt(e.target.value) })}
                          >
                            <option value="">—</option>
                            {areas.map(a => (
                              <option key={a.id} value={a.id}>{a.nombre}</option>
                            ))}
                          </FieldSelect>
                        </div>
                        <div>
                          <FieldLabel htmlFor="pl-edit-motivo">
                            Motivo <span className="text-text-muted font-normal">(opcional)</span>
                          </FieldLabel>
                          <FieldInput
                            id="pl-edit-motivo"
                            type="text"
                            value={tabActiva.motivo}
                            onChange={(e) => actualizarTabActiva({ motivo: e.target.value })}
                            placeholder="Observación opcional"
                          />
                        </div>
                      </div>

                      {/* Días de la semana */}
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <FieldLabel className="mb-0">
                            Días de la semana
                          </FieldLabel>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => actualizarTabActiva({ diasSemana: [...DIAS_SEMANA] })}
                              className="rounded-md px-2 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
                            >
                              Todos
                            </button>
                            <button
                              type="button"
                              onClick={() => actualizarTabActiva({ diasSemana: DIAS_SEMANA.slice(0, 5) as DiaSemana[] })}
                              className="rounded-md px-2 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
                            >
                              Lun-Vie
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {DIAS_SEMANA.map(dia => {
                            const activo = tabActiva.diasSemana.includes(dia);
                            return (
                              <button
                                key={dia}
                                type="button"
                                onClick={() => toggleDiaTabActiva(dia)}
                                className={`h-9 px-3 rounded-lg border text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-brand-700/30 ${
                                  activo
                                    ? "bg-brand-700 border-brand-700 text-white"
                                    : "bg-white border-surface-border text-text-secondary hover:border-brand-700"
                                }`}
                              >
                                {dia}
                              </button>
                            );
                          })}
                        </div>
                        {tabActiva.diasSemana.length === 0 ? (
                          <p className="mt-1.5 text-xs text-text-muted">Seleccione al menos un día.</p>
                        ) : (
                          <p className="mt-1.5 text-xs text-text-secondary">
                            Aplica: <span className="font-medium text-text-primary">
                              {diasResumen(diasArrayAString(tabActiva.diasSemana))}
                            </span>
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Error */}
                {edicionError && (
                  <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {edicionError}
                  </p>
                )}

                {/* Botones */}
                <div className="flex justify-end gap-3 border-t border-surface-border pt-4">
                  <AppButton
                    variant="cancel"
                    onClick={solicitarCancelarEdicion}
                    disabled={edicionLoading}
                  >
                    Cancelar
                  </AppButton>
                  <AppButton
                    variant="confirm"
                    onClick={handleGuardarEdicion}
                    disabled={edicionLoading}
                  >
                    {edicionLoading ? "Guardando…" : "Guardar"}
                  </AppButton>
                </div>
              </div>
            )
          )}

          {/* --- Banner de fallos de carga Excel --- */}
          {uploadWarning && (
            <AlertBanner
              type="warning"
              title={`Se procesaron ${uploadWarning.procesados} registro(s). ${uploadWarning.fallidos.length} código(s) no fueron registrados:`}
              message={uploadWarning.fallidos
                .map(f => `${f.cod_alumno} (fila ${f.fila_excel}): ${f.motivo}`)
                .join(" · ")}
              onDismiss={() => setUploadWarning(null)}
            />
          )}

          {/* --- Orden + búsqueda --- */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setOrdenAsc(o => !o)}
              title="Ordenar por fecha de registro"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
            >
              <ArrowUpDown className="h-4 w-4 text-text-secondary" />
              Fecha Registro {ordenAsc ? "▲" : "▼"}
            </button>
            <div className="relative w-full sm:w-[380px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
              <FieldInput
                placeholder="Buscar por código, nombre, apellido, facultad o especialidad…"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          {/* ===== Tabla (DataTable estándar, ver design.md) ===== */}
          <DataTable<AlumnoPL>
            columns={columns}
            data={mostrar}
            keyField="codigoAlumno"
            emptyMessage="No hay estudiantes con pase libre."
            rowClassName={(a) =>
              modo === "edicion" && panel?.codigoAlumno === a.codigoAlumno
                ? "bg-brand-50"
                : undefined
            }
            pagination={{
              page: pagina - 1,
              pageSize: porPagina,
              total: alumnosFiltrados.length,
              onPageChange: (p) => setPagina(p + 1),
            }}
          />
        </CardContent>

        {/* Modal de confirmación (restablecer / quitar todos) */}
        <ShowMessageModal
          open={confirmOpen}
          title={confirmAction === "restablecer" ? "Restablecer pases libres" : "Quitar pases libres"}
          message={confirmMessage}
          loading={confirmLoading}
          confirmText={confirmAction === "restablecer" ? "Restablecer" : "Quitar"}
          cancelText="Cancelar"
          onCancel={cancelarConfirm}
          onConfirm={confirmarAccion}
        />
      </Card>
      </div>

      {/* ========== Diálogo: descartar cambios sin guardar del panel de edición ========== */}
      <AlertDialog
        open={confirmDescartarOpen}
        onOpenChange={(open) => { if (!open) cancelarDescartarCambios(); }}
      >
        {/* Nota: se fuerzan los tokens de design.md porque las clases shadcn por
            defecto (bg-background, text-muted-foreground, border-input...) dependen
            de variables CSS que no están definidas en index.css (ver design.md §1). */}
        <AlertDialogContent className="bg-surface-card border border-surface-border text-text-primary">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary">¿Descartar los cambios sin guardar?</AlertDialogTitle>
            <AlertDialogDescription className="text-text-secondary">
              El Pase Libre que estás editando tiene cambios sin guardar (servicios añadidos, quitados o
              campos modificados). Si continúas, se perderán.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-graphite-200 text-graphite-800 hover:bg-graphite-300 border-0">
              Seguir editando
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarDescartarCambios}
              className="bg-danger text-white hover:bg-red-700"
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========== Modal: Asignar Pase Libre (creación) ========== */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[9999] px-4">
          <div className="bg-surface-card p-6 rounded-xl shadow-xl border border-surface-border w-full max-w-md">
            <h2 className="text-lg font-bold mb-5 text-brand-700">
              Asignar Pase Libre
            </h2>

            <div className="space-y-4">
              {/* Código */}
              <div>
                <FieldLabel htmlFor="pl-nuevo-codigo" required>
                  Código de Estudiante
                </FieldLabel>
                <FieldInput
                  id="pl-nuevo-codigo"
                  type="text"
                  value={modalData.codigoAlumno}
                  onChange={e => setModalData(prev => ({ ...prev, codigoAlumno: e.target.value.toUpperCase() }))}
                  placeholder="Ej: COD-EJEMPLO"
                />
              </div>

              {/* Motivo */}
              <div>
                <FieldLabel htmlFor="pl-nuevo-motivo">
                  Motivo <span className="text-text-muted font-normal">(opcional)</span>
                </FieldLabel>
                <FieldInput
                  id="pl-nuevo-motivo"
                  type="text"
                  value={modalData.motivo}
                  onChange={e => setModalData(prev => ({ ...prev, motivo: e.target.value }))}
                  placeholder="Observación opcional"
                />
              </div>

              {/* Servicio */}
              <div>
                <FieldLabel htmlFor="pl-nuevo-servicio" required>
                  Servicio
                </FieldLabel>
                <FieldSelect
                  id="pl-nuevo-servicio"
                  value={modalData.idTipoServicio}
                  onChange={e => setModalData(prev => ({ ...prev, idTipoServicio: e.target.value === "" ? "" : parseInt(e.target.value) }))}
                >
                  <option value="">Seleccione servicio</option>
                  {tiposServicio.map(ts => (
                    <option key={ts.id} value={ts.id}>{ts.nombre}</option>
                  ))}
                </FieldSelect>
              </div>

              {/* Área */}
              <div>
                <FieldLabel htmlFor="pl-nuevo-area" required>
                  Área
                </FieldLabel>
                <FieldSelect
                  id="pl-nuevo-area"
                  value={modalData.idArea}
                  onChange={e => setModalData(prev => ({ ...prev, idArea: e.target.value === "" ? "" : parseInt(e.target.value) }))}
                >
                  <option value="">Seleccione área</option>
                  {areas.map(a => (
                    <option key={a.id} value={a.id}>{a.nombre}</option>
                  ))}
                </FieldSelect>
              </div>

              {/* Días de la semana */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <FieldLabel className="mb-0">
                    Días de la semana
                  </FieldLabel>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setModalData(prev => ({ ...prev, diasSemana: [...DIAS_SEMANA] }))}
                      className="rounded-md px-2 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
                    >
                      Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalData(prev => ({ ...prev, diasSemana: DIAS_SEMANA.slice(0, 5) as DiaSemana[] }))}
                      className="rounded-md px-2 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
                    >
                      Lun-Vie
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DIAS_SEMANA.map(dia => {
                    const activo = modalData.diasSemana.includes(dia);
                    return (
                      <button
                        key={dia}
                        type="button"
                        onClick={() => toggleDia(dia)}
                        className={`h-9 px-3 rounded-lg border text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-brand-700/30 ${
                          activo
                            ? "bg-brand-700 border-brand-700 text-white"
                            : "bg-white border-surface-border text-text-secondary hover:border-brand-700"
                        }`}
                      >
                        {dia}
                      </button>
                    );
                  })}
                </div>
                {modalData.diasSemana.length === 0 ? (
                  <p className="mt-1.5 text-xs text-text-muted">Seleccione al menos un día.</p>
                ) : (
                  <p className="mt-1.5 text-xs text-text-secondary">
                    Aplica: <span className="font-medium text-text-primary">
                      {diasResumen(diasArrayAString(modalData.diasSemana))}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Error */}
            {modalError && (
              <p className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {modalError}
              </p>
            )}

            {/* Botones */}
            <div className="flex justify-end gap-3 mt-6">
              <AppButton
                variant="cancel"
                onClick={() => setModalOpen(false)}
                disabled={modalLoading}
              >
                Cancelar
              </AppButton>
              <AppButton
                variant="confirm"
                onClick={handleGuardarModal}
                disabled={modalLoading}
              >
                {modalLoading ? "Guardando…" : "Guardar"}
              </AppButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
