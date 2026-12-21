import { useCallback, useEffect, useState } from "react";
import axios from "../api/axiosConfig";
import CardKPI from "@/components/DashboardComponents/CardKPI";
import { DateField } from "@/components/ui/DateField";
import { Ticket, User, FileSpreadsheet, Settings } from "lucide-react";
import { format, parse, isValid } from "date-fns";
import GraficoDonaFacultades from "@/components/DashboardComponents/GraficoDonaFacultades";
import CardSimple from "@/components/DashboardComponents/CardAlumno";
import GraficoLineaScans from "@/components/DashboardComponents/GraficoLineaScans";
import { WiFire } from "react-icons/wi";
import GraficoRacionesSemicircular from "@/components/DashboardComponents/GraficoRacionesSemicircular";
import { useKpiConfig } from "@/hooks/useKpiConfig";
import ConfigurarKPI from "@/components/DashboardComponents/ConfigurarKPI";
import { AppButton } from "@/components/ui/AppButton";
import { useDashboardDates } from "@/hooks/useDashboardDates";
import { useRangoFechas } from "@/hooks/useRangoFechas";
import { useToast } from "@/hooks/use-toast";

interface KPIResponse {
  totalConsumidos: number;
  totalDobles: number;
  totalPerdidos: number;
  totalNoRegistrado: number;
}

export default function AdminDashboard() {
  const [kpis, setKpis] = useState<KPIResponse | null>(null);
  const today = new Date();
  const { fechaInicio, setFechaInicio, fechaFin, setFechaFin, loaded: datesLoaded } =
    useDashboardDates(today, today);
  const { rango, loaded: rangoLoaded } = useRangoFechas("/dashboard/rango-fechas");
  const [datesReady, setDatesReady] = useState(false);

  const [anio, setAnio] = useState("2025");
  const [mes, setMes] = useState("9");
  const [totalAlumnos, setTotalAlumnos] = useState<number | null>(null);
  const [totalKcal, setTotalKcal] = useState<number | null>(null);
  const [idTipoServicio, setIdTipoServicio] = useState<number | null>(null);
  const [servicioNombre, setServicioNombre] = useState<string>("");
  const [rangeMsg, setRangeMsg] = useState<string>("");

  const handleTipoServicioChange = useCallback((id: number, nombre?: string) => {
    setIdTipoServicio(id);
    if (nombre) setServicioNombre(nombre);
  }, []);

  const { config, saveConfig, resetConfig, loaded, trendFromObjective } = useKpiConfig();
  const [openConfig, setOpenConfig] = useState(false);
  const { toast } = useToast();

  const syncChartPeriod = (d: Date) => {
    setAnio(String(d.getFullYear()));
    setMes(String(d.getMonth() + 1));
  };

  useEffect(() => {
    if (!datesLoaded || !rangoLoaded) return;
    if (rango?.fechaMin && rango?.fechaMax) {
      const minD = parse(rango.fechaMin, "yyyy-MM-dd", new Date());
      const maxD = parse(rango.fechaMax, "yyyy-MM-dd", new Date());
      if (isValid(minD) && isValid(maxD)) {
        let inicio = fechaInicio;
        let fin = fechaFin;
        let changed = false;

        if (inicio < minD || inicio > maxD) {
          inicio = maxD;
          changed = true;
        }
        if (fin < minD || fin > maxD) {
          fin = maxD;
          changed = true;
        }
        if (inicio > fin) {
          inicio = fin;
          changed = true;
        }

        if (changed) {
          setFechaInicio(inicio);
          setFechaFin(fin);
        }
        syncChartPeriod(inicio);
      }
    } else if (fechaInicio) {
      syncChartPeriod(fechaInicio);
    }
    setDatesReady(true);
    // Sincronizar límites iniciales una sola vez cuando cargan fechas guardadas y rango real en BD
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datesLoaded, rangoLoaded, rango]);

  const handleFechaInicio = (d: Date) => {
    syncChartPeriod(d);
    if (fechaFin && d > fechaFin) {
      setFechaInicio(d);
      setFechaFin(d);
      setRangeMsg("La fecha inicio no puede ser mayor que la fecha fin. Se ajustó automáticamente.");
      return;
    }
    setFechaInicio(d);
    setRangeMsg("");
  };

  const handleFechaFin = (d: Date) => {
    if (fechaInicio && d < fechaInicio) {
      setFechaInicio(d);
      setFechaFin(d);
      syncChartPeriod(d);
      setRangeMsg("La fecha fin no puede ser menor que la fecha inicio. Se ajustó automáticamente.");
      return;
    }
    setFechaFin(d);
    setRangeMsg("");
  };

  const fechaInicioStr = format(fechaInicio, "yyyy-MM-dd");
  const fechaFinStr = format(fechaFin, "yyyy-MM-dd");

  const exportarDashboard = async () => {
    try {
      const response = await axios.get("/dashboard/exportar-excel", {
        params: { fechaInicio: fechaInicioStr, fechaFin: fechaFinStr, anio, mes },
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = "dashboard_export.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error al exportar el dashboard:", error);
      toast({
        title: "Error de Exportación",
        description: "No se pudo descargar el archivo de dashboard.",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    if (!datesReady) return;
    const fetchKpis = async () => {
      try {
        const res = await axios.get<KPIResponse>("/dashboard/tickets", {
          params: { fechaInicio: fechaInicioStr, fechaFin: fechaFinStr },
        });
        setKpis(res.data);
      } catch (err) {
        console.error("Error al cargar KPIs", err);
      }
    };
    fetchKpis();
  }, [fechaInicioStr, fechaFinStr, datesReady]);

  useEffect(() => {
    axios
      .get<number>("/alumno/contar_total")
      .then((res) => setTotalAlumnos(res.data))
      .catch((err) => console.error("Error al cargar total de alumnos", err));
  }, []);

  useEffect(() => {
    if (!datesReady) return;
    const fetchKcal = async () => {
      try {
        const res = await axios.get("/dashboard/calorias", {
          params: { fechaInicio: fechaInicioStr, fechaFin: fechaFinStr },
        });
        setTotalKcal(res.data.totalKcal);
      } catch (err) {
        console.error("Error al cargar total de calorías", err);
      }
    };
    fetchKcal();
  }, [fechaInicioStr, fechaFinStr, datesReady]);

  if (!loaded || !datesReady) return <div className="p-6">Cargando…</div>;

  return (
      <div className="-m-6 min-h-full bg-surface-bg p-4 md:p-6">
    <div className="max-w-[1200px] mx-auto">
      <div className="w-full flex flex-col gap-6">
        {/* Filtros + Botones */}
        <div className="flex items-end justify-between gap-4 mb-1">
          <div className="flex items-end gap-4">
            <DateField
              label="Fecha Inicio"
              value={fechaInicioStr}
              minDate={rango?.fechaMin ?? undefined}
              maxDate={rango?.fechaMax ?? undefined}
              allowedYears={rango?.aniosDisponibles}
              allowedMonthsByYear={rango?.mesesPorAnio}
              onChange={(v) => {
                const d = parse(v, "yyyy-MM-dd", new Date());
                if (isValid(d)) handleFechaInicio(d);
              }}
              className="w-[150px]"
            />
            <DateField
              label="Fecha Fin"
              value={fechaFinStr}
              minDate={rango?.fechaMin ?? undefined}
              maxDate={rango?.fechaMax ?? undefined}
              allowedYears={rango?.aniosDisponibles}
              allowedMonthsByYear={rango?.mesesPorAnio}
              onChange={(v) => {
                const d = parse(v, "yyyy-MM-dd", new Date());
                if (isValid(d)) handleFechaFin(d);
              }}
              className="w-[150px]"
            />
          </div>

          <div className="flex items-center gap-3">
            <AppButton variant="exportReport" size="md" onClick={exportarDashboard}>
              <FileSpreadsheet size={16} /> Exportar Dashboard
            </AppButton>

            <AppButton variant="openModal" size="md" onClick={() => setOpenConfig(true)} title="Configurar KPIs">
              <Settings size={16} />
              Configurar KPIs
            </AppButton>
          </div>
        </div>

        {rangeMsg && <div className="text-xs text-amber-600 -mt-2">{rangeMsg}</div>}

        <ConfigurarKPI
          open={openConfig}
          onOpenChange={setOpenConfig}
          value={config}
          onSave={saveConfig}
          onReset={resetConfig}
        />

        {/* KPIs + Línea */}
        <div className="w-full flex flex-col lg:flex-row gap-6 min-w-0">
          {/* Columna KPI (ancho fijo en desktop) */}
          <div className="w-full lg:max-w-xs shrink-0">
            {totalAlumnos !== null && (
              <div className="bg-surface-card p-4 rounded-xl border border-surface-border shadow-sm mb-4">
                <CardSimple icon={<User size={20} />} title="Total Estudiantes" value={totalAlumnos} />
              </div>
            )}

            {kpis && (
              <div className="bg-surface-card p-4 rounded-xl border border-surface-border shadow-sm mb-4 flex flex-col gap-3">
                <CardKPI
                  title="Tickets Consumidos"
                  value={kpis.totalConsumidos}
                  icon={<Ticket size={20} />}
                  tendencia={trendFromObjective(kpis.totalConsumidos, config.consumidos)}
                />
                <CardKPI
                  title="Tickets Dobles"
                  value={kpis.totalDobles}
                  icon={<Ticket size={20} />}
                  tendencia={trendFromObjective(kpis.totalDobles, config.dobles)}
                />
                <CardKPI
                  title="Tickets Perdidos"
                  value={kpis.totalPerdidos}
                  icon={<Ticket size={20} />}
                  tendencia={trendFromObjective(kpis.totalPerdidos, config.perdidos)}
                />
                <CardKPI
                  title="Tickets No Registrados"
                  value={kpis.totalNoRegistrado}
                  icon={<Ticket size={20} />}
                  tendencia={trendFromObjective(kpis.totalNoRegistrado, config.noRegistrados)}
                />
              </div>
            )}

            {totalKcal !== null && (
              <div className="bg-surface-card p-4 rounded-xl border border-surface-border shadow-sm">
                <CardKPI
                  title="Total Calorías"
                  value={totalKcal}
                  icon={<WiFire className="text-orange-600 text-2xl" />}
                  tendencia={trendFromObjective(totalKcal, config.kcal)}
                />
              </div>
            )}
          </div>

          {/* Columna gráfico (se expande y puede encogerse) */}
          <div className="flex-1 min-w-0">
            <div className="h-[500px]">
              <GraficoLineaScans anio={anio} setAnio={setAnio} mes={mes} setMes={setMes} rangoFechas={rango} />
            </div>
          </div>
        </div>

        {/* Distribuciones (2 columnas responsivas) */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
          <div className="min-w-0 bg-surface-card p-4 rounded-xl border border-surface-border shadow-sm">
            <GraficoDonaFacultades
              fechaInicio={fechaInicio}
              fechaFin={fechaFin}
              onTipoServicioChange={handleTipoServicioChange}
            />
          </div>

          <div className="min-w-0 bg-surface-card p-4 rounded-xl border border-surface-border shadow-sm">
            <GraficoRacionesSemicircular
              fechaInicio={fechaInicioStr}
              fechaFin={fechaFinStr}
              idTipoServicio={idTipoServicio}
              servicioNombre={servicioNombre}
            />
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

