import { useEffect, useState, useCallback } from "react";
import { Download } from "lucide-react";
import axios from "../api/axiosConfig";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TurnoBadge } from "@/components/ui/TurnoBadge";
import { DateField } from "@/components/ui/DateField";
import { useRangoFechas } from "@/hooks/useRangoFechas";
import { AppButton } from "@/components/ui/AppButton";
import { FieldSelect, FieldInput } from "@/components/ui/Field";

// ── Tipos ──────────────────────────────────────────────────────────────────
interface HistorialTicketDTO {
  historialId: number;
  ticketId: number;
  codAlumno: string;
  nombreCompleto: string;
  servicio: string;
  area: string;
  turno: number;
  estado: string;
  fechaGeneracion: string;
}

interface PageResponse {
  content: HistorialTicketDTO[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

interface TipoServicio {
  id: number;
  nombre: string;
}

interface Area {
  id: number;
  area: string;
}

interface EstadoTicket {
  id: number;
  estado: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────
function formatFecha(fechaStr: string | null): string {
  if (!fechaStr) return "-";
  const d = new Date(fechaStr);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// ── Componente principal ───────────────────────────────────────────────────
const HistorialTickets = () => {
  // Filtros
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [servicioId, setServicioId] = useState<string>("");
  const [areaId, setAreaId] = useState<string>("");
  const [estadoId, setEstadoId] = useState<string>("");
  const [codigo, setCodigo] = useState("");

  // Datos de filtros
  const [servicios, setServicios] = useState<TipoServicio[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [estados, setEstados] = useState<EstadoTicket[]>([]);

  // Tabla
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse | null>(null);
  const [loadingTabla, setLoadingTabla] = useState(false);
  const { rango, loaded: rangoLoaded } = useRangoFechas("/historial/rango-fechas");
  const [datesReady, setDatesReady] = useState(false);

  // Excel
  const [loadingExcel, setLoadingExcel] = useState(false);


  // ── Cargar opciones de filtros ──────────────────────────────────────────
  useEffect(() => {
    axios
      .get("/tipo_servicio/obtener")
      .then((r) => setServicios(r.data))
      .catch((err) => console.error("Error cargando servicios:", err));
    axios
      .get("/area/activos")
      .then((r) => setAreas(r.data))
      .catch((err) => console.error("Error cargando áreas:", err));
    axios
      .get("/estado_ticket/obtener")
      .then((r) =>
        setEstados(
          (r.data as EstadoTicket[]).filter((e) => e.estado !== "Anulado")
        )
      )
      .catch((err) => console.error("Error cargando estados:", err));
  }, []);

  // ── Cargar historial ────────────────────────────────────────────────────
  const cargarHistorial = useCallback(
    async (targetPage: number) => {
      setLoadingTabla(true);
      try {
        const params: Record<string, string | number> = {
          page: targetPage,
          size: 10,
        };
        if (fechaInicio) params.fechaInicio = fechaInicio;
        if (fechaFin) params.fechaFin = fechaFin;
        if (servicioId) params.servicioId = Number(servicioId);
        if (areaId) params.areaId = Number(areaId);
        if (estadoId) params.estadoId = Number(estadoId);
        if (codigo.trim()) params.codigo = codigo.trim();

        const r = await axios.get("/historial/tickets", { params });
        setData(r.data);
      } finally {
        setLoadingTabla(false);
      }
    },
    [fechaInicio, fechaFin, servicioId, areaId, estadoId, codigo]
  );

  // Inicializar con los últimos 7 días con datos para evitar escaneo completo al abrir
  useEffect(() => {
    if (!rangoLoaded) return;
    if (rango?.fechaMax && !fechaInicio && !fechaFin) {
      const maxD = new Date(`${rango.fechaMax}T00:00:00`);
      const minD = rango.fechaMin ? new Date(`${rango.fechaMin}T00:00:00`) : maxD;
      const startD = new Date(maxD);
      startD.setDate(startD.getDate() - 6);
      const clampedStart = startD < minD ? minD : startD;
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      setFechaInicio(fmt(clampedStart));
      setFechaFin(rango.fechaMax);
    }
    setDatesReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangoLoaded, rango]);

  // Al cambiar filtros volver a página 0
  useEffect(() => {
    if (!datesReady) return;
    setPage(0);
    cargarHistorial(0);
  }, [datesReady, fechaInicio, fechaFin, servicioId, areaId, estadoId, codigo]); // eslint-disable-line react-hooks/exhaustive-deps

  const irAPagina = (p: number) => {
    setPage(p);
    cargarHistorial(p);
  };

  // ── Descarga Excel ──────────────────────────────────────────────────────
  const descargarExcel = async () => {
    setLoadingExcel(true);
    try {
      const params: Record<string, string | number> = {};
      if (fechaInicio) params.fechaInicio = fechaInicio;
      if (fechaFin) params.fechaFin = fechaFin;
      if (servicioId) params.servicioId = Number(servicioId);
      if (areaId) params.areaId = Number(areaId);
      if (estadoId) params.estadoId = Number(estadoId);
      if (codigo.trim()) params.codigo = codigo.trim();

      const r = await axios.get("/historial/tickets/excel", {
        params,
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(new Blob([r.data]));
      const link = document.createElement("a");
      link.href = url;
      const rango = fechaInicio || fechaFin
        ? `${fechaInicio || ""}${fechaInicio && fechaFin ? "_a_" : ""}${fechaFin || ""}`
        : new Date().toISOString().slice(0, 10);
      link.setAttribute("download", `Historial_Tickets_${rango}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } finally {
      setLoadingExcel(false);
    }
  };

  // ── Columnas del DataTable ───────────────────────────────────────────────
  const columns: Column<HistorialTicketDTO>[] = [
    { key: "ticketId", header: "N° Ticket", width: "8%", className: "text-text-primary font-medium" },
    { key: "codAlumno", header: "Código", width: "11%", className: "font-bold text-text-primary" },
    {
      key: "nombreCompleto",
      header: "Estudiante",
      width: "22%",
      className: "font-semibold text-text-primary overflow-hidden text-ellipsis whitespace-nowrap",
    },
    {
      key: "servicio",
      header: "Servicio",
      width: "11%",
      className: "text-text-primary font-medium overflow-hidden text-ellipsis whitespace-nowrap",
    },
    {
      key: "area",
      header: "Área",
      width: "10%",
      align: "center",
      className: "text-text-primary font-medium overflow-hidden text-ellipsis whitespace-nowrap",
    },
    {
      key: "turno",
      header: "Turno",
      width: "7%",
      align: "center",
      accessor: (item) => <TurnoBadge turno={item.turno} />,
    },
    {
      key: "estado",
      header: "Estado",
      width: "13%",
      accessor: (item) => <StatusBadge estado={item.estado} />,
    },
    {
      key: "fechaGeneracion",
      header: "Fecha y hora",
      width: "18%",
      className: "text-text-secondary font-medium",
      accessor: (item) => formatFecha(item.fechaGeneracion),
    },
  ];

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="bg-surface-bg min-h-screen p-6">
      {/* Título */}
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-brand-700">Historial de Tickets</h1>
        <p className="text-sm text-text-secondary mt-1">
          Bitácora completa de registros y cambios de estado
        </p>
      </div>

      {/* Filtros */}
      <div className="bg-surface-card rounded-xl border border-surface-border p-4 mb-5">
        {/* Fila 1 */}
        <div className="flex gap-3 flex-wrap mb-3">
          <div className="w-[160px]">
            <DateField
              label="Fecha inicio"
              value={fechaInicio}
              minDate={rango?.fechaMin ?? undefined}
              maxDate={rango?.fechaMax ?? undefined}
              allowedYears={rango?.aniosDisponibles}
              allowedMonthsByYear={rango?.mesesPorAnio}
              onChange={setFechaInicio}
            />
          </div>

          <div className="w-[160px]">
            <DateField
              label="Fecha fin"
              value={fechaFin}
              minDate={rango?.fechaMin ?? undefined}
              maxDate={rango?.fechaMax ?? undefined}
              allowedYears={rango?.aniosDisponibles}
              allowedMonthsByYear={rango?.mesesPorAnio}
              onChange={setFechaFin}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Servicio</label>
            <FieldSelect
              value={servicioId}
              onChange={(e) => setServicioId(e.target.value)}
              className="h-10 min-w-[160px]"
            >
              <option value="">Todos</option>
              {servicios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </FieldSelect>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Área</label>
            <FieldSelect
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              className="h-10 min-w-[160px]"
            >
              <option value="">Todas</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.area}
                </option>
              ))}
            </FieldSelect>
          </div>
        </div>

        {/* Fila 2 */}
        <div className="flex gap-3 flex-wrap items-end">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Estado</label>
            <FieldSelect
              value={estadoId}
              onChange={(e) => setEstadoId(e.target.value)}
              className="h-10 min-w-[160px]"
            >
              <option value="">Todos</option>
              {estados.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.estado}
                </option>
              ))}
            </FieldSelect>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Código estudiante</label>
            <FieldInput
              type="text"
              placeholder="Buscar código..."
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className="h-10 min-w-[160px]"
            />
          </div>

          <AppButton
            variant="exportExcel"
            className="h-10"
            onClick={descargarExcel}
            disabled={loadingExcel}
          >
            <Download className="h-4 w-4" />
            {loadingExcel ? "Descargando..." : "Descargar Excel"}
          </AppButton>
        </div>
      </div>

      {/* Tabla */}
      <DataTable<HistorialTicketDTO>
        columns={columns}
        data={data?.content ?? []}
        keyField="historialId"
        loading={loadingTabla}
        emptyMessage="No hay registros para los filtros seleccionados"
        rowClassName={(item) =>
          item.estado === "Sin consumir" ? "bg-amber-50" : undefined
        }
        pagination={
          data
            ? {
                page: data.number,
                pageSize: data.size,
                total: data.totalElements,
                onPageChange: irAPagina,
              }
            : undefined
        }
      />
    </div>
  );
};

export default HistorialTickets;
