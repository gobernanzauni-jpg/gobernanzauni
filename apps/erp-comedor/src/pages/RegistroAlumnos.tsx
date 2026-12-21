import axios from "../api/axiosConfig";
import { useEffect, useRef, useState } from "react";
import { FieldInput } from "@/components/ui/Field";
import { AppButton } from "@/components/ui/AppButton";
import { useNavigate } from "react-router-dom";
import { subscribeProgramacionChannel } from "../utils/realtimeClient";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Calendar } from "@/components/ui/calendar";
import { es } from "date-fns/locale";

const RegistroAlumnos = () => {
  type Student = {
    fullname: string;
    especialidad: string;
    codigo: string;
    estado: string;
    facultad: string;
    imagepath: string;
  };

  type AreaResponse = {
    id: number;
    area: string;
    capacidad: number;
    activo: boolean;
  };

  type AreaDisponible = {
    id: number;
    nombre: string;
  };

  type ServicioResponse = {
    id: number;
    nombre: string;
    nombrePlato: string | null;
  };

  type ServicioDisponible = {
    id: number;
    nombre: string;
  };

  // Tipos para los totalizadores de áreas (WebSocket)
  type TotalizadorTurno = {
    turnoNumero: number;
    consumidas: number;
    faltantes: number;
    total: number;
    disponibles: number;
  };

  type TotalizadorArea = {
    nombre: string;
    consumidas: number;
    faltantes: number;
    total: number;
    turnos: TotalizadorTurno[];
  };

  type TotalizadorWSData = {
    totalesAreas: TotalizadorArea[];
    totalRaciones: number;
    totalDisponible: number;
  };

  type ScopedWebSocketMessage<T> = {
    idProgramacion: number;
    idTipoServicio?: number | null;
    fechaProgramacion?: string | null;
    idArea?: number | null;
    idTurnoProgramado?: number | null;
    tipoEvento: string;
    data: T;
  };

  type TicketWebSocketDataResponse = {
    idProgramacion: number;
    updates: {
      cantidadAreas: number[][];
      turnoAreas: (number | null)[];
    };
    raciones: TotalizadorWSData;
    ultimosTickets: UltimoTicket[];
  };

  const navigate = useNavigate();
  const { toast } = useToast();

  // Helper para notificaciones toast con duración extendida para errores
  const notify = (
    type: "success" | "error" | "info",
    title: string,
    description?: string,
  ) => {
    const baseDuration = 2500;
    const duration = type === "error" ? baseDuration + 2000 : baseDuration;

    toast({
      title,
      description,
      variant: type === "error" ? "destructive" : "default",
      duration,
    });
  };

  const [studentCode, setStudentCode] = useState("");
  const [area, setArea] = useState(1); // Area por ID: 1, 2, 3, etc.
  const [cantidadAreas, setCantidadAreas] = useState<number[][]>([]); // Nueva estructura: [[1,2,3,4,...], [1,2,3,4,....], ...]
  const [fetchCorrect, setFetchCorrect] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [currentStudent, setCurrentStudent] = useState<Student>({
    fullname: "",
    especialidad: "",
    codigo: "",
    estado: "",
    facultad: "",
    imagepath: "",
  });

  //BASE URL
  const baseURL = import.meta.env.VITE_WS_URL;

  const [fecha, setFecha] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [serviciosConProgramacion, setServiciosConProgramacion] = useState<
    Set<number>
  >(new Set());
  const [servicio, setServicio] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [turnoPresente, setTurnoPresente] = useState<(number | null)[]>([]);
  const [turnoAnterior, setTurnoAnterior] = useState<(number | null)[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fallidosModal, setFallidosModal] = useState<string[]>([]);
  const [modalFallidosVisible, setModalFallidosVisible] = useState(false);
  const [turnoSeleccionado, setTurnoSeleccionado] = useState<
    (number | null)[] | null
  >(null);
  type TurnoProgramado = {
    id: number;
    numero: number;
    horaInicio: string;
    horaFin: string;
  };
  const [turnosProgramados, setTurnosProgramados] = useState<TurnoProgramado[]>(
    [],
  );
  const [todasLasAreas, setTodasLasAreas] = useState<AreaDisponible[]>([]);
  const [areasDisponibles, setAreasDisponibles] = useState<AreaDisponible[]>(
    [],
  );
  const [serviciosDisponibles, setServiciosDisponibles] = useState<
    ServicioDisponible[]
  >([]);
  const [showServiceNotProgrammedPopup, setShowServiceNotProgrammedPopup] =
    useState(false);
  const [ingresoAutomatico, setIngresoAutomatico] = useState(false);
  const [ultimoTicketId, setUltimoTicketId] = useState<number | null>(null);

  type UltimoTicket = {
    ticketId: number;
    codAlumno: string;
    nombreCompleto: string;
    area: string;
    turno: number;
    horaRegistro: string;
  };

  // Estado para totalizadores de áreas (datos de consumidas/faltantes/total)
  const [totalesAreas, setTotalesAreas] = useState<TotalizadorArea[]>([]);
  const [totalDisponible, setTotalDisponible] = useState<number | null>(null);
  const [ultimosTickets, setUltimosTickets] = useState<UltimoTicket[]>([]);
  const [idProgramacionActual, setIdProgramacionActual] = useState<number | null>(
    null,
  );

  // Estado temporal del selector de turno (UI visual, cambia al hacer clic en los botones)
  const [turnoTemporal, setTurnoTemporal] = useState<(number | null)[] | null>(
    null,
  );

  const setTurnoUnArea = (turno: number) => {
    // Solo actualiza el estado temporal (visual), NO el estado activo
    setTurnoTemporal((prev) => {
      if (!prev) {
        // Inicializar basado en areasDisponibles si todavía no existe
        const inicial = Array(areasDisponibles.length).fill(null) as (
          | number
          | null
        )[];
        inicial[area - 1] = turno;
        return inicial;
      }
      const next = [...prev];
      next[area - 1] = turno;
      return next;
    });
  };

  const handleModoAutomatico = () => {
    // Resetea el turno temporal Y el activo para el área actual a automático
    setTurnoTemporal((prev) => {
      if (!prev) return prev;
      const next = [...prev];
      next[area - 1] = null;
      return next;
    });
    setTurnoSeleccionado((prev) => {
      if (!prev) return prev;
      const next = [...prev];
      next[area - 1] = null;
      return next;
    });
  };

  // Función para obtener las raciones de un turno específico en un área
  const obtenerRacionesTurno = (areaIndex: number, turno: number): number => {
    if (
      !cantidadAreas[areaIndex] ||
      turno < 1 ||
      turno > cantidadAreas[areaIndex].length
    ) {
      return 0;
    }
    return cantidadAreas[areaIndex][turno - 1]; // turno - 1 porque el array empieza en 0
  };

  const servicioLogica = async (currentCode: string) => {
    try {
      const response = await axios.post(`/ticket/procesar`, {
        codigo: currentCode,
        area: area,
        servicioId: servicio,
        turnoVal: turnoSeleccionado ? turnoSeleccionado[area - 1] : null,
        ingresoAutomatico: ingresoAutomatico,
        fecha: fecha,
      });

      setCurrentStudent(response.data);
      setUltimoTicketId(response.data.ticketId ?? null);
      const nombreArea =
        areasDisponibles.find((a) => a.id === area)?.nombre || `Area ${area}`;
      setFetchCorrect(2);
      setErrorMessage(`Estudiante registrado correctamente en ${nombreArea}`);
      setTimeout(() => {
        setFetchCorrect(0);
        setErrorMessage("");
      }, 2500);
      return true;
    } catch (error: any) {
      const data = error.response?.data;

      let message = "Error en la solicitud";
      if (data?.error && data?.motivo) {
        message = `${data.error}. Motivo: ${data.motivo}`;
      } else if (typeof data === "string") {
        message = data;
      } else if (data?.message) {
        message = data.message;
      } else if (error.message) {
        message = error.message;
      }

      setFetchCorrect(1);
      setErrorMessage(message);
      // Toast adicional para errores con duración extendida
      notify("error", "Error de inscripción", message);

      setTimeout(() => {
        setFetchCorrect(0);
        setErrorMessage("");
      }, 5000);
      return false;
    }
  };

  const deshacerInscripcion = async () => {
    if (!ultimoTicketId) return;
    try {
      await axios.delete(`/ticket/deshacer/${ultimoTicketId}`);
      setUltimoTicketId(null);
      setCurrentStudent({
        fullname: "",
        especialidad: "",
        codigo: "",
        estado: "",
        facultad: "",
        imagepath: "",
      });
      setFetchCorrect(2);
      setErrorMessage("Última inscripción deshecha correctamente");
      setTimeout(() => {
        setFetchCorrect(0);
        setErrorMessage("");
      }, 2500);
    } catch (error: any) {
      const msg =
        typeof error.response?.data === "string"
          ? error.response.data
          : "Error al deshacer inscripción";
      setFetchCorrect(1);
      setErrorMessage(msg);
      // Toast con duración extendida para errores
      notify("error", "Error", msg);
      setTimeout(() => {
        setFetchCorrect(0);
        setErrorMessage("");
      }, 5000);
    }
  };

  useEffect(() => {
    if (!idProgramacionActual) {
      return;
    }

    return subscribeProgramacionChannel<
      ScopedWebSocketMessage<{
        cantidadAreas: number[][];
        turnoAreas: (number | null)[];
      }>,
      ScopedWebSocketMessage<TotalizadorWSData>,
      ScopedWebSocketMessage<UltimoTicket[]>
    >(idProgramacionActual, {
      onUpdates: (scopedMessage) => {
        if (
          Number(scopedMessage.idProgramacion) !== Number(idProgramacionActual)
        ) {
          return;
        }

        const body = scopedMessage.data;
        setCantidadAreas(body.cantidadAreas);
        setTurnoPresente(body.turnoAreas);
      },
      onRaciones: (scopedMessage) => {
        if (
          Number(scopedMessage.idProgramacion) !== Number(idProgramacionActual)
        ) {
          return;
        }

        const body = scopedMessage.data;
        setTotalesAreas(body.totalesAreas);
        setTotalDisponible(body.totalDisponible ?? null);
      },
      onUltimosTickets: (scopedMessage) => {
        if (
          Number(scopedMessage.idProgramacion) !== Number(idProgramacionActual)
        ) {
          return;
        }

        const body = scopedMessage.data;
        setUltimosTickets(body);
      },
    });
  }, [idProgramacionActual]);

  useEffect(() => {
    setIdProgramacionActual(null);
  }, [fecha]);

  // Actualizar automáticamente los turnos cuando cambien las raciones y el modo sea automático
  useEffect(() => {
    if (
      cantidadAreas.length > 0 &&
      turnoSeleccionado &&
      areasDisponibles.length > 0
    ) {
      // Sincronizar turnoTemporal con turnoSeleccionado cuando cambia el área disponible
      setTurnoTemporal((prev) => {
        if (!prev) return turnoSeleccionado.map(() => null);
        return prev;
      });
    }
  }, [cantidadAreas]);

  useEffect(() => {
    if (turnoAnterior.length === 0) {
      setTurnoAnterior([...turnoPresente]);
      return;
    }

    turnoPresente.forEach((turnoActual, idx) => {
      const anterior = turnoAnterior[idx];

      if (anterior !== null && turnoActual !== null && turnoActual > anterior) {
        notify(
          "info",
          "Cambio de turno",
          `Área ${idx + 1}: el turno T${anterior} finalizó. Ahora corresponde el turno T${turnoActual}.`,
        );
      }
    });

    setTurnoAnterior([...turnoPresente]);
  }, [turnoPresente]);

  useEffect(() => {
    const areaIndex = areasDisponibles.findIndex((a) => a.id === area);
    if (areaIndex < 0 || !totalesAreas[areaIndex] || !cantidadAreas[areaIndex])
      return;
    const raciones = cantidadAreas[areaIndex];
    const turnoActual = turnoPresente[areaIndex];
    const totalizadorArea = totalesAreas[areaIndex];
    const turnoActivoParaArea =
      turnoSeleccionado?.[areaIndex] ?? null ?? turnoActual ?? 1;
    const turnoData = totalizadorArea?.turnos?.find(
      (t) => t.turnoNumero === turnoActivoParaArea,
    );
    const turnoTotal = turnoData?.total ?? 0;
    const disponibles = turnoData?.disponibles ?? 0;
    const llena =
      turnoActual === raciones.length + 1 ||
      (turnoTotal > 0 && disponibles === 0);
    if (llena) {
      const areaNombre = areasDisponibles[areaIndex]?.nombre || `Area ${area}`;
      notify(
        "info",
        "Área bloqueada",
        `${areaNombre} no tiene raciones disponibles para este servicio. Selecciona otra área.`,
      );
    }
  }, [totalesAreas, turnoPresente, area, cantidadAreas]);

  const cargarServiciosPorFecha = async (fechaStr: string) => {
    try {
      const res = await axios.get<number[]>(
        `/programacion/servicios-por-fecha?fecha=${fechaStr}`,
      );
      setServiciosConProgramacion(new Set(res.data));
    } catch {
      setServiciosConProgramacion(new Set());
    }
  };

  useEffect(() => {
    cargarServiciosPorFecha(fecha);
  }, [fecha]);

  // Cargar las Areas disponibles
  useEffect(() => {
    async function fetchInitialData() {
      try {
        const [areasRes, serviciosRes] = await Promise.all([
          axios.get<AreaResponse[]>(`/area/activos`),
          axios.get<ServicioResponse[]>(`/tipo_servicio/obtener`),
        ]);

        const areasFiltradas = areasRes.data
          .filter((a) => a.area !== "Libre")
          .map((a) => ({ id: a.id, nombre: `Area ${a.area}` }));
        setTodasLasAreas(areasFiltradas);
        setAreasDisponibles(areasFiltradas);
        // Inicializar turnoSeleccionado y turnoTemporal según las áreas disponibles
        if (areasFiltradas.length > 0) {
          setArea(areasFiltradas[0].id);
          setTurnoSeleccionado(Array(areasFiltradas.length).fill(null));
          setTurnoTemporal(Array(areasFiltradas.length).fill(null));
        }

        const serviciosFiltrados = serviciosRes.data
          .sort((a, b) => a.id - b.id)
          .map((s) => ({ id: s.id, nombre: s.nombre }));
        setServiciosDisponibles(serviciosFiltrados);
      } catch (error) {
        console.error("Error al cargar datos iniciales:", error);
      }
    }
    fetchInitialData();
  }, []);

  // Cargar los Servicios disponibles
  useEffect(() => {
    async function fetchServicios() {
      try {
        const response = await axios.get<ServicioResponse[]>(
          `/tipo_servicio/obtener`,
        );
        const serviciosFiltrados: ServicioDisponible[] = response.data
          .sort((a, b) => a.id - b.id)
          .map((servicio) => ({
            id: servicio.id,
            nombre: servicio.nombre,
          }));
        setServiciosDisponibles(serviciosFiltrados);
        if (
          serviciosFiltrados.length > 0 &&
          servicio > 0 &&
          !serviciosFiltrados.some((s) => s.id === servicio)
        ) {
          setServicio(0);
        }
      } catch (error) {
        console.error("Error al cargar servicios:", error);
      }
    }
    fetchServicios();
  }, []);

  // Lector del código de alumno
  useEffect(() => {
    // 1. Manejar el código corto de 7 caracteres (ej: 221105D)
    if (studentCode.length === 7) {
      const lastCharIsLetter = /[a-zA-Z]$/.test(studentCode);

      if (lastCharIsLetter) {
        const processedCode = studentCode.toUpperCase();
        const shortRegex = /^\d{6}[A-Z]$/;

        if (shortRegex.test(processedCode)) {
          // El formato corto es válido, lo completamos
          const fullCode = "20" + processedCode;
          setStudentCode(""); // Limpiar input

          servicioLogica(fullCode);
        } else {
          showInvalidCodeError("Formato de código corto inválido.");
        }
      }
    }

    // 2. Manejar códigos de 9 caracteres (regulares o de intercambio)
    else if (studentCode.length === 9) {
      const processedCode = studentCode.toUpperCase();

      // Regex para códigos regulares (ej: COD-EJEMPLO)
      const finalRegex = /^\d{8}[A-Z]$/;
      // NUEVO: Regex para códigos de intercambio (ej: II2025112)
      const exchangeRegex = /^II\d{7}$/;

      // Comprueba si el código coincide con CUALQUIERA de los dos formatos
      if (finalRegex.test(processedCode) || exchangeRegex.test(processedCode)) {
        setStudentCode(""); // Limpiar input

        servicioLogica(processedCode);
      } else {
        // El formato de 9 caracteres no es válido para ninguno de los dos tipos
        showInvalidCodeError("El código de 9 caracteres no es válido.");
      }
    }
  }, [studentCode]);

  // Opcional: Puedes crear una función helper para no repetir el código de error.
  const showInvalidCodeError = (message: string) => {
    setFetchCorrect(1);
    setErrorMessage(message);
    // Toast con duración extendida para errores
    notify("error", "Código inválido", message);
    setTimeout(() => {
      setFetchCorrect(0);
      setErrorMessage("");
      setStudentCode("");
    }, 5000);
  };

  // Carga los TurnoProgramado reales para el servicio en la fecha seleccionada.
  // Si no hay programación para esa fecha, cae al fallback de turnos plantilla.
  const cargarTurnosProgramados = async (
    servicioValue: number,
    fechaStr: string,
  ) => {
    try {
      const res = await axios.get<TurnoProgramado[]>(
        `/turno/por-programacion?idTipoServicio=${servicioValue}&fecha=${fechaStr}`,
      );
      if (res.data && res.data.length > 0) {
        setTurnosProgramados(res.data.sort((a, b) => a.numero - b.numero));
        return true;
      }
    } catch {
      // fallthrough to plantilla
    }
    // Fallback: turnos plantilla (para cuando no hay programación aún)
    try {
      const res = await axios.get<TurnoProgramado[]>(
        `/turno/por_servicio/${servicioValue}`,
      );
      setTurnosProgramados(res.data.sort((a, b) => a.numero - b.numero));
      return true;
    } catch {
      return false;
    }
  };

  const handleServiceChange = async (value: string) => {
    const servicioValue = parseInt(value, 10);
    setServicio(servicioValue);
    setUltimosTickets([]);
    setIdProgramacionActual(null);

    let turnosObtenidos = false;

    try {
      turnosObtenidos = await cargarTurnosProgramados(servicioValue, fecha);
      if (!turnosObtenidos) throw new Error("sin turnos");
      if (areasDisponibles.length > 0) {
        setTurnoSeleccionado(Array(areasDisponibles.length).fill(null));
        setTurnoTemporal(Array(areasDisponibles.length).fill(null));
      }
    } catch (error) {
      console.error("Error al obtener la cantidad de turnos:", error);
      setFetchCorrect(1);
      setErrorMessage(
        "Error al obtener la cantidad de turnos - Servicio no configurado",
      );
      setTimeout(() => {
        setFetchCorrect(0);
        setErrorMessage("");
      }, 3000);
      // Mostrar popup ya que el servicio no está configurado
      setShowServiceNotProgrammedPopup(true);
      return; // Salir temprano si no se pueden obtener los turnos
    }

    // Solo intentar actualizar datos si se obtuvieron los turnos exitosamente
    if (turnosObtenidos) {
      try {
        const wsDataRes = await axios.get<TicketWebSocketDataResponse>(
          `/ticket/websocket-data/${servicioValue}?fecha=${fecha}`,
        );
        const wsData = wsDataRes.data;
        setIdProgramacionActual(wsData.idProgramacion);
        setCantidadAreas(wsData.updates?.cantidadAreas ?? []);
        setTurnoPresente(wsData.updates?.turnoAreas ?? []);
        setTotalesAreas(wsData.raciones?.totalesAreas ?? []);
        setTotalDisponible(wsData.raciones?.totalDisponible ?? null);
        setUltimosTickets(wsData.ultimosTickets ?? []);
        setFetchCorrect(2);
        setErrorMessage("Datos actualizados correctamente");
        setTimeout(() => {
          setFetchCorrect(0);
          setErrorMessage("");
        }, 2500);
        try {
          const resProg = await axios.post("/programacion/buscarProgramacion", {
            fecha_programacion: `${fecha}T00:00:00`,
            tipo_servicio: String(servicioValue),
          });
          const resAreas = await axios.get(
            `/raciones/areas-disponibles/${resProg.data}`,
          );
          if (resAreas.data.length > 0) {
            const filtradas = resAreas.data
              .filter((a: any) => a.area !== "Libre")
              .map((a: any) => ({ id: a.id, nombre: `Area ${a.area}` }));
            if (filtradas.length > 0) {
              setAreasDisponibles(filtradas);
              setTurnoSeleccionado(Array(filtradas.length).fill(null));
              setTurnoTemporal(Array(filtradas.length).fill(null));
              if (!filtradas.some((a) => a.id === area)) {
                setArea(filtradas[0].id);
              }
            }
          }
        } catch {
          /* mantener áreas sin cambios */
        }
      } catch (updateError) {
        console.error("Error al actualizar datos del servicio:", updateError);
        // Mostrar popup de que el servicio no está programado
        setShowServiceNotProgrammedPopup(true);
      }

    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (fetchCorrect !== 0) {
      setFetchCorrect(0);
      setErrorMessage("");
    }
    setStudentCode(event.target.value.toUpperCase());
  };

  const { role } = useAuth();
  const isAdmin = role === "ADMINISTRADOR";
  const handleUpload = async (file: File) => {
    if (area <= 0) {
      throw new Error("Selecciona un área para cargar el Excel.");
    }

    const data = new FormData();
    data.append("file", file);
    data.append("servicioId", servicio.toString());
    data.append("fecha", fecha);
    data.append("areaId", area.toString());

    const response = await axios.post("/ticket/cargar_tickets_excel", data);
    return response.data as { ticketsCreados: number; errores: string[] };
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setSelectedFile(file || null);
  };

  const handleFileUpload = async () => {
    if (!selectedFile || servicio <= 0) {
      toast({
        title: "Selecciona un archivo y un servicio válido",
        variant: "destructive",
      });
      return;
    }

    if (area <= 0) {
      toast({
        title: "Selecciona un área para cargar el Excel.",
        variant: "destructive",
      });
      return;
    }

    if (selectedFile && servicio > 0) {
      try {
        const result = await handleUpload(selectedFile);
        setSelectedFile(null);
        setShowModal(false);
        const hayErrores =
          Array.isArray(result?.errores) && result.errores.length > 0;
        if (hayErrores) {
          toast({
            title: `Carga parcial: ${result.ticketsCreados} creados, ${result.errores.length} fallaron`,
            description: result.errores.slice(0, 3).join(" | "),
            variant: "destructive",
          });
        } else {
          toast({
            title: `${result.ticketsCreados} tickets creados correctamente`,
          });
        }

        if (hayErrores) {
          setFallidosModal(result.errores);
          setModalFallidosVisible(true);
        }
      } catch (error) {
        console.error("Error al cargar archivo:", error);
        const message =
          axios.isAxiosError(error) &&
          typeof error.response?.data?.message === "string"
            ? error.response.data.message
            : error instanceof Error
              ? error.message
              : "Error al cargar el archivo";
        toast({ title: message, variant: "destructive" });
      }
    } else {
      toast({
        title: "Selecciona un archivo y un servicio válido",
        variant: "destructive",
      });
    }
  };

  const downloadExcel = async () => {
    try {
      const servicioSeleccionado = serviciosDisponibles.find(
        (s) => s.id === servicio,
      );
      const tipoServicio = servicioSeleccionado
        ? servicioSeleccionado.nombre.toLowerCase()
        : "servicio";

      const response = await axios.get(
        `/ticket/descargar_plantilla_registro?tipoServicio=${tipoServicio}`,
        {
          responseType: "blob", // Importante para descargar archivos
        },
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement("a");
      a.href = url;
      const hoy = new Date().toISOString().split("T")[0];
      const nombreServicio =
        serviciosDisponibles.find((s) => s.id === servicio)?.nombre ||
        "Servicio";
      a.download = `${nombreServicio}_${hoy}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setShowModal(false);
    } catch (error) {
      console.error("Error:", error);
      alert("Error al descargar el archivo");
    }
  };
  // Botón Actualizar Datos: primero confirma el turnoTemporal como activo, luego llama la API
  const handleUpdateData = async () => {
    if (servicio > 0) {
      setIdProgramacionActual(null);
      // Commit: el turno temporal se convierte en el turno activo real
      if (turnoTemporal) {
        setTurnoSeleccionado([...turnoTemporal]);
      }
      // Refrescar TurnoProgramado para reflejar cambios de horario
      await cargarTurnosProgramados(servicio, fecha);
      try {
        const wsDataRes = await axios.get<TicketWebSocketDataResponse>(
          `/ticket/websocket-data/${servicio}?fecha=${fecha}`,
        );
        const wsData = wsDataRes.data;
        setIdProgramacionActual(wsData.idProgramacion);
        setCantidadAreas(wsData.updates?.cantidadAreas ?? []);
        setTurnoPresente(wsData.updates?.turnoAreas ?? []);
        setTotalesAreas(wsData.raciones?.totalesAreas ?? []);
        setTotalDisponible(wsData.raciones?.totalDisponible ?? null);
        setUltimosTickets(wsData.ultimosTickets ?? []);
        setFetchCorrect(2);
        setErrorMessage("Datos actualizados correctamente");
        setTimeout(() => {
          setFetchCorrect(0);
          setErrorMessage("");
        }, 2500);
        try {
          const resProg = await axios.post("/programacion/buscarProgramacion", {
            fecha_programacion: `${fecha}T00:00:00`,
            tipo_servicio: String(servicio),
          });
          const resAreas = await axios.get(
            `/raciones/areas-disponibles/${resProg.data}`,
          );
          if (resAreas.data.length > 0) {
            const filtradas = resAreas.data
              .filter((a: any) => a.area !== "Libre")
              .map((a: any) => ({ id: a.id, nombre: `Area ${a.area}` }));
            if (filtradas.length > 0) {
              setAreasDisponibles(filtradas);
              setTurnoSeleccionado(Array(filtradas.length).fill(null));
              setTurnoTemporal(Array(filtradas.length).fill(null));
              if (!filtradas.some((a) => a.id === area)) {
                setArea(filtradas[0].id);
              }
            }
          }
        } catch {
          /* mantener áreas sin cambios */
        }
      } catch (error) {
        console.error("Error al actualizar datos:", error);
        setFetchCorrect(1);
        setErrorMessage("Error al actualizar datos");
        setTimeout(() => {
          setFetchCorrect(0);
          setErrorMessage("");
        }, 2500);
      }
    } else {
      setFetchCorrect(1);
      setErrorMessage("Debe seleccionar un servicio primero");
      setTimeout(() => {
        setFetchCorrect(0);
        setErrorMessage("");
      }, 2000);
    }
  };

  return (
    <div className="p-6 flex flex-col gap-4 bg-surface-bg">
      <div className="grid grid-cols-[1fr_auto] gap-4 items-start">
        <div className="relative justify-center flex flex-col gap-5 mx-2">
          {/* Encabezado de área y servicio */}
          <div className="flex gap-4 items-center justify-between w-full">
            <div>
              <span className="font-bold text-3xl text-brand-700">
                {areasDisponibles.find((a) => a.id === area)?.nombre ||
                  `Area ${area}`}{" "}
                {serviciosDisponibles.find((s) => s.id === servicio)?.nombre ||
                  "Ninguno"}
              </span>
              <h1 className="text-2xl font-bold text-brand-700">
                Inscripción de Estudiantes
              </h1>
              <p className="text-sm text-text-secondary">
                Turno:{" "}
                {turnoSeleccionado && turnoSeleccionado[area - 1] !== null
                  ? `Fijo - Turno ${turnoSeleccionado[area - 1]}`
                  : "Automático"}
              </p>
            </div>

            {/* Cards de área con contadores */}
            <div className="flex flex-col items-center gap-2 shrink-0 min-w-[260px]">
              <div className="flex items-center gap-2 flex-wrap justify-center w-full">
                {cantidadAreas.map((raciones, areaIndex) => {
                  // ID real del área: areasDisponibles y cantidadAreas son arrays
                  // paralelos con el mismo orden, indexados por posición, no por ID.
                  const areaInfo = areasDisponibles[areaIndex];
                  const areaId = areaInfo?.id ?? areaIndex + 1;
                  const turnoActual = turnoPresente[areaIndex];

                  const turnoActivoParaArea =
                    turnoSeleccionado?.[areaIndex] ?? null ?? turnoActual ?? 1;

                  const totalizadorArea = totalesAreas[areaIndex];
                  const dataLoaded = totalizadorArea !== undefined;

                  const turnoData = totalizadorArea?.turnos?.find(
                    (t) => t.turnoNumero === turnoActivoParaArea,
                  );
                  const turnoTotal = turnoData?.total ?? 0;
                  const disponibles = turnoData?.disponibles ?? 0;

                  const areaTotal = totalizadorArea?.total ?? 0;
                  const faltan = totalizadorArea?.faltantes ?? 0;

                  const colores = [
                    "bg-red-800",
                    "bg-yellow-800",
                    "bg-blue-800",
                    "bg-green-800",
                    "bg-purple-800",
                    "bg-pink-800",
                    "bg-indigo-800",
                  ];
                  const colorArea = colores[areaIndex % colores.length];

                  const areaLlena =
                    turnoActual === raciones.length + 1 ||
                    (dataLoaded && turnoTotal > 0 && disponibles === 0);

                  return (
                    <div
                      key={areaId}
                      className="flex flex-col min-w-[120px] rounded-xl overflow-hidden shadow-sm"
                    >
                      {!areaLlena ? (
                        <>
                          <span
                            className={`font-bold text-xs text-center text-white ${colorArea} px-2 py-1`}
                          >
                            TURNO{" "}
                            {turnoSeleccionado &&
                            turnoSeleccionado[areaIndex] !== null
                              ? turnoSeleccionado[areaIndex]
                              : turnoActual}
                          </span>
                          <span
                            className={`px-3 py-2 block select-none text-white text-center ${colorArea}`}
                          >
                            <p className="text-base font-bold">
                              {areaInfo?.nombre || `Area ${areaId}`}
                            </p>
                            <strong className="text-4xl font-extrabold leading-tight block">
                              {disponibles}
                            </strong>
                            <p className="text-xs opacity-90">raciones</p>
                            <div className="flex gap-3 mt-0.5 justify-center">
                              <span className="text-base font-bold text-white">
                                Faltan: {faltan}
                              </span>
                              <span className="text-base font-bold text-white">
                                | Total: {areaTotal}
                              </span>
                            </div>
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="font-bold text-xs text-center text-white bg-gray-700 px-2 py-1">
                            LLENO
                          </span>
                          <span className="px-3 py-2 block select-none text-white text-center bg-gray-700">
                            <p className="text-xs font-medium">
                              {areaInfo?.nombre || `Area ${areaId}`}
                            </p>
                            <strong className="text-base font-bold block">
                              Área cerrada
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {servicio > 0 && totalesAreas.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap justify-center w-full mt-2">
                  {totalesAreas.map((areaData, idx) => {
                    const disponiblesArea = areaData.turnos.reduce(
                      (sum, t) => sum + t.disponibles,
                      0,
                    );
                    return (
                      <div
                        key={idx}
                        className="bg-info text-white px-6 py-4 rounded-xl min-w-[120px] text-center shadow-sm"
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide">
                          Total disponible
                        </p>
                        <p className="text-2xl font-extrabold">
                          {disponiblesArea} raciones
                        </p>
                        <p className="text-xs font-medium opacity-80">
                          (incl. PL)
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Toggle Ingreso Automático */}
          <div className="flex items-center justify-between w-1/2 p-3 bg-surface-card rounded-xl border border-surface-border shadow-sm">
            <span className="text-sm font-medium text-text-primary">
              Ingreso Automático —{" "}
              {ingresoAutomatico ? "Activado" : "Desactivado"}
            </span>
            <button
              onClick={() => setIngresoAutomatico(!ingresoAutomatico)}
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors duration-150 ${
                ingresoAutomatico ? "bg-action-secondary" : "bg-gray-300"
              }`}
            >
              <span
                className={`inline-block h-2 w-2 transform rounded-full bg-white transition-transform duration-150 ${
                  ingresoAutomatico ? "translate-x-4" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Input código alumno */}
          <div className="space-y-1.5 w-1/2">
            <label className="text-sm font-medium text-text-primary">
              Código del Estudiante
            </label>
            <FieldInput
              id="inputCode"
              type="text"
              value={studentCode}
              onChange={handleChange}
              className="border-2 border-blue-600"
            />
          </div>

          {/* Botones y alertas */}
          <div className="flex flex-col items-start gap-3">
            <div className="flex gap-2 items-center flex-wrap">
              <AppButton variant="primary" size="lg" onClick={() => setShowModal(true)}>
                Desplegar Opciones
              </AppButton>
              {ultimoTicketId && (
                <AppButton variant="destructive" size="lg" onClick={deshacerInscripcion}>
                  ↩ Deshacer Último Ingreso
                </AppButton>
              )}
            </div>
            {fetchCorrect === 1 && (
              <div className="w-full">
                <AlertBanner type="error" message={errorMessage} />
              </div>
            )}
            {fetchCorrect === 2 && (
              <div className="w-full">
                <AlertBanner type="success" message={errorMessage} />
              </div>
            )}
          </div>

          {/* Datos de Estudiantes */}
          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm overflow-hidden mt-2">
            <div className="px-6 py-4 border-b border-surface-border bg-surface-muted">
              <h2 className="text-lg font-semibold text-text-primary">
                Datos de Estudiantes
              </h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div className="col-span-2 space-y-1.5">
                  <label className="text-sm font-medium text-text-secondary">
                    Nombre y Apellido
                  </label>
                  <FieldInput
                    value={currentStudent.fullname}
                    disabled
                    className="h-10 text-xl font-bold disabled:opacity-100 disabled:text-text-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-text-secondary">
                    Especialidad
                  </label>
                  <FieldInput
                    value={currentStudent.especialidad}
                    disabled
                    className="h-10 truncate text-lg font-bold disabled:opacity-100 disabled:text-text-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-text-secondary">
                    Facultad
                  </label>
                  <FieldInput
                    value={currentStudent.facultad}
                    disabled
                    className="h-10 truncate text-lg font-bold disabled:opacity-100 disabled:text-text-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-text-secondary">
                    Código
                  </label>
                  <FieldInput
                    value={currentStudent.codigo}
                    disabled
                    className="h-10 text-xl font-bold disabled:opacity-100 disabled:text-text-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-text-secondary">
                    Estado
                  </label>
                  <FieldInput
                    value={currentStudent.estado}
                    disabled
                    className="h-10 text-xl font-bold disabled:opacity-100 disabled:text-text-primary"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Modal Opciones */}
          {showModal && (
            <div className="fixed inset-0 flex items-center z-20 justify-center bg-black/40 backdrop-blur-sm">
              <div className="bg-surface-card rounded-xl shadow-xl z-50 max-w-md w-full animate-in fade-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-surface-border">
                  <h2 className="text-lg font-semibold text-text-primary">
                    Opciones
                  </h2>
                </div>
                <div className="p-6 space-y-3">
                  <AppButton
                    variant="primary"
                    className="w-full"
                    onClick={() => {
                      setShowServiceModal(true);
                      setShowModal(false);
                    }}
                  >
                    Seleccionar Área y Servicio
                  </AppButton>
                  {isAdmin && (
                    <AppButton
                      variant="navigate"
                      className="w-full"
                      onClick={() => navigate("/registrar-alumno")}
                    >
                      Registrar Estudiante
                    </AppButton>
                  )}
                  <AppButton variant="exportExcel" className="w-full" onClick={downloadExcel}>
                    Descargar Excel
                  </AppButton>
                  <div className="border-t border-surface-border pt-4 space-y-3">
                    <h3 className="text-sm font-semibold text-text-primary">
                      Cargar Excel
                    </h3>
                    <p className="text-xs text-text-secondary">
                      La carga se realizará solo en el área seleccionada.
                    </p>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={handleFileSelect}
                      className="block w-full text-sm text-text-secondary
                        file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0
                        file:text-sm file:font-semibold file:bg-surface-muted file:text-text-primary
                        hover:file:bg-surface-hover"
                    />
                    {selectedFile && (
                      <p className="text-sm text-text-secondary">
                        Archivo seleccionado: {selectedFile.name}
                      </p>
                    )}
                    <AppButton
                      variant="confirm"
                      className="w-full"
                      onClick={handleFileUpload}
                      disabled={!selectedFile || servicio === 0 || area <= 0}
                    >
                      Cargar Excel
                    </AppButton>
                    {(servicio === 0 || area <= 0) && (
                      <p className="text-xs text-danger">
                        Primero selecciona un área y servicio
                      </p>
                    )}
                  </div>
                </div>
                <div className="px-6 py-4 border-t border-surface-border">
                  <AppButton variant="cancel" className="w-full" onClick={() => setShowModal(false)}>
                    Cerrar
                  </AppButton>
                </div>
              </div>
            </div>
          )}

          {/* Modal Seleccionar Área y Servicio */}
          {showServiceModal && (
            <div className="fixed inset-0 flex items-center z-20 justify-center bg-black/40 backdrop-blur-sm">
              <div className="bg-surface-card rounded-xl shadow-xl z-50 min-w-[380px] animate-in fade-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-surface-border">
                  <h2 className="text-lg font-semibold text-text-primary">
                    Seleccionar Área y Servicio
                  </h2>
                </div>
                <div className="p-4 space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium text-text-primary">
                      Fecha:
                    </p>
                    <div className="flex gap-3 items-start flex-wrap">
                      <FieldInput
                        type="date"
                        value={fecha}
                        onChange={(e) => {
                          const nuevaFecha = e.target.value;
                          setFecha(nuevaFecha);
                          if (servicio > 0) setServicio(0);
                        }}
                        className="w-40"
                      />
                      <div className="border border-surface-border rounded-lg overflow-hidden shadow-sm">
                        <Calendar
                          mode="single"
                          locale={es}
                          selected={
                            fecha ? new Date(fecha + "T00:00:00") : undefined
                          }
                          onSelect={(date) => {
                            if (date) {
                              const y = date.getFullYear();
                              const m = String(date.getMonth() + 1).padStart(
                                2,
                                "0",
                              );
                              const d = String(date.getDate()).padStart(2, "0");
                              const newFecha = `${y}-${m}-${d}`;
                              setFecha(newFecha);
                              if (servicio > 0) setServicio(0);
                            }
                          }}
                          classNames={{
                            months: "p-2",
                            caption:
                              "flex justify-center pt-1 relative items-center text-text-primary mb-1",
                            caption_label: "text-xs font-medium",
                            nav: "space-x-1 flex items-center",
                            nav_button:
                              "h-6 w-6 bg-white border border-surface-border rounded-md hover:bg-surface-hover text-text-primary",
                            nav_button_previous: "absolute left-1",
                            nav_button_next: "absolute right-1",
                            table: "w-full border-collapse",
                            head_row: "flex",
                            head_cell:
                              "text-text-muted rounded-md w-7 font-normal text-[10px] text-center",
                            row: "flex w-full mt-1",
                            cell: "text-center text-xs p-0 relative",
                            day: "h-7 w-7 p-0 font-normal rounded-full hover:bg-surface-hover text-text-primary text-xs",
                            day_selected:
                              "bg-brand-700 text-white hover:bg-brand-700 hover:text-white",
                            day_today:
                              "border border-brand-700/40 font-semibold",
                            day_outside: "text-text-muted opacity-50",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium text-text-primary">
                      Área:
                    </p>
                    <div className="flex gap-2 flex-wrap">
                      {todasLasAreas.map((areaItem) => {
                        const areaHabilitada =
                          servicio === 0 ||
                          areasDisponibles.some((a) => a.id === areaItem.id);
                        return (
                          <button
                            key={areaItem.id}
                            onClick={() => setArea(areaItem.id)}
                            disabled={servicio !== 0 && !areaHabilitada}
                            className={`px-3 py-1.5 rounded-xl border text-sm font-medium transition-colors duration-150 ${
                              area === areaItem.id
                                ? "bg-brand-700 text-white border-brand-700"
                                : areaHabilitada
                                  ? "border-surface-border hover:bg-surface-hover text-text-primary"
                                  : "bg-surface-muted cursor-not-allowed opacity-50 border-surface-border"
                            }`}
                          >
                            {areaItem.nombre}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium text-text-primary">
                      Servicio:
                    </p>
                    {serviciosConProgramacion.size === 0 ? (
                      <p className="text-sm text-danger">
                        No hay programaciones para esta fecha.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {serviciosDisponibles.map((servicioItem) => {
                          const disponible = serviciosConProgramacion.has(
                            servicioItem.id,
                          );
                          return (
                            <button
                              key={servicioItem.id}
                              onClick={() =>
                                disponible &&
                                handleServiceChange(servicioItem.id.toString())
                              }
                              disabled={!disponible}
                              className={`px-4 py-2 border rounded-xl text-sm font-medium transition-colors duration-150 ${
                                servicio === servicioItem.id
                                  ? "bg-brand-700 text-white border-brand-700"
                                  : disponible
                                    ? "border-surface-border hover:bg-surface-hover text-text-primary"
                                    : "bg-surface-muted text-text-muted border-surface-border cursor-not-allowed"
                              }`}
                            >
                              {servicioItem.nombre}
                              {!disponible && (
                                <span className="block text-xs">Sin prog.</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                <div className="px-6 py-4 border-t border-surface-border flex justify-end">
                  <AppButton
                    variant="confirm"
                    onClick={() => {
                      const areaValida = areasDisponibles.some(
                        (a) => a.id === area,
                      );
                      if (!areaValida && servicio !== 0) {
                        const areaNombre =
                          todasLasAreas.find((a) => a.id === area)?.nombre ||
                          `Área ${area}`;
                        notify(
                          "info",
                          "Área cerrada",
                          `${areaNombre} no tiene raciones disponibles para este servicio. Selecciona otra área.`,
                        );
                      }
                      setShowServiceModal(false);
                    }}
                  >
                    Confirmar
                  </AppButton>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Columna derecha - Selector de Turno + Últimos Registros */}
        <div className="w-[420px] space-y-4">
          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-surface-border bg-surface-muted">
              <h2 className="text-sm font-semibold text-text-primary">
                Seleccionar Turno
              </h2>
            </div>
            <div className="p-4">
              <p className="mb-1 text-sm text-text-secondary">
                Activo:{" "}
                <strong className="text-text-primary">
                  {turnoSeleccionado && turnoSeleccionado[area - 1] !== null
                    ? `Turno ${turnoSeleccionado[area - 1]}`
                    : "Automático"}
                </strong>
              </p>
              {turnoTemporal &&
                turnoTemporal[area - 1] !== null &&
                turnoTemporal[area - 1] !==
                  (turnoSeleccionado?.[area - 1] ?? null) && (
                  <p className="mb-2 text-xs text-warning font-medium">
                    Pendiente: Turno {turnoTemporal[area - 1]} (presiona
                    Actualizar para confirmar)
                  </p>
                )}

              <div className="grid grid-cols-3 gap-2 mb-3 mt-3">
                {turnosProgramados.map((tp) => {
                  const areaIndex = area - 1;
                  const racionesTurno = obtenerRacionesTurno(
                    areaIndex,
                    tp.numero,
                  );
                  const tieneRaciones =
                    (turnoPresente?.[areaIndex] ?? 0) <= tp.numero;

                  let buttonClass =
                    "px-2 py-2 rounded-xl text-sm font-medium transition-colors duration-150 text-center border ";
                  if (!tieneRaciones) {
                    buttonClass +=
                      "bg-surface-muted text-text-muted cursor-not-allowed opacity-50 border-surface-border";
                  } else if (
                    turnoTemporal &&
                    turnoTemporal[area - 1] === tp.numero
                  ) {
                    buttonClass +=
                      "bg-amber-100 text-amber-800 border-amber-300 ring-2 ring-amber-200";
                  } else if (
                    turnoSeleccionado &&
                    turnoSeleccionado[area - 1] === tp.numero
                  ) {
                    buttonClass += "bg-brand-700 text-white border-brand-700";
                  } else {
                    buttonClass +=
                      "bg-surface-card text-text-primary border-surface-border hover:bg-surface-hover";
                  }

                  return (
                    <button
                      key={tp.numero}
                      onClick={() =>
                        tieneRaciones ? setTurnoUnArea(tp.numero) : null
                      }
                      disabled={!tieneRaciones}
                      className={buttonClass}
                      title={
                        !tieneRaciones
                          ? "Sin raciones disponibles"
                          : `${racionesTurno} raciones disponibles`
                      }
                    >
                      <span className="block font-semibold text-sm">
                        Turno {tp.numero}
                      </span>
                      <span className="block text-xs opacity-80">
                        {tp.horaInicio} – {tp.horaFin}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={handleModoAutomatico}
                className={`w-full px-3 py-2 rounded-xl text-sm font-medium mb-3 transition-colors duration-150 ${
                  !turnoTemporal || turnoTemporal[area - 1] === null
                    ? "bg-brand-700 text-white hover:bg-brand-800"
                    : "border border-surface-border text-text-primary hover:bg-surface-hover"
                }`}
              >
                Modo Automático
              </button>

              <AppButton variant="confirm" className="w-full" onClick={handleUpdateData}>
                Actualizar
              </AppButton>
            </div>
          </div>

          {/* Últimos Registros — debajo del selector de turno */}
          {servicio > 0 && (
            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-surface-border bg-surface-muted">
                <h2 className="text-sm font-semibold text-text-primary">
                  Últimos Registros
                </h2>
              </div>
              <div className="overflow-y-auto max-h-64 flex-1 p-3">
                {ultimosTickets.length === 0 ? (
                  <p className="text-sm text-text-muted text-center py-4">
                    Sin registros
                  </p>
                ) : (
                  <div className="space-y-2">
                    {ultimosTickets.map((ticket, index) => (
                      <div
                        key={ticket.ticketId}
                        className={`p-3 rounded-xl border text-sm ${
                          index === 0
                            ? "bg-green-50 border-green-200"
                            : "bg-surface-bg border-surface-border"
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-xs text-text-secondary">
                            {ticket.horaRegistro}
                          </span>
                          <span className="text-xs font-semibold text-text-primary font-mono">
                            {ticket.codAlumno}
                          </span>
                        </div>
                        <p className="font-bold text-sm text-text-primary truncate">
                          {ticket.nombreCompleto}
                        </p>
                        <p className="text-xs text-text-secondary font-medium">
                          {ticket.area} · T{ticket.turno}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal de fallidos tras carga Excel de inscripción */}
      {modalFallidosVisible && (
        <div className="fixed inset-0 flex items-center z-30 justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-surface-card rounded-xl shadow-xl z-50 max-w-lg w-full animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-surface-border">
              <h2 className="text-lg font-semibold text-text-primary">
                Códigos no procesados ({fallidosModal.length})
              </h2>
            </div>
            <div
              className="px-6 py-4 overflow-y-auto"
              style={{ maxHeight: "300px" }}
            >
              {fallidosModal.map((msg, i) => (
                <div
                  key={i}
                  className="py-2 border-b border-surface-border last:border-0 text-sm text-text-primary"
                >
                  {msg}
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t border-surface-border">
              <AppButton variant="cancel" className="w-full" onClick={() => setModalFallidosVisible(false)}>
                Cerrar
              </AppButton>
            </div>
          </div>
        </div>
      )}

      {/* Popup para servicio no programado */}
      {showServiceNotProgrammedPopup && (
        <div className="fixed inset-0 flex items-center z-30 justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-surface-card rounded-xl shadow-xl z-50 max-w-md w-full animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-surface-border">
              <h2 className="text-lg font-semibold text-danger">
                Servicio No Programado
              </h2>
            </div>
            <div className="p-6">
              <p className="text-sm text-text-primary">
                Este servicio aún no está programado.
              </p>
            </div>
            <div className="px-6 py-4 border-t border-surface-border">
              <AppButton
                variant="cancel"
                className="w-full"
                onClick={() => setShowServiceNotProgrammedPopup(false)}
              >
                Cerrar
              </AppButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegistroAlumnos;
