import { useEffect, useMemo, useState } from "react";
import { Bar, Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from "chart.js";
import axios from "../api/axiosConfig";
import { AppButton } from "@/components/ui/AppButton";
import { DateField } from "@/components/ui/DateField";
import type { RangoFechas } from "@/hooks/useRangoFechas";
import { useToast } from "@/hooks/use-toast";
import {
  History,
  Clock,
  Receipt,
  Users,
  Building2,
  FileSpreadsheet,
  CalendarRange,
  Layers,
  ShieldAlert,
  GitCompare,
  TrendingUp,
  RotateCcw,
} from "lucide-react";

ChartJS.register(
  BarElement,
  LineElement,
  PointElement,
  Filler,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

interface ResumenAnual {
  anio: number;
  dias_atendidos: number;
  raciones_programadas: number;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
  tasa_asistencia_pct: number;
}

interface TarifaModalidad {
  estado_codigo: string;
  descripcion: string;
  id_tipo_servicio: number;
  servicio: string;
  precio_soles: number;
}

interface PadronAdicional {
  categoria: string;
  fuente_dbf: string;
  total_registros: number;
  masculino: number;
  femenino: number;
  habilitados: number;
  observacion: string;
}

interface ModalidadResumen {
  estado_modalidad: string;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
}

interface DemandaHoraria {
  hora_dia: number;
  total_ingresos: number;
  ingresos_normales: number;
  ingresos_dobleteo: number;
}

interface DemandaFacultad {
  abreviatura: string;
  facultad: string;
  total_inscritos: number;
  total_consumidos: number;
  total_dobleteos: number;
  tasa_inasistencia_pct: number;
  tasa_dobleteo_pct: number;
}

interface KpiResumen {
  dias_atendidos: number;
  raciones_programadas: number;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
  tasa_asistencia_pct: number;
}

interface SerieMensual {
  mes: number;
  dias_atendidos: number;
  raciones_programadas: number;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
  tasa_asistencia_pct: number;
}

interface ServicioResumen {
  id_tipo_servicio: number;
  servicio: string;
  registros_diarios: number;
  raciones_programadas: number;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
  tasa_asistencia_pct: number;
}

interface DiaSemanaResumen {
  dow: number;
  dia_nombre: string;
  dias: number;
  avg_programadas: number;
  avg_inscritos: number;
  avg_consumidos: number;
  tasa_asistencia_pct: number;
}

interface AreaResumen {
  id_area: number;
  nombre_area: string;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
  tasa_asistencia_pct: number;
}

interface TurnoResumen {
  turno: number;
  etiqueta: string;
  horario?: string;
  total_inscritos: number;
  total_consumidos: number;
  total_no_consumidos: number;
  total_dobleteos: number;
  tasa_asistencia_pct: number;
}

interface RecaudacionRow {
  estado_modalidad: string;
  descripcion: string;
  total_consumidos: number;
  recaudacion_estimada: number;
}

interface SancionAnual {
  anio: number;
  total: number;
  detecciones: number;
  sancionados: number;
}

type TabKey = "operacion" | "areas_turnos" | "estacionalidad" | "financiero";

const MESES_CORTOS = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Set", "Oct", "Nov", "Dic",
];

const MODALIDAD_LABELS: Record<string, string> = {
  ER: "Estudiante Regular (ER)",
  R: "Regular - formato antiguo (R)",
  E: "Especial / Becado (E)",
  EB: "Estudiante Becado (EB)",
  ES: "Estudiante Semibecado (ES)",
  DB: "Consumo Dobleteado (DB)",
  PG: "Postgrado (PG)",
  IN: "Invitado (IN)",
  A: "Administrativo (A)",
  x: "Registro especial legado (x)",
  SIN_DATO: "Sin dato de modalidad (2013-2017)",
};

export default function HistoricoScanner() {
  const { toast } = useToast();

  const [tab, setTab] = useState<TabKey>("operacion");
  const [resumenAnual, setResumenAnual] = useState<ResumenAnual[]>([]);
  const [tarifas, setTarifas] = useState<TarifaModalidad[]>([]);
  const [padronAdicional, setPadronAdicional] = useState<PadronAdicional[]>([]);
  const [areas, setAreas] = useState<{ id: number; area: string }[]>([]);
  const [tiposServicio, setTiposServicio] = useState<{ id: number; nombre: string }[]>([]);

  const [kpis, setKpis] = useState<KpiResumen | null>(null);
  const [kpisArea, setKpisArea] = useState<Partial<KpiResumen> | null>(null);
  const [serieMensual, setSerieMensual] = useState<SerieMensual[]>([]);
  const [porServicio, setPorServicio] = useState<ServicioResumen[]>([]);
  const [porDiaSemana, setPorDiaSemana] = useState<DiaSemanaResumen[]>([]);
  const [porArea, setPorArea] = useState<AreaResumen[]>([]);
  const [porTurno, setPorTurno] = useState<TurnoResumen[]>([]);
  const [modalidades, setModalidades] = useState<ModalidadResumen[]>([]);
  const [recaudacion, setRecaudacion] = useState<RecaudacionRow[]>([]);
  const [sancionesResumen, setSancionesResumen] = useState<SancionAnual[]>([]);

  const [demandaHoraria, setDemandaHoraria] = useState<DemandaHoraria[]>([]);
  const [demandaFacultades, setDemandaFacultades] = useState<DemandaFacultad[]>([]);

  // Filtros globales
  const [anioFiltro, setAnioFiltro] = useState<string>("TODOS");
  const [servicioFiltro, setServicioFiltro] = useState<string>("TODOS");
  const [areaFiltro, setAreaFiltro] = useState<string>("TODOS");
  const [operativoSolo, setOperativoSolo] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);

  // Filtro por fecha específica para Demanda por Hora y Demanda por Facultad
  const [fechaAnalisis, setFechaAnalisis] = useState<string>("");
  const [rangoFechas, setRangoFechas] = useState<RangoFechas | null>(null);
  const [rangoOperativo, setRangoOperativo] = useState<RangoFechas | null>(null);

  // Comparador interanual
  const [anioA, setAnioA] = useState<string>("2019");
  const [anioB, setAnioB] = useState<string>("2024");
  const [comparativa, setComparativa] = useState<{
    resumenA?: KpiResumen;
    resumenB?: KpiResumen;
    mensualA?: SerieMensual[];
    mensualB?: SerieMensual[];
  } | null>(null);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadBase = async () => {
      try {
        const [resHist, resServ] = await Promise.all([
          axios.get("/historico/resumen"),
          axios.get("/programacion/obtenerTiposDeServicio"),
        ]);
        setResumenAnual(resHist.data?.resumenAnual ?? []);
        setTarifas(resHist.data?.tarifas ?? []);
        setPadronAdicional(resHist.data?.padronAdicional ?? []);
        setAreas(resHist.data?.areas ?? []);
        setRangoFechas(resHist.data?.rangoFechas ?? null);
        setRangoOperativo(resHist.data?.rangoOperativo ?? null);
        setTiposServicio(resServ.data ?? []);
      } catch (e) {
        console.error("Error cargando resumen histórico:", e);
      } finally {
        setLoading(false);
      }
    };
    loadBase();
  }, []);

  useEffect(() => {
    const params: Record<string, string | number | boolean> = {};
    if (anioFiltro !== "TODOS") params.anio = Number(anioFiltro);
    if (servicioFiltro !== "TODOS") params.idTipoServicio = Number(servicioFiltro);
    if (areaFiltro !== "TODOS") params.idArea = Number(areaFiltro);

    axios
      .get("/historico/analisis", { params })
      .then((resAnalisis) => {
        const a = resAnalisis.data ?? {};
        setKpis(a.kpis ?? null);
        setKpisArea(a.kpisArea ?? null);
        setSerieMensual(a.serieMensual ?? []);
        setPorServicio(a.porServicio ?? []);
        setPorDiaSemana(a.porDiaSemana ?? []);
        setModalidades(a.modalidades ?? []);
        setRecaudacion(a.recaudacionEstimada ?? []);
        setSancionesResumen(a.sancionesResumen ?? []);
      })
      .catch((e) => console.error("Error cargando análisis histórico:", e));
  }, [anioFiltro, servicioFiltro, areaFiltro]);

  useEffect(() => {
    const baseParams: Record<string, string | number | boolean> = {};
    if (anioFiltro !== "TODOS") baseParams.anio = Number(anioFiltro);
    if (servicioFiltro !== "TODOS") baseParams.idTipoServicio = Number(servicioFiltro);
    if (areaFiltro !== "TODOS") baseParams.idArea = Number(areaFiltro);
    if (fechaAnalisis) baseParams.fecha = fechaAnalisis;

    Promise.all([
      axios.get<DemandaHoraria[]>("/historico/demanda-horaria", {
        params: { ...baseParams, operativoSolo },
      }),
      axios.get<DemandaFacultad[]>("/historico/demanda-facultades", {
        params: baseParams,
      }),
      axios.get<{ porArea?: AreaResumen[]; porTurno?: TurnoResumen[] }>(
        "/historico/ocupacion-area-turnos",
        { params: baseParams },
      ),
    ])
      .then(([resHora, resFac, resOcup]) => {
        setDemandaHoraria(resHora.data ?? []);
        setDemandaFacultades(resFac.data ?? []);
        setPorArea(resOcup.data?.porArea ?? []);
        setPorTurno(resOcup.data?.porTurno ?? []);
      })
      .catch((e) => console.error("Error cargando demanda por fecha:", e));
  }, [anioFiltro, servicioFiltro, areaFiltro, operativoSolo, fechaAnalisis]);

  useEffect(() => {
    const params: Record<string, number> = {
      anioA: Number(anioA),
      anioB: Number(anioB),
    };
    if (servicioFiltro !== "TODOS") params.idTipoServicio = Number(servicioFiltro);
    axios
      .get("/historico/comparar", { params })
      .then((res) => setComparativa(res.data ?? null))
      .catch((e) => console.error("Error comparando años:", e));
  }, [anioA, anioB, servicioFiltro]);

  const exportarExcel = async () => {
    setExporting(true);
    try {
      const params: Record<string, string | number> = {};
      if (anioFiltro !== "TODOS") params.anio = Number(anioFiltro);
      if (servicioFiltro !== "TODOS") params.idTipoServicio = Number(servicioFiltro);
      if (areaFiltro !== "TODOS") params.idArea = Number(areaFiltro);
      if (fechaAnalisis) params.fecha = fechaAnalisis;

      const response = await axios.get("/historico/exportar-excel", {
        params,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = `historico_scanneruni_${anioFiltro === "TODOS" ? "2013_2025" : anioFiltro}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error exportando Excel histórico:", err);
      toast({
        title: "Error de Exportación",
        description: "No se pudo descargar el reporte Excel histórico.",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const tarifasMatrix = useMemo(() => {
    const map = new Map<
      string,
      { codigo: string; descripcion: string; precios: Record<number, number> }
    >();
    tarifas.forEach((t) => {
      if (!map.has(t.estado_codigo)) {
        map.set(t.estado_codigo, {
          codigo: t.estado_codigo,
          descripcion: t.descripcion,
          precios: {},
        });
      }
      map.get(t.estado_codigo)!.precios[t.id_tipo_servicio] = Number(t.precio_soles);
    });
    return Array.from(map.values());
  }, [tarifas]);

  const totalRecaudacionDirecta = useMemo(
    () =>
      recaudacion.reduce((acc, r) => acc + Number(r.recaudacion_estimada || 0), 0),
    [recaudacion],
  );

  // Gráficos
  const servicioChartData = {
    labels: porServicio.map((s) => s.servicio),
    datasets: [
      {
        label: "Programadas",
        data: porServicio.map((s) => Number(s.raciones_programadas || 0)),
        backgroundColor: "rgba(148, 163, 184, 0.65)",
      },
      {
        label: "Inscritos",
        data: porServicio.map((s) => Number(s.total_inscritos || 0)),
        backgroundColor: "rgba(37, 99, 235, 0.78)",
      },
      {
        label: "Consumidos",
        data: porServicio.map((s) => Number(s.total_consumidos || 0)),
        backgroundColor: "rgba(22, 163, 74, 0.82)",
      },
    ],
  };

  const diaSemanaChartData = {
    labels: porDiaSemana.map((d) => d.dia_nombre),
    datasets: [
      {
        label: "Prom. programadas/día",
        data: porDiaSemana.map((d) => Number(d.avg_programadas || 0)),
        backgroundColor: "rgba(148, 163, 184, 0.6)",
      },
      {
        label: "Prom. consumidas/día",
        data: porDiaSemana.map((d) => Number(d.avg_consumidos || 0)),
        backgroundColor: "rgba(22, 163, 74, 0.82)",
      },
    ],
  };

  const horaChartData = {
    labels: demandaHoraria.map((h) => `${String(h.hora_dia).padStart(2, "0")}:00`),
    datasets: [
      {
        label: "Ingresos normales",
        data: demandaHoraria.map((h) => Number(h.ingresos_normales || 0)),
        backgroundColor: "rgba(37, 99, 235, 0.78)",
      },
      {
        label: "Dobleteos",
        data: demandaHoraria.map((h) => Number(h.ingresos_dobleteo || 0)),
        backgroundColor: "rgba(234, 179, 8, 0.85)",
      },
    ],
  };

  const facChartData = {
    labels: demandaFacultades.map((f) => f.abreviatura),
    datasets: [
      {
        label: "Consumidos",
        data: demandaFacultades.map((f) => Number(f.total_consumidos || 0)),
        backgroundColor: "rgba(22, 163, 74, 0.82)",
      },
      {
        label: "Inscritos",
        data: demandaFacultades.map((f) => Number(f.total_inscritos || 0)),
        backgroundColor: "rgba(148, 163, 184, 0.55)",
      },
    ],
  };

  const turnosOrdenados = useMemo(
    () => [...porTurno].sort((a, b) => (a.turno === 0 ? 99 : a.turno) - (b.turno === 0 ? 99 : b.turno)),
    [porTurno],
  );

  const turnoChartData = {
    labels: turnosOrdenados.map((t) => (t.turno === 0 ? "T0 (Directo/Dob.)" : `T${t.turno}`)),
    datasets: [
      {
        label: "Inscritos",
        data: turnosOrdenados.map((t) => Number(t.total_inscritos || 0)),
        backgroundColor: "rgba(148, 163, 184, 0.58)",
      },
      {
        label: "Consumidos",
        data: turnosOrdenados.map((t) => Number(t.total_consumidos || 0)),
        backgroundColor: "rgba(37, 99, 235, 0.8)",
      },
    ],
  };

  const mensualChartData = {
    labels: MESES_CORTOS,
    datasets: [
      {
        label: "Programadas",
        data: MESES_CORTOS.map((_, idx) => {
          const m = serieMensual.find((x) => Number(x.mes) === idx + 1);
          return m ? Number(m.raciones_programadas) : 0;
        }),
        borderColor: "#64748b",
        backgroundColor: "rgba(100, 116, 139, 0.12)",
        tension: 0.3,
        fill: true,
      },
      {
        label: "Consumidos",
        data: MESES_CORTOS.map((_, idx) => {
          const m = serieMensual.find((x) => Number(x.mes) === idx + 1);
          return m ? Number(m.total_consumidos) : 0;
        }),
        borderColor: "#16a34a",
        backgroundColor: "rgba(22, 163, 74, 0.18)",
        tension: 0.3,
        fill: true,
      },
    ],
  };

  const comparadorChartData = {
    labels: MESES_CORTOS,
    datasets: [
      {
        label: `Consumidos ${anioA}`,
        data: MESES_CORTOS.map((_, idx) => {
          const m = comparativa?.mensualA?.find((x) => Number(x.mes) === idx + 1);
          return m ? Number(m.total_consumidos) : 0;
        }),
        borderColor: "#2563eb",
        backgroundColor: "rgba(37, 99, 235, 0.15)",
        tension: 0.3,
      },
      {
        label: `Consumidos ${anioB}`,
        data: MESES_CORTOS.map((_, idx) => {
          const m = comparativa?.mensualB?.find((x) => Number(x.mes) === idx + 1);
          return m ? Number(m.total_consumidos) : 0;
        }),
        borderColor: "#dc2626",
        backgroundColor: "rgba(220, 38, 38, 0.15)",
        tension: 0.3,
      },
    ],
  };

  if (loading) {
    return (
      <div className="p-6 text-text-secondary">
        Cargando consolidado histórico de ScannerUNI...
      </div>
    );
  }

  const areaActiva = areaFiltro !== "TODOS";
  const kpiInscritos = areaActiva
    ? Number(kpisArea?.total_inscritos ?? 0)
    : Number(kpis?.total_inscritos ?? 0);
  const kpiConsumidos = areaActiva
    ? Number(kpisArea?.total_consumidos ?? 0)
    : Number(kpis?.total_consumidos ?? 0);
  const kpiNoConsumidos = areaActiva
    ? Number(kpisArea?.total_no_consumidos ?? 0)
    : Number(kpis?.total_no_consumidos ?? 0);
  const kpiDobleteos = areaActiva
    ? Number(kpisArea?.total_dobleteos ?? 0)
    : Number(kpis?.total_dobleteos ?? 0);
  const kpiAsistencia = areaActiva
    ? Number(kpisArea?.tasa_asistencia_pct ?? 0)
    : Number(kpis?.tasa_asistencia_pct ?? 0);

  return (
    <div className="p-6 bg-surface-bg min-h-screen space-y-6">
      {/* Header + Filtros Globales */}
      <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-brand-700 flex items-center gap-2">
              <History className="w-6 h-6" />
              Histórico ScannerUNI (2013 - 2025)
            </h1>
            <p className="text-sm text-text-secondary mt-1">
              Inteligencia operativa y análisis de capacidad, mermas, horarios, turnos, facultades y tarifas (sin fotografías ni calorías).
            </p>
          </div>

          <AppButton
            variant="exportReport"
            size="md"
            onClick={exportarExcel}
            disabled={exporting}
          >
            <FileSpreadsheet size={16} />
            {exporting ? "Exportando..." : "Exportar Histórico (.xlsx)"}
          </AppButton>
        </div>

        <div className="flex flex-wrap items-end gap-4 pt-2 border-t border-surface-border">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">
              Año
            </label>
            <select
              value={anioFiltro}
              onChange={(e) => setAnioFiltro(e.target.value)}
              className="border border-surface-border rounded-md px-3 py-1.5 text-sm bg-white text-text-primary"
            >
              <option value="TODOS">Todos (2013 - 2025)</option>
              {resumenAnual.map((r) => (
                <option key={r.anio} value={r.anio}>
                  {r.anio}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">
              Tipo de Servicio
            </label>
            <select
              value={servicioFiltro}
              onChange={(e) => setServicioFiltro(e.target.value)}
              className="border border-surface-border rounded-md px-3 py-1.5 text-sm bg-white text-text-primary"
            >
              <option value="TODOS">Todos los servicios</option>
              {tiposServicio.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">
              Área de Recepción
            </label>
            <select
              value={areaFiltro}
              onChange={(e) => setAreaFiltro(e.target.value)}
              className="border border-surface-border rounded-md px-3 py-1.5 text-sm bg-white text-text-primary"
            >
              <option value="TODOS">Todas las áreas</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  Área {a.area}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer pb-1.5">
            <input
              type="checkbox"
              checked={operativoSolo}
              onChange={(e) => setOperativoSolo(e.target.checked)}
              className="rounded border-gray-300"
            />
            Solo horario operativo (06:00–20:00)
          </label>
        </div>
      </div>

      {/* KPIs dinámicos según filtros */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-surface-card rounded-xl border border-surface-border p-4 shadow-sm">
          <p className="text-xs font-medium text-text-secondary">
            {areaActiva ? "Días (total comedor)" : "Días atendidos"}
          </p>
          <p className="text-2xl font-bold text-text-primary mt-1">
            {Number(kpis?.dias_atendidos ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-surface-card rounded-xl border border-surface-border p-4 shadow-sm">
          <p className="text-xs font-medium text-text-secondary">Raciones programadas</p>
          <p className="text-2xl font-bold text-brand-700 mt-1">
            {Number(kpis?.raciones_programadas ?? 0).toLocaleString()}
          </p>
          {areaActiva && (
            <p className="text-[11px] text-text-secondary">Total comedor (programación global)</p>
          )}
        </div>
        <div className="bg-surface-card rounded-xl border border-surface-border p-4 shadow-sm">
          <p className="text-xs font-medium text-text-secondary">Tickets inscritos</p>
          <p className="text-2xl font-bold text-text-primary mt-1">
            {kpiInscritos.toLocaleString()}
          </p>
        </div>
        <div className="bg-surface-card rounded-xl border border-surface-border p-4 shadow-sm">
          <p className="text-xs font-medium text-text-secondary">Raciones consumidas</p>
          <p className="text-2xl font-bold text-green-700 mt-1">
            {kpiConsumidos.toLocaleString()}
          </p>
          <p className="text-[11px] text-text-secondary">
            {kpiNoConsumidos.toLocaleString()} sin consumir
          </p>
        </div>
        <div className="bg-surface-card rounded-xl border border-surface-border p-4 shadow-sm">
          <p className="text-xs font-medium text-text-secondary">Asistencia / Dobleteos</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">
            {kpiAsistencia.toFixed(2)}%
          </p>
          <p className="text-xs text-text-secondary">
            {kpiDobleteos.toLocaleString()} dobleteos
          </p>
        </div>
      </div>

      {/* Pestañas de Análisis */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "operacion" as const, label: "Servicios, Días, Horas y Facultades" },
          { id: "areas_turnos" as const, label: "Ocupación por Área y Turnos (T1–T10)" },
          { id: "estacionalidad" as const, label: "Estacionalidad Mensual y Comparador" },
          { id: "financiero" as const, label: "Tarifario, Recaudación, Padrón y Sanciones" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors ${
              tab === item.id
                ? "bg-brand-700 text-white border-brand-700 shadow-sm"
                : "bg-surface-card text-text-primary border-surface-border hover:bg-surface-hover"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Operación, Mermas, Días de Semana, Horas y Facultades */}
      {tab === "operacion" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
              <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2 mb-1">
                <Layers className="w-5 h-5 text-brand-700" />
                Brecha Programado vs. Inscrito vs. Consumido por Servicio
              </h2>
              <p className="text-xs text-text-secondary mb-3">
                Permite detectar sobreprogramación en Desayuno/Cena y pérdida de tickets en Almuerzo.
              </p>
              <div className="h-[280px]">
                <Bar
                  data={servicioChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { datalabels: { display: false } },
                    scales: { y: { beginAtZero: true } },
                  }}
                />
              </div>
            </div>

            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
              <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2 mb-1">
                <CalendarRange className="w-5 h-5 text-green-700" />
                Promedio Diario por Día de la Semana (Lun–Sáb)
              </h2>
              <p className="text-xs text-text-secondary mb-3">
                Muestra el promedio de raciones programadas vs. consumidas por día de atención.
              </p>
              <div className="h-[280px]">
                <Bar
                  data={diaSemanaChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { datalabels: { display: false } },
                    scales: { y: { beginAtZero: true } },
                  }}
                />
              </div>
            </div>
          </div>

          {/* Barra de filtro por fecha única para Hora de Escaneo y Facultad */}
          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-4 flex flex-wrap items-end gap-4">
            <div>
              <p className="text-sm font-semibold text-brand-700">
                Filtro por fecha (Hora de Escaneo y Facultades)
              </p>
              <p className="text-xs text-text-secondary">
                Selecciona una fecha específica ({rangoFechas?.fechaMin ?? "2013-04-01"} a {rangoFechas?.fechaMax ?? "2025-09-29"}) para analizar su demanda por hora y por facultad.
              </p>
            </div>

            <DateField
              id="hist-fecha-analisis"
              label="Fecha específica"
              value={fechaAnalisis}
              minDate={rangoFechas?.fechaMin ?? "2013-04-01"}
              maxDate={rangoFechas?.fechaMax ?? "2025-09-29"}
              allowedYears={rangoFechas?.aniosDisponibles}
              allowedMonthsByYear={rangoFechas?.mesesPorAnio}
              placeholder="Todas las fechas"
              onChange={setFechaAnalisis}
              className="w-[175px]"
            />

            {fechaAnalisis && (
              <button
                type="button"
                onClick={() => setFechaAnalisis("")}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-surface-border bg-surface-muted text-xs font-semibold text-text-primary hover:bg-surface-hover"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar fecha
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
              <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2 mb-3">
                <Clock className="w-5 h-5 text-brand-700" />
                Demanda por Hora de Escaneo
              </h2>
              {demandaHoraria.length === 0 ? (
                <div className="h-[290px] flex items-center justify-center bg-surface-muted/40 border border-surface-border rounded-lg text-sm text-text-secondary text-center px-4">
                  No hay registros de escaneos para la fecha y filtros seleccionados.
                </div>
              ) : (
                <div className="h-[290px]">
                  <Bar
                    data={horaChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { datalabels: { display: false } },
                      scales: {
                        x: { stacked: true },
                        y: { stacked: true, beginAtZero: true },
                      },
                    }}
                  />
                </div>
              )}
            </div>

            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
              <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2 mb-3">
                <Building2 className="w-5 h-5 text-green-700" />
                Demanda Histórica por Facultad
              </h2>
              {demandaFacultades.length === 0 ? (
                <div className="h-[290px] flex items-center justify-center bg-surface-muted/40 border border-surface-border rounded-lg text-sm text-text-secondary text-center px-4">
                  No hay registros por facultad para la fecha y filtros seleccionados.
                </div>
              ) : (
                <div className="h-[290px]">
                  <Bar
                    data={facChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { datalabels: { display: false } },
                      scales: { y: { beginAtZero: true } },
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Tabla ranking de ausentismo / dobleteo por facultad */}
          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
            <h2 className="text-lg font-semibold text-text-primary mb-3">
              Indicadores por Facultad (Consumo, Inasistencia y Dobleteos)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                    <th className="py-2 px-3">Facultad</th>
                    <th className="py-2 px-3 text-right">Inscritos</th>
                    <th className="py-2 px-3 text-right">Consumidos</th>
                    <th className="py-2 px-3 text-right">Dobleteos</th>
                    <th className="py-2 px-3 text-right">% Inasistencia</th>
                    <th className="py-2 px-3 text-right">% Dobleteo</th>
                  </tr>
                </thead>
                <tbody>
                  {demandaFacultades.map((f) => (
                    <tr key={f.abreviatura} className="border-b border-surface-border hover:bg-surface-hover">
                      <td className="py-2 px-3 font-medium">
                        <span className="font-mono font-bold text-brand-700 mr-2">{f.abreviatura}</span>
                        <span className="text-text-secondary text-xs">{f.facultad}</span>
                      </td>
                      <td className="py-2 px-3 text-right">{Number(f.total_inscritos).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-semibold text-green-700">
                        {Number(f.total_consumidos).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right text-amber-700">
                        {Number(f.total_dobleteos).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right">{Number(f.tasa_inasistencia_pct).toFixed(2)}%</td>
                      <td className="py-2 px-3 text-right">{Number(f.tasa_dobleteo_pct).toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Áreas y Turnos */}
      {tab === "areas_turnos" && (
        <div className="space-y-6">
          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-4 flex flex-wrap items-end gap-4">
            <div>
              <p className="text-sm font-semibold text-brand-700">
                Filtro por fecha (Ocupación por Área y Turnos)
              </p>
              <p className="text-xs text-text-secondary">
                Selecciona una fecha específica en el calendario ({rangoOperativo?.fechaMin ?? "2013-04-01"} a {rangoOperativo?.fechaMax ?? "2025-09-29"}); combina con Servicio o Área arriba.
              </p>
            </div>

            <DateField
              id="hist-fecha-area-turnos"
              label="Fecha específica"
              value={fechaAnalisis}
              minDate={rangoOperativo?.fechaMin ?? rangoFechas?.fechaMin ?? "2013-04-01"}
              maxDate={rangoOperativo?.fechaMax ?? rangoFechas?.fechaMax ?? "2025-09-29"}
              allowedYears={rangoOperativo?.aniosDisponibles ?? rangoFechas?.aniosDisponibles}
              allowedMonthsByYear={rangoOperativo?.mesesPorAnio ?? rangoFechas?.mesesPorAnio}
              placeholder="Todas las fechas"
              onChange={setFechaAnalisis}
              className="w-[175px]"
            />

            {fechaAnalisis && (
              <button
                type="button"
                onClick={() => setFechaAnalisis("")}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-surface-border bg-surface-muted text-xs font-semibold text-text-primary hover:bg-surface-hover"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar fecha
              </button>
            )}
          </div>

          {porArea.length === 0 ? (
            <div className="bg-surface-card rounded-xl border border-surface-border p-6 text-center text-sm text-text-secondary">
              No hay registros de ocupación por área para la fecha y filtros seleccionados.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {porArea.map((ar) => {
                const totalConsAreas = porArea.reduce((s, x) => s + Number(x.total_consumidos || 0), 0);
                const share = totalConsAreas > 0 ? ((Number(ar.total_consumidos) * 100) / totalConsAreas).toFixed(1) : "0.0";
                return (
                  <div key={ar.id_area} className="bg-surface-card rounded-xl border border-surface-border p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-brand-700">{ar.nombre_area}</h3>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-brand-700">
                        {share}% del consumo total
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 mt-4 text-sm">
                      <div>
                        <p className="text-xs text-text-secondary">Inscritos</p>
                        <p className="font-bold text-text-primary">{Number(ar.total_inscritos).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-secondary">Consumidos</p>
                        <p className="font-bold text-green-700">{Number(ar.total_consumidos).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-xs text-text-secondary">Asistencia</p>
                        <p className="font-bold text-amber-700">{Number(ar.tasa_asistencia_pct).toFixed(2)}%</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-lg font-semibold text-text-primary mb-1">
                  Demanda y Aprovechamiento por Turno (T1–T10 y Directo T0)
                </h2>
                <p className="text-xs text-text-secondary">
                  Ayuda a calibrar las raciones por turno al programar servicios y detectar turnos con mayor inasistencia.
                </p>
              </div>
              {fechaAnalisis && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-brand-700">
                  Fecha: {fechaAnalisis}
                </span>
              )}
            </div>
            {turnosOrdenados.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center bg-surface-muted/40 border border-surface-border rounded-lg text-sm text-text-secondary text-center px-4">
                No hay registros por turno para la fecha y filtros seleccionados.
              </div>
            ) : (
              <>
                <div className="h-[310px] mb-5">
                  <Bar
                    data={turnoChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { datalabels: { display: false } },
                      scales: { y: { beginAtZero: true } },
                    }}
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                        <th className="py-2 px-3">Turno</th>
                        {turnosOrdenados.some((t) => !!t.horario) && (
                          <th className="py-2 px-3">Horario</th>
                        )}
                        <th className="py-2 px-3 text-right">Inscritos</th>
                        <th className="py-2 px-3 text-right">Consumidos</th>
                        <th className="py-2 px-3 text-right">Sin consumir</th>
                        <th className="py-2 px-3 text-right">Dobleteos</th>
                        <th className="py-2 px-3 text-right">% Asistencia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {turnosOrdenados.map((t) => (
                        <tr key={t.turno} className="border-b border-surface-border hover:bg-surface-hover">
                          <td className="py-2 px-3 font-semibold">{t.etiqueta}</td>
                          {turnosOrdenados.some((x) => !!x.horario) && (
                            <td className="py-2 px-3 font-mono text-xs text-text-secondary">{t.horario ?? "—"}</td>
                          )}
                          <td className="py-2 px-3 text-right">{Number(t.total_inscritos).toLocaleString()}</td>
                          <td className="py-2 px-3 text-right font-semibold text-green-700">
                            {Number(t.total_consumidos).toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right">{Number(t.total_no_consumidos).toLocaleString()}</td>
                          <td className="py-2 px-3 text-right text-amber-700">
                            {Number(t.total_dobleteos).toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-medium">
                            {Number(t.tasa_asistencia_pct).toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Estacionalidad Mensual y Comparador */}
      {tab === "estacionalidad" && (
        <div className="space-y-6">
          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
            <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2 mb-3">
              <TrendingUp className="w-5 h-5 text-green-700" />
              Estacionalidad Mensual ({anioFiltro === "TODOS" ? "Acumulado 2013–2025" : `Año ${anioFiltro}`})
            </h2>
            <div className="h-[300px]">
              <Line
                data={mensualChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { datalabels: { display: false } },
                  scales: { y: { beginAtZero: true } },
                }}
              />
            </div>
          </div>

          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2">
                <GitCompare className="w-5 h-5 text-brand-700" />
                Comparador Interanual (Año A vs. Año B)
              </h2>
              <div className="flex items-center gap-3">
                <select
                  value={anioA}
                  onChange={(e) => setAnioA(e.target.value)}
                  className="border border-surface-border rounded-md px-3 py-1.5 text-sm bg-white text-text-primary"
                >
                  {resumenAnual.map((r) => (
                    <option key={r.anio} value={r.anio}>Año A: {r.anio}</option>
                  ))}
                </select>
                <span className="text-sm font-semibold text-text-secondary">vs.</span>
                <select
                  value={anioB}
                  onChange={(e) => setAnioB(e.target.value)}
                  className="border border-surface-border rounded-md px-3 py-1.5 text-sm bg-white text-text-primary"
                >
                  {resumenAnual.map((r) => (
                    <option key={r.anio} value={r.anio}>Año B: {r.anio}</option>
                  ))}
                </select>
              </div>
            </div>

            {comparativa && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4">
                  <p className="font-bold text-blue-800">Año {anioA}</p>
                  <p className="mt-1">
                    Días: <b>{Number(comparativa.resumenA?.dias_atendidos ?? 0)}</b> · Programadas:{" "}
                    <b>{Number(comparativa.resumenA?.raciones_programadas ?? 0).toLocaleString()}</b> · Consumidas:{" "}
                    <b className="text-green-700">{Number(comparativa.resumenA?.total_consumidos ?? 0).toLocaleString()}</b> · Asistencia:{" "}
                    <b>{Number(comparativa.resumenA?.tasa_asistencia_pct ?? 0).toFixed(2)}%</b>
                  </p>
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50/50 p-4">
                  <p className="font-bold text-red-800">Año {anioB}</p>
                  <p className="mt-1">
                    Días: <b>{Number(comparativa.resumenB?.dias_atendidos ?? 0)}</b> · Programadas:{" "}
                    <b>{Number(comparativa.resumenB?.raciones_programadas ?? 0).toLocaleString()}</b> · Consumidas:{" "}
                    <b className="text-green-700">{Number(comparativa.resumenB?.total_consumidos ?? 0).toLocaleString()}</b> · Asistencia:{" "}
                    <b>{Number(comparativa.resumenB?.tasa_asistencia_pct ?? 0).toFixed(2)}%</b>
                  </p>
                </div>
              </div>
            )}

            <div className="h-[290px]">
              <Line
                data={comparadorChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { datalabels: { display: false } },
                  scales: { y: { beginAtZero: true } },
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Tarifario, Recaudación, Padrón, Sanciones y Serie Anual */}
      {tab === "financiero" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-brand-700" />
                  Recaudación Teórica Estimada por Modalidad
                </h2>
                <span className="text-sm font-bold text-green-700">
                  S/ {totalRecaudacionDirecta.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <p className="text-xs text-text-secondary mb-3">
                Cruce directo entre consumos y tarifario `Lista.DBF` según filtros activos (los códigos legados `R`, `E`, `A`, `DB` y `SIN_DATO` 2013–2017 se reportan aparte sin suponer tarifa).
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                      <th className="py-2 px-3">Código</th>
                      <th className="py-2 px-3">Modalidad</th>
                      <th className="py-2 px-3 text-right">Consumidos</th>
                      <th className="py-2 px-3 text-right">Estimado (S/)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recaudacion.map((r) => (
                      <tr key={r.estado_modalidad} className="border-b border-surface-border">
                        <td className="py-2 px-3 font-mono font-semibold">{r.estado_modalidad}</td>
                        <td className="py-2 px-3 text-xs">
                          {MODALIDAD_LABELS[r.estado_modalidad] || r.descripcion}
                        </td>
                        <td className="py-2 px-3 text-right">{Number(r.total_consumidos).toLocaleString()}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-green-700">
                          S/ {Number(r.recaudacion_estimada).toLocaleString("es-PE", { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-text-primary flex items-center gap-2 mb-3">
                  <Receipt className="w-5 h-5 text-brand-700" />
                  Tarifario Oficial ScannerUNI (`Lista.DBF`)
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                        <th className="py-2 px-3">Código</th>
                        <th className="py-2 px-3">Modalidad</th>
                        <th className="py-2 px-2 text-right">Des.</th>
                        <th className="py-2 px-2 text-right">Alm.</th>
                        <th className="py-2 px-2 text-right">Cena</th>
                        <th className="py-2 px-2 text-right">Des. Esp</th>
                        <th className="py-2 px-2 text-right">Alm. Esp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tarifasMatrix.map((row) => (
                        <tr key={row.codigo} className="border-b border-surface-border">
                          <td className="py-2 px-3 font-mono font-semibold">{row.codigo}</td>
                          <td className="py-2 px-3 text-xs">{row.descripcion}</td>
                          {[1, 2, 3, 4, 5].map((sid) => (
                            <td key={sid} className="py-2 px-2 text-right font-mono">
                              S/ {(row.precios[sid] ?? 0).toFixed(2)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5 mb-2">
                    <Users className="w-4 h-4 text-brand-700" />
                    Padrones Adicionales (Sin PII)
                  </h3>
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                        <th className="py-1.5 px-2">Categoría</th>
                        <th className="py-1.5 px-2 text-right">Total</th>
                        <th className="py-1.5 px-2 text-right">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {padronAdicional.map((p) => (
                        <tr key={p.categoria} className="border-b border-surface-border">
                          <td className="py-1.5 px-2 font-semibold">{p.categoria}</td>
                          <td className="py-1.5 px-2 text-right font-bold">{p.total_registros}</td>
                          <td className="py-1.5 px-2 text-right">
                            {p.masculino > 0 || p.femenino > 0
                              ? `${p.masculino} M / ${p.femenino} F`
                              : `${p.habilitados} hab.`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5 mb-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700" />
                    Sanciones Históricas por Año (Sin PII)
                  </h3>
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                        <th className="py-1.5 px-2">Año</th>
                        <th className="py-1.5 px-2 text-right">Total</th>
                        <th className="py-1.5 px-2 text-right">Sanc. / Det.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sancionesResumen.map((s) => (
                        <tr key={s.anio} className="border-b border-surface-border">
                          <td className="py-1.5 px-2 font-semibold">{s.anio}</td>
                          <td className="py-1.5 px-2 text-right font-bold">{s.total}</td>
                          <td className="py-1.5 px-2 text-right">
                            {s.sancionados} / {s.detecciones}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-5">
            <h2 className="text-lg font-semibold text-text-primary mb-3">
              Serie Anual Completa de Operaciones (2013 - 2025)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-muted text-text-secondary">
                    <th className="py-2 px-3">Año</th>
                    <th className="py-2 px-3 text-right">Días</th>
                    <th className="py-2 px-3 text-right">Programadas</th>
                    <th className="py-2 px-3 text-right">Inscritos</th>
                    <th className="py-2 px-3 text-right">Consumidos</th>
                    <th className="py-2 px-3 text-right">Sin consumir</th>
                    <th className="py-2 px-3 text-right">Dobleteos</th>
                    <th className="py-2 px-3 text-right">% Asistencia</th>
                  </tr>
                </thead>
                <tbody>
                  {resumenAnual.map((r) => (
                    <tr key={r.anio} className="border-b border-surface-border hover:bg-surface-hover">
                      <td className="py-2 px-3 font-semibold text-text-primary">{r.anio}</td>
                      <td className="py-2 px-3 text-right">{Number(r.dias_atendidos).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right">{Number(r.raciones_programadas).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right">{Number(r.total_inscritos).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-semibold text-green-700">
                        {Number(r.total_consumidos).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right">{Number(r.total_no_consumidos).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right text-amber-700">
                        {Number(r.total_dobleteos).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-medium">
                        {Number(r.tasa_asistencia_pct).toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
