import { useEffect, useState, useRef, useCallback } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { Input } from "@/components/ui/input";
import { FieldInput, FieldSelect } from "@/components/ui/Field";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import * as XLSX from "xlsx";
import { subscribeProgramacionChannel } from "../utils/realtimeClient";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import axios from "../api/axiosConfig";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/AuthContext";

/** ----- Tipos de datos de backend ----- */
interface TipoServicio {
  id: number;
  nombre: string;
}

interface Area {
  id: number;
  area: string;
}

interface TurnoTotalizador {
  turnoNumero: number;
  consumidas: number;
  faltantes: number;
  total: number;
  disponibles: number;
}

interface TotalesArea {
  nombre: string;
  consumidas: number;
  faltantes: number;
  total: number;
  turnos: TurnoTotalizador[];
  countDobleteado?: number;
  countTripleteo?: number;
  countOpcional?: number;
}

interface TurnoProgramado {
  numero: number;
  horaInicio: string;
  horaFin: string;
}

interface UpdatesWSData {
  cantidadAreas: number[][];
  turnoAreas: (number | null)[];
}

interface RacionesArea {
  idArea: number;
  nombreArea: string;
  racionesProgramadas: number;
  consumido: number;
}

interface TotalizadorWSData {
  totalesAreas: TotalesArea[];
  totalRaciones: number;
  totalDisponible: number;
  totalProgramado?: number;
  racionesPorArea?: RacionesArea[];
}

interface ScopedWebSocketMessage<T> {
  idProgramacion: number;
  idTipoServicio?: number | null;
  fechaProgramacion?: string | null;
  idArea?: number | null;
  idTurnoProgramado?: number | null;
  tipoEvento: string;
  data: T;
}

interface CargaIngresoExcelError {
  fila: number;
  codigo: string;
  motivo: string;
}

interface CargaIngresoExcelResponse {
  totalFilas: number;
  procesados: number;
  rechazados: number;
  errores: CargaIngresoExcelError[];
}

/** ----- Componente principal ----- */
export default function RecepcionAlumnos() {
  const { role } = useAuth();
  const isAdmin = role === "ADMINISTRADOR";

  /** Estructura base para alumno recibido desde backend */
  type Student = {
    fullname: string;
    especialidad: string;
    codigo: string;
    estado: string;
    turno: number;
    facultad: string;
    imagepath: string;
  };

  const { toast } = useToast();
  const notify = (
    type: "success" | "error" | "info",
    title: string,
    description?: string,
  ) => {
    // Errores tienen 2000ms adicionales para dar más tiempo de lectura al operador
    const baseDuration = 2500;
    const duration = type === "error" ? baseDuration + 2000 : baseDuration;

    toast({
      title,
      description,
      variant: type === "error" ? "destructive" : "default",
      duration,
    });
  };

  const showAreaBloqueadaToast = (areaNombre?: string) => {
    notify(
      "info",
      "Área bloqueada",
      `${areaNombre || "Esta área"} no tiene raciones disponibles para este servicio. Selecciona otra área.`,
    );
  };

  //BASE URL
  const baseURL = import.meta.env.VITE_WS_URL;

  /** ----- State UI / negocio (sin cambios de lógica) ----- */
  const [modalOpen, setModalOpen] = useState(false);

  // Filtros/criterios superiores (fecha, tipo servicio, área)
  const [fecha, setFecha] = useState("");
  const [tipoServicio, setTipoServicio] = useState("");
  const [tiposServicio, setTiposServicio] = useState<TipoServicio[]>([]);
  const [horarios, setHorarios] = useState<string[]>([]);
  const [area, setArea] = useState("");
  const [areaSeleccionada, setAreaSeleccionada] = useState<Area | null>(null);
  const [areas, setAreas] = useState<Area[]>([]);

  // Programación encontrada y turnos
  const [programacion, setProgramacion] = useState<number>(0);
  const [turnosProgramados, setTurnosProgramados] = useState<TurnoProgramado[]>(
    [],
  );

  // Nombre visible del tipo de servicio elegido (fallback: “Desconocido”)
  const nombreServicio =
    tiposServicio.find((ts) => ts.id === Number(tipoServicio))?.nombre ??
    "Desconocido";

  // Flags/control de flujo
  const [programacionEncontrada, setProgramacionEncontrada] = useState(false);

  // Escáner / código ingresado
  const [codigoAlumno, setCodigoAlumno] = useState("");
  // Bloqueo de escaneo mientras hay un POST /ticket/ingreso en vuelo.
  // Prevención de POSTs paralelos por escaneos en ráfaga.
  const [escaneoBloqueado, setEscaneoBloqueado] = useState<boolean>(false);
  const escaneoBloqueadoRef = useRef<boolean>(false);
  const [currentStudent, setCurrentStudent] = useState<Student>({
    fullname: "",
    especialidad: "",
    codigo: "",
    estado: "",
    turno: 0,
    facultad: "",
    imagepath: "",
  });

  // Raciones (listas y contadores)
  const [listaNormalProg, setListaNormalProg] = useState<number[]>([]);
  const [listaNormalDispon, setListaNormalDispon] = useState<number[]>([]);
  const [listaNormalRecepcion, setListaNormalRecepcion] = useState<number[]>(
    [],
  );
  const [cantLibreProg, setCantLibreProg] = useState<number>(0);
  const [cantLibreDispon, setCantLibreDispon] = useState<number>(0);
  const [totalesRaciones, setTotalesRaciones] = useState<number[]>([0, 0]);
  const [totalesAreas, setTotalesAreas] = useState<TotalesArea[]>([]);
  const [racionesDobleteadas, setRacionesDobleteadas] = useState<number>(0);
  const [racionesTripleteadas, setRacionesTripleteadas] = useState<number>(0);
  const [racionesSinTicket, setRacionesSinTicket] = useState<number>(0);
  const [racionesPorArea, setRacionesPorArea] = useState<RacionesArea[]>([]);

  // Turno límite visual/operativo
  const [turnoLimite, setTurnoLimite] = useState<number>(0);
  const [turnoActivoAreas, setTurnoActivoAreas] = useState<(number | null)[]>(
    [],
  );
  const [turnoAnteriorIngreso, setTurnoAnteriorIngreso] = useState<
    (number | null)[]
  >([]);
  // Flags especiales — mutuamente exclusivos
  const [permitirDobleteo, setPermitirDobleteo] = useState(false);
  const [permitirSinTicket, setPermitirSinTicket] = useState(false);

  // Mensajería superior (banner verde/rojo existente)
  const [mensaje, setMensaje] = useState("");
  const [colorMensaje, setColorMensaje] = useState(
    "bg-green-200 text-green-800",
  );

  // Bloqueo de edición en la cabecera y toggle “Hoy”
  const [bloquearFormulario, setBloquearFormulario] = useState(false);
  const [hoyChecked, setHoyChecked] = useState(false);

  // Colapsar/expandir la fila de filtros de "Ingreso de Alumnos" — solo visibilidad,
  // sin persistencia (se resetea a expandido al recargar), no afecta la búsqueda.
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(true);

  /** Referencia al input de fecha para poder abrir el datepicker nativo (estilo modelo) */
  const fechaInputRef = useRef<HTMLInputElement | null>(null);
  const codigoAlumnoRef = useRef<HTMLInputElement | null>(null);

  // ===== ESTADO PARA PASE MANUAL (local para UI) =====
  // El valor real se maneja en el backend y se sincroniza via WebSocket
  const [paseManual, setPaseManual] = useState(0);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [isProcessingExcel, setIsProcessingExcel] = useState(false);
  const mostrarErroresExcel = false;
  const [fallidosModal, setFallidosModal] = useState<CargaIngresoExcelError[]>([]);
  const [modalFallidosVisible, setModalFallidosVisible] = useState(false);

  // ===== FUNCIONES PARA MANEJAR EL CONTADOR - CONECTADAS AL BACKEND =====
  const incrementarPaseManual = async () => {
    if (!programacion || !areaSeleccionada) {
      notify("error", "Error", "Debe iniciar una recepción primero");
      return;
    }
    try {
      await axios.post("/raciones/pase-manual", {
        idProgramacion: programacion,
        idArea: areaSeleccionada.id,
        operacion: "incrementar",
      });
      // El WebSocket actualizará los totalizadores automáticamente
      setPaseManual((prev) => prev + 1);
    } catch {
      notify("error", "Error", "No se pudo registrar el pase manual");
    }
  };

  const decrementarPaseManual = async () => {
    if (!programacion || !areaSeleccionada) {
      notify("error", "Error", "Debe iniciar una recepción primero");
      return;
    }
    if (paseManual <= 0) return; // No permite valores negativos
    try {
      await axios.post("/raciones/pase-manual", {
        idProgramacion: programacion,
        idArea: areaSeleccionada.id,
        operacion: "decrementar",
      });
      // El WebSocket actualizará los totalizadores automáticamente
      setPaseManual((prev) => (prev > 0 ? prev - 1 : 0));
    } catch {
      notify("error", "Error", "No se pudo actualizar el pase manual");
    }
  };

  /** Abre el selector de fecha nativo al presionar el ícono (sin alterar lógica) */
  const openDatepicker = () => {
    if (hoyChecked) return;
    const el = fechaInputRef.current;
    if (!el) return;
    // @ts-ignore
    if (typeof el.showPicker === "function") el.showPicker();
    else {
      el.focus();
      setTimeout(() => el.click(), 0);
    }
  };

  /** Carga inicial de tipos y áreas + set de tipo por franja horaria (misma lógica) */
  const fetchServiciosYAreas = useCallback(async () => {
    const actuaHours = new Date().getHours();

    await axios
      .get("/programacion/obtenerTiposDeServicio")
      .then((res) => {
        setTiposServicio(res.data);
      })
      .catch(() => notify("error", "No se pudieron cargar los servicios"));

    await axios
      .get("/programacion/obtenerAreas")
      .then((res) => {
        setAreas(res.data.map((a: any) => ({ id: a.id, area: a.area })));
      })
      .catch(() => notify("error", "No se pudieron cargar las áreas"));

    if (actuaHours >= 5 && actuaHours <= 8) {
      setTipoServicio("1");
    } else if (actuaHours >= 8 && actuaHours <= 15) {
      setTipoServicio("2");
    } else {
      setTipoServicio("3");
    }
  }, []);

  /** Carga de turnos al confirmar la programación (misma lógica) */
  const fetchTurnosProgramadosManual = useCallback(
    async (idProgramacion: number) => {
      try {
        const res = await axios.get(`/programacion/turnos/${idProgramacion}`);
        const data = res.data;
        setTurnosProgramados(
          data.sort(
            (a: { numero: number }, b: { numero: number }) =>
              a.numero - b.numero,
          ),
        );
      } catch {
        notify("error", "Error al obtener turnos programados");
      }
    },
    [],
  );

  /** Montaje inicial: set “Hoy” + fetch de combos */
  useEffect(() => {
    handleCheckboxChange();
    fetchServiciosYAreas();
  }, [fetchServiciosYAreas]);

  /** Helper para mostrar errores de formato de código */
  const showInvalidCodeError = (message: string) => {
    setMensaje(message);
    setColorMensaje("bg-red-200 text-red-800");
    notify("error", "Código inválido", message);
    setCodigoAlumno("");
    focusCodigoAlumnoInput();
    setTimeout(() => {
      setMensaje("");
    }, 2000);
  };

  /** ----- Supabase Realtime Broadcast (suscripción a totalizadores) ----- */
  const activeProgramacionId =
    programacionEncontrada && bloquearFormulario && programacion > 0
      ? programacion
      : null;

  useEffect(() => {
    if (!activeProgramacionId) {
      return;
    }

    return subscribeProgramacionChannel<
      ScopedWebSocketMessage<UpdatesWSData>,
      ScopedWebSocketMessage<TotalizadorWSData>
    >(activeProgramacionId, {
      onSubscribed: () => {
        notify("success", "Conectado a tiempo real");
      },
      onError: () => {
        notify("error", "Error Realtime", "Se perdió la conexión de tiempo real");
      },
      onRaciones: (scopedMessage) => {
        if (
          Number(scopedMessage.idProgramacion) !== Number(activeProgramacionId)
        ) {
          return;
        }

        const body = scopedMessage.data;
        if (Array.isArray(body.totalesAreas) && body.totalesAreas.length > 0) {
          setTotalesAreas(body.totalesAreas);
        }
        setTotalesRaciones((prev) => [
          body.totalProgramado ?? prev[0] ?? 0,
          body.totalRaciones ?? prev[1] ?? 0,
        ]);
        if (Array.isArray(body.racionesPorArea)) {
          setRacionesPorArea(body.racionesPorArea);
        }
      },
      onUpdates: (scopedMessage) => {
        if (
          Number(scopedMessage.idProgramacion) !== Number(activeProgramacionId)
        ) {
          return;
        }

        const body = scopedMessage.data;
        if (body.turnoAreas) {
          setTurnoActivoAreas(body.turnoAreas);
        }
      },
    });
  }, [activeProgramacionId]);

  /** Sincroniza listaNormalRecepcion y contadores Especial desde totalesAreas (WebSocket + carga inicial) */
  useEffect(() => {
    if (!areaSeleccionada || !totalesAreas.length) return;
    const areaData = totalesAreas.find(
      (a) => a.nombre === areaSeleccionada.area,
    );
    if (areaData?.turnos?.length) {
      setListaNormalRecepcion(areaData.turnos.map((t) => t.consumidas));
    }
    if (typeof areaData?.countDobleteado === 'number') setRacionesDobleteadas(areaData.countDobleteado);
    if (typeof areaData?.countTripleteo === 'number') setRacionesTripleteadas(areaData.countTripleteo);
    if (typeof areaData?.countOpcional === 'number') setRacionesSinTicket(areaData.countOpcional);
  }, [totalesAreas, areaSeleccionada]);

  useEffect(() => {
    if (turnoAnteriorIngreso.length === 0) {
      setTurnoAnteriorIngreso([...turnoActivoAreas]);
      return;
    }
    turnoActivoAreas.forEach((turnoActual, idx) => {
      const anterior = turnoAnteriorIngreso[idx];
      if (anterior !== null && turnoActual !== null && turnoActual > anterior) {
        notify(
          "info",
          "Cambio de turno",
          `Área ${idx + 1}: el turno T${anterior} finalizó. Ahora corresponde el turno T${turnoActual}.`,
        );
      }
    });
    setTurnoAnteriorIngreso([...turnoActivoAreas]);
  }, [turnoActivoAreas]);

  /** Pull inicial de totalizadores cuando ya existe una programación activa */
  useEffect(() => {
    if (!activeProgramacionId) return;

    let isCurrent = true;

    axios
      .get<TotalizadorWSData>(
        `/raciones/websocket-areas/${activeProgramacionId}`,
      )
      .then((res) => {
        if (!isCurrent) return;
        const body = res.data;
        if (Array.isArray(body.totalesAreas)) {
          setTotalesAreas(body.totalesAreas);
        }
        setTotalesRaciones((prev) => [
          typeof body.totalProgramado === "number" ? body.totalProgramado : (prev[0] ?? 0),
          typeof body.totalRaciones === "number" ? body.totalRaciones : (prev[1] ?? 0),
        ]);
        if (Array.isArray(body.racionesPorArea)) {
          setRacionesPorArea(body.racionesPorArea);
        }
      })
      .catch((err) => {
        if (!isCurrent) return;
        notify("error", "No se cargaron los totalizadores");
      });

    return () => { isCurrent = false; };
  }, [activeProgramacionId]);

  /** Input controlado para el código de alumno (escáner) */
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setCodigoAlumno(event.target.value.toUpperCase());
  };

  const recepcionActiva =
    programacionEncontrada &&
    bloquearFormulario &&
    programacion > 0 &&
    !!areaSeleccionada;

  const focusCodigoAlumnoInput = useCallback(() => {
    if (!recepcionActiva || isProcessingExcel || modalOpen || modalFallidosVisible) {
      return;
    }
    setTimeout(() => {
      codigoAlumnoRef.current?.focus();
    }, 50);
  }, [isProcessingExcel, modalFallidosVisible, modalOpen, recepcionActiva]);

  useEffect(() => {
    focusCodigoAlumnoInput();
  }, [focusCodigoAlumnoInput]);

  const handleCodigoAlumnoKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key !== "Enter") return;
    event.preventDefault();

    // Si el input ya está vacío, el useEffect ya procesó el código
    // (pistola HID modo wedge que emite Enter al final). No duplicar.
    if (codigoAlumno.trim().length === 0) return;

    if (escaneoBloqueadoRef.current) {
      setCodigoAlumno("");
      return;
    }

    const processedCode = codigoAlumno.trim().toUpperCase();
    if (processedCode.length === 7) {
      const shortRegex = /^\d{6}[A-Z]$/;
      if (shortRegex.test(processedCode)) {
        setCodigoAlumno("");
        registrarIngreso(`20${processedCode}`);
      } else {
        showInvalidCodeError("Formato de código corto inválido.");
      }
      return;
    }

    if (processedCode.length === 9) {
      const finalRegex = /^\d{8}[A-Z]$/;
      const exchangeRegex = /^II\d{7}$/;
      if (finalRegex.test(processedCode) || exchangeRegex.test(processedCode)) {
        setCodigoAlumno("");
        registrarIngreso(processedCode);
      } else {
        showInvalidCodeError(
          "El formato del código de 9 caracteres no es válido.",
        );
      }
      return;
    }

    if (processedCode.length > 0) {
      showInvalidCodeError("Longitud de código inválida.");
    }
  };

  useEffect(() => {
    if (escaneoBloqueadoRef.current) {
      if (codigoAlumno.length > 0) setCodigoAlumno("");
      return;
    }

    if (codigoAlumno.length === 7) {
      const lastCharIsLetter = /[a-zA-Z]$/.test(codigoAlumno);
      if (lastCharIsLetter) {
        const processedCode = codigoAlumno.toUpperCase();
        const shortRegex = /^\d{6}[A-Z]$/;
        if (shortRegex.test(processedCode)) {
          setCodigoAlumno("");
          registrarIngreso(`20${processedCode}`);
        } else {
          showInvalidCodeError("Formato de código corto inválido.");
        }
      }
    } else if (codigoAlumno.length === 9) {
      const processedCode = codigoAlumno.toUpperCase();
      const finalRegex = /^\d{8}[A-Z]$/;
      const exchangeRegex = /^II\d{7}$/;
      if (finalRegex.test(processedCode) || exchangeRegex.test(processedCode)) {
        setCodigoAlumno("");
        registrarIngreso(processedCode);
      } else {
        showInvalidCodeError(
          "El formato del código de 9 caracteres no es válido.",
        );
      }
    }
  }, [codigoAlumno]);

  const handleCodigoAlumnoBlur = (
    event: React.FocusEvent<HTMLInputElement>,
  ) => {
    const nextTarget = event.relatedTarget as HTMLElement | null;
    const tagName = nextTarget?.tagName.toLowerCase();
    const inputType =
      nextTarget instanceof HTMLInputElement ? nextTarget.type : "";
    const isValidControlInteraction =
      tagName === "button" ||
      tagName === "select" ||
      inputType === "checkbox" ||
      inputType === "radio" ||
      inputType === "file" ||
      inputType === "date";

    if (!isValidControlInteraction) {
      focusCodigoAlumnoInput();
    }
  };

  const areaSeleccionadaTotales = areaSeleccionada
    ? totalesAreas.find((t) => t.nombre === areaSeleccionada.area)
    : null;
  const areaSeleccionadaAgotada = !!(
    areaSeleccionadaTotales &&
    areaSeleccionadaTotales.total > 0 &&
    areaSeleccionadaTotales.faltantes <= 0
  );

  const handleExcelFileSelect = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setExcelFile(null);
      return;
    }

    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      notify(
        "error",
        "Formato no válido",
        "Selecciona un archivo Excel .xlsx o .xls.",
      );
      event.target.value = "";
      return;
    }

    setExcelFile(file);
    event.target.value = "";
  };

  const descargarPlantillaIngresos = () => {
    const blob = new Blob(["CODIGO\n"], {
      type: "text/csv;charset=utf-8;",
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plantilla_ingresos.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const procesarCargaMasivaIngresos = async () => {
    if (!excelFile) {
      notify("error", "Archivo requerido", "Selecciona un archivo Excel.");
      return;
    }
    if (!programacion) {
      notify(
        "error",
        "Programación requerida",
        "Busca una programación antes de cargar ingresos.",
      );
      return;
    }
    if (!areaSeleccionada) {
      notify(
        "error",
        "Área requerida",
        "Selecciona un área antes de cargar ingresos.",
      );
      return;
    }

    setIsProcessingExcel(true);
    try {
      let fileToUpload = excelFile;
      if (/\.xls$/i.test(excelFile.name)) {
        const rawBuf = await excelFile.arrayBuffer();
        const wb = XLSX.read(rawBuf, { type: "array" });
        const xlsxArray = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
        const newName = excelFile.name.replace(/\.xls$/i, ".xlsx");
        fileToUpload = new File([xlsxArray], newName, {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
      }

      const formData = new FormData();
      formData.append("file", fileToUpload);
      formData.append("idProgramacion", String(programacion));
      formData.append("areaId", String(areaSeleccionada.id));

      const response = await axios.post<CargaIngresoExcelResponse>(
        "/ticket/cargar_ingresos_excel",
        formData,
        {
          params: {
            idProgramacion: programacion,
            areaId: areaSeleccionada.id,
            permitirOpcional: permitirSinTicket,
          },
        },
      );
      const data = response.data;
      setExcelFile(null);

      if (data.procesados > 0 && data.rechazados === 0) {
        notify(
          "success",
          "Carga completada",
          `Carga completada: ${data.procesados} ingresos registrados.`,
        );
      } else if (data.procesados > 0 && data.rechazados > 0) {
        notify(
          "info",
          "Carga parcial",
          `Se registraron ${data.procesados} ingresos. ${data.rechazados} códigos no se subieron.`,
        );
      } else if (data.procesados === 0 && data.rechazados > 0) {
        notify(
          "error",
          "Sin ingresos registrados",
          "No se registraron ingresos. Revisa los errores del archivo.",
        );
      }

      if (data.procesados > 0) {
        obtenerRacionesSimple();
      }

      if (data.errores?.length > 0) {
        setFallidosModal(data.errores);
        setModalFallidosVisible(true);
      }
    } catch (error) {
      console.error("[RecepcionAlumnos] Error carga masiva ingresos:", error);
      notify(
        "error",
        "Error al procesar",
        "No se pudo procesar el archivo. Intenta nuevamente.",
      );
    } finally {
      setIsProcessingExcel(false);
    }
  };

  /** Carga horarios por tipo de servicio (sin cambios) */
  const fetchHorarios = useCallback(async () => {
    await axios
      .get(`/programacion/obtenerHorarios/${tipoServicio}`)
      .then((res) => {
        setHorarios(res.data);
      })
      .catch(() => notify("error", "Error al obtener horarios"));
  }, [tipoServicio]);

  /** Abre modal de confirmación para iniciar recepción */
  const buscarProgramacion = async () => {
    if (!fecha || !tipoServicio || !area) {
      notify("error", "Faltan datos", "Seleccione fecha, servicio y área");
      return;
    }
    const encontrada = areas.find((a) => a.area === area);
    setAreaSeleccionada(encontrada || null);
    setModalOpen(true);
  };

  /** Confirma e inicia la recepción */
  const confirmarBusqueda = async () => {
    setModalOpen(false);
    const fechaConHora = `${fecha}T00:00:00`;

    try {
      const res = await axios.post("/programacion/buscarProgramacion", {
        fecha_programacion: fechaConHora,
        tipo_servicio: tipoServicio,
      });

      if (res.status !== 200) throw new Error("Programación no encontrada");

      const data = res.data;

      setProgramacion(data);
      setBloquearFormulario(true);
      setProgramacionEncontrada(true);

      await fetchTurnosProgramadosManual(data);
      await fetchHorarios();
      await obtenerRacionesIniciales(data);

      try {
        const resAreas = await axios.get(`/raciones/areas-disponibles/${data}`);
        if (resAreas.data.length > 0) {
          const areasData = resAreas.data;
          setAreas(areasData.map((a: any) => ({ id: a.id, area: a.area })));
          if (areasData.length === 1) {
            setArea(areasData[0].area);
            setAreaSeleccionada(areasData[0]);
          }
          const areaActual = areas.find((a) => a.area === area);
          const tieneRaciones = areasData.some(
            (a: any) => a.id === areaActual?.id,
          );
          if (!tieneRaciones && areaActual) {
            showAreaBloqueadaToast(`Área ${areaActual.area}`);
          }
        }
      } catch {
        /* mantener áreas sin cambios */
      }

      notify(
        "success",
        "Recepción iniciada",
        `${nombreServicio} - ${new Date(fechaConHora).toLocaleDateString("es-PE")}`,
      );
    } catch {
      notify("error", "No se encontró la programación del servicio");
    }
  };

  /** Toggle del checkbox “Hoy” */
  const handleCheckboxChange = () => {
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    setHoyChecked(!hoyChecked);
    setFecha(!hoyChecked ? today.toISOString().split("T")[0] : "");
  };

  /** Primer pull de raciones por área/turno */
  const obtenerRacionesIniciales = useCallback(
    async (idProgramacion: number) => {
      if (!idProgramacion) return;

      const encontrada = areas.find((a) => a.area === area);
      setAreaSeleccionada(encontrada || null);
      if (!encontrada) {
        notify("error", "Área no válida", "Seleccione un área");
        return;
      }

      try {
        const res = await axios.get(
          `/raciones/iniciales?idProgramacion=${idProgramacion}&idArea=${encontrada.id}`,
        );
        if (res.status !== 200) throw new Error(`Error HTTP: ${res.status}`);

        const response = res.data;
        setListaNormalProg(response.listaNormalProg);
        setListaNormalDispon(response.listaNormalDispon);
        setListaNormalRecepcion(response.listaNormalRecepcion ?? []);
        setCantLibreProg(response.cantLibreProg ?? 0);
        setCantLibreDispon(response.cantLibreDispon ?? 0);
        setTotalesRaciones(
          Array.isArray(response.totalesRaciones) && response.totalesRaciones.length >= 2
            ? [response.totalesRaciones[0] ?? 0, response.totalesRaciones[1] ?? 0]
            : [0, 0],
        );
        setTotalesAreas(response.totalesAreas);

        // Cargar pases manuales del servidor para esta área
        try {
          const paseRes = await axios.get(
            `/raciones/pase-manual?idProgramacion=${idProgramacion}&idArea=${encontrada.id}`,
          );
          setPaseManual(paseRes.data.pasesManualles || 0);
        } catch {
          setPaseManual(0); // Si falla, iniciar en 0
        }
      } catch {
        notify("error", "Error al obtener raciones iniciales");
      }
    },
    [area, areas],
  );

  /** Pull ligero de raciones disponibles */
  const obtenerRacionesSimple = useCallback(async () => {
    if (!programacion) return;

    const encontrada = areas.find((a) => a.area === area);
    setAreaSeleccionada(encontrada || null);
    if (!encontrada) {
      notify("error", "Área no válida", "Seleccione un área");
      return;
    }

    try {
      const res = await axios.get(
        `/raciones/simple?idProgramacion=${programacion}&idArea=${encontrada.id}`,
      );
      if (res.status !== 200) throw new Error(`Error HTTP: ${res.status}`);

      const response = res.data;
      setListaNormalDispon(response.listaNormalDispon);
      setCantLibreDispon(response.cantLibreDispon);
    } catch {
      notify("error", "Error al refrescar raciones");
    }
  }, [area, areas, programacion]);

  // Los contadores Especial se actualizan solo vía WS (valores absolutos desde historial_ticket).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const modificarRacionesEspeciales = (_codigoIngreso?: number) => {};

  /** Selección/deselección del “turno límite” visual */
  const handleTurnoClick = (turnoNumero: number) => {
    if (areaSeleccionadaAgotada) return;
    if (turnoLimite === turnoNumero) {
      setTurnoLimite(0);
    } else {
      setTurnoLimite(turnoNumero);
    }
  };

  /** Registro de ingreso de alumno (POST) + actualización de totales */
  const registrarIngreso = useCallback(
    async (currentCode: string) => {
      if (!programacion || !areaSeleccionada) {
        setCodigoAlumno("");
        focusCodigoAlumnoInput();
        return;
      }

      if (areaSeleccionadaAgotada) {
        showAreaBloqueadaToast(`Área ${areaSeleccionada.area}`);
        setCodigoAlumno("");
        focusCodigoAlumnoInput();
        return;
      }

      // Activar bloqueo ANTES del POST. Ref se actualiza síncronamente.
      escaneoBloqueadoRef.current = true;
      setEscaneoBloqueado(true);

      const requestBody = {
        codigoAlumno: currentCode || codigoAlumno,
        idProgramacion: programacion,
        idArea: areaSeleccionada.id,
        permitirDobleteo: permitirDobleteo,
        permitirSinTicket: permitirSinTicket,
        turnoLimite: turnoLimite,
      };

      try {
        const res = await axios.post("/ticket/ingreso", requestBody, {
          timeout: 5000, // 5s: prevenir bloqueo indefinido por red lenta
        });
        const data = res.data;

        setCurrentStudent(data.alumno);
        setMensaje(data.mensaje);

        // Determinar color según código de ingreso
        // 0: Denegado, 1: Primer consumo, 2: Dobleteo, 3: Pase libre, 4: Sin ticket, 5: Tripleteo
        let colorClase = "bg-red-200 text-red-800"; // Default: error
        if (data.codigo_ingreso === 1) {
          colorClase = "bg-green-200 text-green-800"; // Primer consumo: verde
        } else if (data.codigo_ingreso === 2) {
          colorClase = "bg-yellow-200 text-yellow-800"; // Dobleteo: amarillo
        } else if (data.codigo_ingreso === 5) {
          colorClase = "bg-orange-200 text-orange-800"; // Tripleteo: naranja (advertencia)
        } else if (data.codigo_ingreso === 3 || data.codigo_ingreso === 4) {
          colorClase = "bg-green-200 text-green-800"; // Pase libre / Sin ticket: verde
        }
        setColorMensaje(colorClase);

        setTimeout(() => setMensaje(""), 4000);

        // Refrescos ligeros
        obtenerRacionesSimple();
        modificarRacionesEspeciales(data.codigo_ingreso);
      } catch (error: any) {
        if (
          error.code === "ECONNABORTED" ||
          error.message?.includes("timeout")
        ) {
          setMensaje("Tiempo de espera agotado. Intente nuevamente.");
          setColorMensaje("bg-red-200 text-red-800");
          setTimeout(() => setMensaje(""), 4000);
        } else {
          // Extraer el mensaje descriptivo del backend
          // El GlobalExceptionHandler devuelve { message: "..." } en todos los casos
          const data = error?.response?.data;
          let mensajeError = "Error al registrar el ingreso del estudiante";
          if (data?.message) {
            mensajeError = data.message;
          } else if (typeof data === "string" && data.length > 0) {
            mensajeError = data;
          } else if (error?.message) {
            mensajeError = error.message;
          }
          console.log("[RecepcionAlumnos] Error de ingreso:", data);
          setMensaje(mensajeError);
          setColorMensaje("bg-red-200 text-red-800");
          setTimeout(() => setMensaje(""), 5000);
          notify("error", "Ingreso denegado", mensajeError);
        }
      } finally {
        // SIEMPRE liberar el bloqueo, incluso si hubo excepción.
        setCodigoAlumno("");
        escaneoBloqueadoRef.current = false;
        setEscaneoBloqueado(false);
        focusCodigoAlumnoInput();
      }
    },
    [
      areaSeleccionada,
      areaSeleccionadaAgotada,
      codigoAlumno,
      permitirDobleteo,
      permitirSinTicket,
      programacion,
      turnoLimite,
      obtenerRacionesSimple,
      focusCodigoAlumnoInput,
    ],
  );

  return (
    <div className="bg-surface-bg min-h-screen flex flex-col">
      {/* ===== CONFIG BAR ===== */}
      <div className="p-4">
        <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm">
          <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
            <h2 className="text-lg font-bold text-brand-700">
              Ingreso de Alumnos
            </h2>
            <button
              type="button"
              onClick={() => setFiltrosAbiertos((v) => !v)}
              aria-expanded={filtrosAbiertos}
              aria-label={filtrosAbiertos ? "Ocultar filtros" : "Mostrar filtros"}
              className="rounded-lg p-1.5 text-text-secondary transition-colors duration-300 ease-out hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
            >
              <ChevronDown
                className={cn(
                  "h-5 w-5 transition-transform duration-300",
                  filtrosAbiertos && "rotate-180",
                )}
              />
            </button>
          </div>
          <div
            className={cn(
              "overflow-hidden transition-all duration-300 ease-out",
              filtrosAbiertos ? "max-h-[600px] opacity-100" : "max-h-0 opacity-0",
            )}
          >
          <div className="px-6 py-4">
            {/* FILA SUPERIOR */}
            <div className="flex flex-wrap items-end gap-4">
              {/* Fecha */}
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Fecha de programación
                </span>
                <div className="relative w-[200px]">
                  <FieldInput
                    ref={fechaInputRef}
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    disabled={bloquearFormulario || hoyChecked}
                    className="h-11 pl-3 pr-11 pointer-events-none"
                  />
                  <button
                    type="button"
                    aria-label="Abrir calendario"
                    onClick={openDatepicker}
                    disabled={bloquearFormulario || hoyChecked}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-surface-muted p-1.5
                      hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-field-focus
                      disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-5 w-5 text-text-secondary"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Hoy */}
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Hoy
                </span>
                <div className="h-11 flex items-center">
                  <Checkbox
                    checked={hoyChecked}
                    onCheckedChange={handleCheckboxChange}
                    disabled={bloquearFormulario}
                    className="h-5 w-5 border-2 border-text-secondary bg-white
                      data-[state=checked]:bg-action-primary data-[state=checked]:text-white
                      data-[state=checked]:border-action-primary transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Tipo de servicio */}
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Tipo de servicio
                </span>
                <div>
                  {tiposServicio.length > 0 ? (
                    <FieldSelect
                      id="tipoServicio"
                      value={tipoServicio}
                      onChange={(e) => setTipoServicio(e.target.value)}
                      disabled={bloquearFormulario}
                      className="h-11 w-[260px]"
                    >
                      <option value="">Seleccione un Servicio</option>
                      {tiposServicio.map((t) => (
                        <option key={t.id} value={t.id.toString()}>
                          {t.nombre || "Sin nombre"}
                        </option>
                      ))}
                    </FieldSelect>
                  ) : (
                    <p className="text-sm text-text-muted">
                      Cargando tipos de servicio...
                    </p>
                  )}
                </div>
              </div>

              {/* Área */}
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-text-secondary">
                  Área
                </span>
                <div>
                  {areas.length > 0 ? (
                    <FieldSelect
                      id="area"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      disabled={bloquearFormulario}
                      className="h-11 w-[260px]"
                    >
                      <option value="">Seleccione un área</option>
                      {areas.map((a) => (
                        <option key={a.id} value={a.id.toString()}>
                          {a.area || "Sin nombre"}
                        </option>
                      ))}
                    </FieldSelect>
                  ) : (
                    <p className="text-sm text-text-muted">Cargando áreas...</p>
                  )}
                </div>
              </div>

              {/* Botones */}
              <div className="flex items-end gap-3">
                <div>
                  <AppButton
                    variant="search"
                    size="lg"
                    onClick={buscarProgramacion}
                    disabled={bloquearFormulario}
                    className="h-11 cls_btn_recepcion"
                  >
                    Buscar
                  </AppButton>

                  {/* Modal Confirmación */}
                  <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                    <DialogContent className="bg-surface-card rounded-xl shadow-xl border border-surface-border p-0">
                      <div className="px-6 py-4 border-b border-surface-border">
                        <DialogTitle className="text-lg font-semibold text-text-primary">
                          Confirmación
                        </DialogTitle>
                      </div>
                      <div className="px-6 py-4">
                        <p className="text-sm text-text-primary">
                          ¿Desea iniciar la recepción para este servicio?
                        </p>
                      </div>
                      <DialogFooter className="px-6 py-4 border-t border-surface-border flex justify-end gap-3">
                        <AppButton
                          variant="cancel"
                          size="lg"
                          onClick={() => setModalOpen(false)}
                          className="h-11"
                        >
                          Cancelar
                        </AppButton>
                        <AppButton
                          variant="confirm"
                          size="lg"
                          onClick={confirmarBusqueda}
                          className="h-11"
                        >
                          Aceptar
                        </AppButton>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>

                <AppButton
                  variant="refresh"
                  size="lg"
                  onClick={() => {
                    setBloquearFormulario(false);
                    notify("info", "Cabecera editable");
                  }}
                  className="h-11 cls_btn_recepcion"
                >
                  Editar
                </AppButton>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* ======= CONTENIDO PRINCIPAL ======= */}
      {programacionEncontrada && (
        <div className="px-4 mt-4 mb-2">
          <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[220px_minmax(0,420px)_auto] xl:justify-between">
            <div className="flex w-full min-w-0 flex-col gap-4">
              {/* Encabezado */}
              <div className="rounded-xl border border-surface-border bg-surface-card p-4 text-left shadow-sm">
                <h1 className="text-2xl font-bold text-brand-700">
                  COMEDOR UNI
                </h1>
                <div className="mt-2 text-lg font-semibold text-text-primary leading-snug text-left">
                  <div>Servicio:</div>
                  <div
                    className="whitespace-normal break-words leading-tight"
                    title={nombreServicio}
                  >
                    {nombreServicio}
                  </div>
                </div>
                <p className="mt-2 text-sm text-text-secondary">
                  {(() => {
                    const [año, mes, dia] = fecha.split("-");
                    const fechaObj = new Date(
                      Number(año),
                      Number(mes) - 1,
                      Number(dia),
                    );
                    const formateada = fechaObj.toLocaleDateString("es-ES", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    });
                    return (
                      formateada.charAt(0).toUpperCase() + formateada.slice(1)
                    );
                  })()}
                </p>
              </div>
            </div>

            {/* Totalizadores */}
            <div className="min-w-0">
              <div className="mb-4 flex justify-center">
                <div className="w-full max-w-[260px] rounded-xl border border-surface-border bg-surface-card p-4 text-center shadow-sm">
                  <h2 className="mb-2 text-sm font-semibold text-blue-800">
                    Pase Manual
                  </h2>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      onClick={decrementarPaseManual}
                      aria-label="Disminuir"
                      className="rounded-lg bg-red-50 px-3 py-2 text-danger transition-colors hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-danger/30"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fillRule="evenodd"
                          d="M5 10a1 1 0 011-1h8a1 1 0 110 2H6a1 1 0 01-1-1z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                    <span className="w-12 text-center text-2xl font-extrabold text-text-primary">
                      {paseManual}
                    </span>
                    <button
                      onClick={incrementarPaseManual}
                      aria-label="Aumentar"
                      className="rounded-lg bg-green-50 px-3 py-2 text-success transition-colors hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-success/30"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mx-auto w-full max-w-[420px] rounded-xl border border-surface-border bg-surface-card p-4 shadow-sm">
                <h2 className="mb-3 text-center text-sm font-semibold text-blue-800">
                  Raciones por Área
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {totalesAreas
                    .filter((totalArea) => totalArea.total > 0)
                    .map((totalArea, index) => (
                      <div
                        key={index}
                        className="flex min-h-[144px] flex-col rounded-xl bg-orange-100 p-3 text-center shadow-sm"
                      >
                        <h2
                          className="truncate text-base font-bold leading-tight text-text-primary"
                          title={totalArea.nombre}
                        >
                          {totalArea.nombre}
                        </h2>
                        <p className="mt-2 text-4xl font-extrabold text-text-primary leading-tight">
                          {totalArea.consumidas < 0 ? 0 : totalArea.consumidas}
                        </p>
                        <div className="mt-auto grid grid-cols-2 gap-2 pt-3 text-text-secondary">
                          <div className="rounded-lg bg-white/45 px-2 py-2">
                            <p className="text-[11px] font-semibold uppercase leading-none tracking-wide">
                              Faltan
                            </p>
                            <p className="mt-1 text-lg font-bold leading-tight">
                              {totalArea.faltantes}
                            </p>
                          </div>
                          <div className="rounded-lg bg-white/45 px-2 py-2">
                            <p className="text-[11px] font-semibold uppercase leading-none tracking-wide">
                              Total
                            </p>
                            <p className="mt-1 text-lg font-bold leading-tight">
                              {totalArea.total}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-start gap-2 self-start xl:justify-start">
              <div className="bg-surface-card rounded-xl border border-surface-border p-3 shadow-sm text-center w-[132px]">
                <h2 className="text-sm font-semibold text-blue-800 mb-3">
                  Raciones Totales
                </h2>
                <p className="text-xs font-medium text-text-secondary">
                  Raciones
                </p>
                <p className="text-2xl font-extrabold text-text-primary">
                  {totalesRaciones[0] ?? 0}
                </p>
                <p className="text-xs font-medium text-text-secondary mt-2">
                  Consumido
                </p>
                {/* totalesRaciones[1] ya incluye todo: tickets con multiplicidad + pases manuales */}
                <p className="text-2xl font-extrabold text-text-primary">
                  {totalesRaciones[1] ?? 0}
                </p>
                <p className="text-xs font-medium text-text-secondary mt-2">
                  Quedan
                </p>
                {/* Modelo de pool único: total y consumido vienen coherentes del backend.
                    Clamp ≥0 por seguridad (nunca mostrar negativos). */}
                <p className="text-2xl font-extrabold text-brand-700">
                  {Math.max(0, (totalesRaciones[0] ?? 0) - (totalesRaciones[1] ?? 0))}
                </p>
              </div>

              <div className="bg-surface-card rounded-xl border border-surface-border p-3 shadow-sm text-center w-[132px]">
                <h2 className="text-sm font-semibold text-blue-800 mb-3">
                  Especial
                </h2>
                <p className="text-xs font-medium text-text-secondary">
                  Dobleteo
                </p>
                <p className="text-2xl font-extrabold text-text-primary">
                  {racionesDobleteadas}
                </p>
                <p className="text-xs font-medium text-text-secondary mt-2">
                  Tripleteo
                </p>
                <p className="text-2xl font-extrabold text-warning">
                  {racionesTripleteadas}
                </p>
                <p className="text-xs font-medium text-text-secondary mt-2">
                  Opcional
                </p>
                <p className="text-2xl font-extrabold text-text-primary">
                  {racionesSinTicket}
                </p>
              </div>

              <div className="bg-surface-card rounded-xl border border-surface-border p-3 shadow-sm text-center w-[132px]">
                <h2 className="text-sm font-semibold text-blue-800 mb-3">
                  Pase Libre
                </h2>
                <p className="text-xs font-medium text-text-secondary">
                  Raciones
                </p>
                <p className="text-2xl font-extrabold text-text-primary">
                  {cantLibreProg ?? 0}
                </p>
                <p className="text-xs font-medium text-text-secondary mt-2">
                  Consumido
                </p>
                <p className="text-2xl font-extrabold text-text-primary">
                  {Math.max(0, (cantLibreProg ?? 0) - (cantLibreDispon ?? 0))}
                </p>
                <p className="text-xs font-medium text-text-secondary mt-2">
                  Quedan
                </p>
                <p className="text-2xl font-extrabold text-success">
                  {cantLibreDispon ?? 0}
                </p>
              </div>

              {isAdmin && (
                <div className="bg-surface-card rounded-xl border border-surface-border p-3 shadow-sm w-[290px] max-w-full">
                  <h2 className="text-center text-sm font-semibold text-text-primary">
                    Carga masiva de ingresos
                  </h2>
                  <p className="mx-auto mt-1 max-w-[240px] text-center text-[11px] leading-tight text-text-secondary">
                    La carga Excel procesa tickets existentes (normal, dobleteo
                    y tripleteo). Con 'Permitir Opcional' activo, también
                    registra alumnos sin ticket.
                  </p>

                  <div className="mt-3 space-y-2.5">
                    <label
                      className={`flex items-center justify-center rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${
                        recepcionActiva && !isProcessingExcel
                          ? "cursor-pointer bg-blue-700 text-white hover:bg-blue-800"
                          : "cursor-not-allowed bg-surface-muted text-text-muted"
                      }`}
                    >
                      <input
                        type="file"
                        accept=".xlsx,.xls"
                        disabled={!recepcionActiva || isProcessingExcel}
                        onChange={handleExcelFileSelect}
                        className="hidden"
                      />
                      {excelFile
                        ? "Cambiar archivo Excel"
                        : "Seleccionar Excel"}
                    </label>

                    <p className="min-h-[18px] break-all text-xs text-text-secondary">
                      {excelFile
                        ? `Archivo seleccionado: ${excelFile.name}`
                        : "No hay archivo seleccionado."}
                    </p>

                    {!recepcionActiva && (
                      <p className="text-xs text-danger">
                        Inicia una recepción y selecciona un área para habilitar
                        la carga.
                      </p>
                    )}

                    <div className="flex flex-col gap-2">
                      <AppButton
                        variant="confirm"
                        className="w-full"
                        onClick={procesarCargaMasivaIngresos}
                        disabled={!recepcionActiva || !excelFile || isProcessingExcel}
                      >
                        {isProcessingExcel ? "Procesando..." : "Procesar"}
                      </AppButton>
                      <AppButton
                        variant="exportTemplate"
                        className="mx-auto min-w-[180px]"
                        onClick={descargarPlantillaIngresos}
                        disabled={isProcessingExcel}
                      >
                        Descargar plantilla
                      </AppButton>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-[40%_60%] gap-5 items-start mt-4 px-4 pb-6">
        {/* Datos del alumno */}
        {programacionEncontrada && (
          <>
            {mensaje && (
              <div className="col-span-2 mb-4">
                <AlertBanner
                  type={
                    colorMensaje.includes("green")
                      ? "success"
                      : colorMensaje.includes("yellow") ||
                          colorMensaje.includes("orange")
                        ? "warning"
                        : "error"
                  }
                  message={mensaje}
                />
              </div>
            )}
            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm overflow-hidden w-full">
              <div className="px-6 py-4 border-b border-surface-border bg-surface-muted">
                <h2 className="text-lg font-semibold text-text-primary">
                  Datos de Alumnos
                </h2>
              </div>
              <div className="p-6 space-y-3">
                {/* Scanner Código */}
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-text-secondary min-w-[130px]">
                    Scanner Código:
                  </label>
                  <FieldInput
                    id="codigoAlumnoInput"
                    ref={codigoAlumnoRef}
                    type="text"
                    value={codigoAlumno}
                    onChange={handleInputChange}
                    onKeyDown={handleCodigoAlumnoKeyDown}
                    onBlur={handleCodigoAlumnoBlur}
                    disabled={!programacionEncontrada || isProcessingExcel || escaneoBloqueado}
                    autoComplete="off"
                    placeholder={escaneoBloqueado ? "Procesando..." : "Escanear carné..."}
                    className={`text-base font-bold border-2 border-blue-600${escaneoBloqueado ? " bg-gray-100 cursor-not-allowed opacity-60" : ""}`}
                  />
                </div>
                {escaneoBloqueado && (
                  <div className="flex items-center gap-2 text-blue-600 text-sm mt-1">
                    <span className="inline-block w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
                    <span>Procesando escaneo...</span>
                  </div>
                )}

                {/* Nombre y Apellido */}
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-text-secondary min-w-[130px]">
                    Nombre y Apellido:
                  </label>
                  <Input
                    value={currentStudent.fullname}
                    disabled
                    className="disabled:text-text-primary disabled:opacity-100 w-full text-xl font-bold"
                  />
                </div>

                {/* Código y Turno */}
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-text-secondary min-w-[65px]">
                    Código:
                  </label>
                  <Input
                    value={currentStudent.codigo}
                    disabled
                    className="disabled:text-text-primary disabled:opacity-100 w-[70%] ml-16 text-xl font-bold"
                  />
                  <label className="text-sm font-medium text-text-secondary min-w-[50px] text-right">
                    Turno:
                  </label>
                  <Input
                    value={currentStudent.turno}
                    disabled
                    className="disabled:text-text-primary disabled:opacity-100 w-[30%] text-lg font-bold"
                  />
                </div>

                {/* Estado */}
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-text-secondary min-w-[130px]">
                    Estado:
                  </label>
                  <Input
                    value={currentStudent.estado}
                    disabled
                    className={`disabled:opacity-100 w-full text-xl font-bold ${
                      currentStudent.estado?.toLowerCase() === "tripleteado"
                        ? "disabled:text-orange-600 disabled:bg-orange-100 disabled:border-orange-400"
                        : currentStudent.estado?.toLowerCase() === "dobleteado"
                          ? "disabled:text-yellow-700 disabled:bg-yellow-100"
                          : "disabled:text-text-primary"
                    }`}
                  />
                </div>

                {/* Facultad */}
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-text-secondary min-w-[130px]">
                    Facultad:
                  </label>
                  <Input
                    value={currentStudent.facultad}
                    disabled
                    className="disabled:text-text-primary disabled:opacity-100 w-full truncate text-lg font-bold"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* Horarios / Turnos */}
        {programacionEncontrada && (
          <div className="grid grid-cols-5 gap-4 mb-6">
            {turnosProgramados.map((turno, i) => {
              const raciones = listaNormalProg[i] ?? 0;
              const consumido = listaNormalRecepcion[i] ?? 0;
              const turnoNumero = turno.numero;
              // PL original ya incluido en listaNormalProg[0] por el backend; no sumar aquí
              const racionesConPL = raciones;
              const turnoTotalizador = areaSeleccionadaTotales?.turnos.find(
                (t) => t.turnoNumero === turnoNumero,
              );
              const quedan =
                turnoTotalizador?.faltantes ??
                (areaSeleccionadaAgotada
                  ? 0
                  : Math.max(0, racionesConPL - consumido));
              const isHighlighted = turnoNumero <= turnoLimite;
              const turnoBloqueado = areaSeleccionadaAgotada;

              return (
                <div
                  key={i}
                  onClick={() => {
                    if (!turnoBloqueado) handleTurnoClick(turnoNumero);
                  }}
                  className={`cursor-pointer p-3 rounded-xl border shadow-sm transition-colors duration-150
                    ${
                      turnoBloqueado
                        ? "bg-slate-100 border-slate-300 opacity-80 cursor-not-allowed"
                        : isHighlighted
                          ? "bg-brand-50 ring-2 ring-offset-2 ring-brand-700 border-brand-700"
                          : "bg-surface-card border-surface-border hover:bg-surface-hover"
                    }`}
                >
                  <div className="flex justify-between items-center mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold bg-action-secondary text-white">
                        T{turnoNumero}
                      </span>
                      <span className="text-xs font-semibold text-text-primary">
                        {turno.horaInicio} - {turno.horaFin}
                      </span>
                    </div>
                    <Checkbox
                      checked={!turnoBloqueado && isHighlighted}
                      aria-readonly
                    />
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-text-secondary">
                        Raciones:{" "}
                        <span className="font-semibold text-text-primary">
                          {racionesConPL}
                        </span>
                      </p>
                      {turnoBloqueado && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                          Bloqueado
                        </span>
                      )}
                    </div>
                    <hr className="border-surface-border" />
                    <p className="text-text-secondary">
                      Consumido:{" "}
                      <span className="font-semibold text-text-primary">
                        {consumido}
                      </span>
                    </p>
                    <div className="mt-1 flex items-center gap-1">
                      <span className="text-xs text-gray-500">Quedan:</span>
                      <span
                        className={`text-lg font-bold ${
                          quedan === 0
                            ? "text-red-600"
                            : quedan <= 5
                              ? "text-orange-500"
                              : "text-green-600"
                        }`}
                      >
                        {quedan}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="flex space-x-4 my-4 col-span-5 justify-end items-center">
              <button
                type="button"
                onClick={() => {
                  setPermitirDobleteo((v) => !v);
                  focusCodigoAlumnoInput();
                }}
                disabled={!programacionEncontrada || isProcessingExcel}
                className={`w-5 h-5 rounded flex items-center justify-center border-2 transition-colors disabled:opacity-50 ${
                  permitirDobleteo
                    ? "bg-red-800 border-red-800"
                    : "bg-white border-gray-400"
                }`}
              >
                {permitirDobleteo && (
                  <Check className="w-3 h-3 text-white" strokeWidth={3} />
                )}
              </button>
              <Label className="text-sm font-medium text-text-primary">
                Permitir Varios Consumos
              </Label>
              <button
                type="button"
                onClick={() => {
                  setPermitirSinTicket((v) => !v);
                  focusCodigoAlumnoInput();
                }}
                disabled={!programacionEncontrada || isProcessingExcel}
                className={`w-5 h-5 rounded flex items-center justify-center border-2 transition-colors disabled:opacity-50 ${
                  permitirSinTicket
                    ? "bg-red-800 border-red-800"
                    : "bg-white border-gray-400"
                }`}
              >
                {permitirSinTicket && (
                  <Check className="w-3 h-3 text-white" strokeWidth={3} />
                )}
              </button>
              <Label className="text-sm font-medium text-text-primary">
                Permitir Opcional
              </Label>
            </div>
          </div>
        )}
      </div>

      {/* Modal de fallidos tras carga Excel de ingresos */}
      <Dialog open={modalFallidosVisible} onOpenChange={setModalFallidosVisible}>
        <DialogContent className="bg-surface-card rounded-xl shadow-xl border border-surface-border p-0 max-w-lg w-full">
          <div className="px-6 py-4 border-b border-surface-border">
            <DialogTitle className="text-lg font-semibold text-text-primary">
              Códigos no procesados ({fallidosModal.length})
            </DialogTitle>
          </div>
          <div
            className="px-6 py-4 overflow-y-auto"
            style={{ maxHeight: "300px" }}
          >
            {fallidosModal.map((err, i) => (
              <div
                key={i}
                className="py-2 border-b border-surface-border last:border-0 text-sm text-text-primary"
              >
                <span className="font-mono font-semibold">{err.codigo || "—"}</span>
                {" — "}
                <span className="text-text-secondary">{err.motivo}</span>
              </div>
            ))}
          </div>
          <DialogFooter className="px-6 py-4 border-t border-surface-border flex justify-end">
            <AppButton
              variant="cancel"
              size="lg"
              onClick={() => setModalFallidosVisible(false)}
              className="h-11"
            >
              Cerrar
            </AppButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
