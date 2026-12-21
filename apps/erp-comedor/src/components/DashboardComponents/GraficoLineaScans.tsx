import { useEffect, useState } from "react";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  LineElement,
  CategoryScale,
  LinearScale,
  PointElement,
  Tooltip,
  Filler,
  Legend,
} from "chart.js";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { ScanLine } from "lucide-react";
// Asegúrate de que la ruta a tu configuración de axios sea correcta
import axios from "../../api/axiosConfig";
import type { RangoFechas } from "@/hooks/useRangoFechas";

ChartJS.register(
  LineElement,
  CategoryScale,
  LinearScale,
  PointElement,
  Tooltip,
  Filler,
  Legend
);

// --- Interfaces (sin cambios) ---
interface ScanData {
  fecha: string;
  totalScans: number;
}
interface TipoServicio {
  id: number;
  nombre: string;
}
interface Facultad {
  id: number;
  nombre: string;
  abreviatura: string;
}
interface Props {
  anio: string;
  setAnio: (valor: string) => void;
  mes: string;
  setMes: (valor: string) => void;
  rangoFechas?: RangoFechas | null;
}

const meses = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat("es-PE", { month: "long" }).format(new Date(2025, i, 1))
);

export default function GraficoLineaScans({ anio, setAnio, mes, setMes, rangoFechas }: Props) {
  const years = rangoFechas?.aniosDisponibles?.length
    ? rangoFechas.aniosDisponibles
    : [Number(anio) || 2025];
  const mesesPermitidos = rangoFechas?.mesesPorAnio?.[anio];
  const monthIndexes =
    mesesPermitidos && mesesPermitidos.length > 0
      ? mesesPermitidos
      : meses.map((_, i) => i + 1);

  useEffect(() => {
    if (!rangoFechas?.aniosDisponibles?.length) return;
    if (!rangoFechas.aniosDisponibles.includes(Number(anio))) {
      const ultimoAnio = String(
        rangoFechas.aniosDisponibles[rangoFechas.aniosDisponibles.length - 1],
      );
      setAnio(ultimoAnio);
      return;
    }
    const validMonths = rangoFechas.mesesPorAnio?.[anio];
    if (validMonths && validMonths.length > 0 && !validMonths.includes(Number(mes))) {
      setMes(String(validMonths[validMonths.length - 1]));
    }
  }, [anio, mes, rangoFechas, setAnio, setMes]);
  const [data, setData] = useState<ScanData[]>([]);
  const [tiposServicio, setTiposServicio] = useState<TipoServicio[]>([]);
  const [idTipoServicio, setIdTipoServicio] = useState<number | null>(null);
  const [facultades, setFacultades] = useState<Facultad[]>([]);
  const [abreviatura, setAbreviatura] = useState("Todas");

  useEffect(() => {
    // --- CORRECCIÓN: Se añade manejo de errores a las peticiones iniciales ---
    axios.get<TipoServicio[]>("/programacion/obtenerTiposDeServicio")
      .then(res => {
        setTiposServicio(res.data);
        if (res.data.length > 0) setIdTipoServicio(res.data[0].id);
      })
      .catch(err => console.error("Error al obtener tipos de servicio:", err));

    axios.get<Facultad[]>("/facultad/obtener_todas")
      .then(res => {
        const conTodas = [{ id: 0, nombre: "Todas", abreviatura: "Todas" }, ...res.data];
        setFacultades(conTodas);
      })
      .catch(err => console.error("Error al obtener facultades:", err));
  }, []);

  const fetchData = async (anio: string, mes: string, idTipoServicio: number, abreviatura: string) => {
    try {
      const res = await axios.get("/dashboard/scans-por-dia", {
        params: { anio, mes, idTipoServicio, abreviatura }
      });
      setData(res.data);
    } catch (error) {
      console.error("Error al cargar gráfico de scans", error);
      setData([]);
    }
  };

  useEffect(() => {
    if (idTipoServicio !== null) {
      fetchData(anio, mes, idTipoServicio, abreviatura);
    }
  }, [anio, mes, idTipoServicio, abreviatura]);

  const totalMes = data.reduce((acc, cur) => acc + cur.totalScans, 0);

  const chartData = {
    labels: data.map((item) => item.fecha.slice(8).padStart(2, "0")),
    datasets: [
      {
        label: "Scans",
        data: data.map((item) => item.totalScans),
        fill: true,
        borderColor: "#16a34a",
        backgroundColor: "rgba(34,197,94,0.2)",
        tension: 0.3,
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: "#16a34a",
        pointBorderWidth: 1,
      },
    ],
  };
  
  const chartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index" as const,
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          position: "nearest" as const,
          yAlign: "top" as const,
          backgroundColor: "#1e1e2f",
          titleColor: "#fff",
          bodyColor: "#fff",
        },
        datalabels: { display: false },
      },
      scales: {
        x: {
          title: { display: true, text: "Día del Mes" },
          grid: { display: false },
          ticks: {
            autoSkip: false,
            maxRotation: 0,
            minRotation: 0,
          },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: "Scanners" },
          ticks: { stepSize: 100 },
        },
      },
  };

  return (
    <div className="bg-indigo-50 rounded-lg p-4 w-full shadow-sm border border-blue-200">
      <h2 className="text-lg font-bold text-gray-800 mb-2 text-center">
        Scanners por Día
      </h2>
      <div className="flex flex-wrap justify-end items-center mb-3 gap-2">
        <Select value={anio} onValueChange={setAnio}>
          <SelectTrigger className="w-[100px] text-sm font-medium bg-white text-black focus:ring-2 focus:ring-field-focus rounded-md border border-gray-300 shadow-sm">
             {/* CORRECCIÓN: Se añade el placeholder para mostrar el valor seleccionado */}
            <SelectValue placeholder="Año" />
          </SelectTrigger>
          <SelectContent className="bg-white text-black border shadow-md">
            {years.map((year) => (
              <SelectItem key={year} value={year.toString()}>
                {year}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={mes} onValueChange={setMes}>
          <SelectTrigger className="w-[140px] text-sm font-medium bg-white text-black focus:ring-2 focus:ring-field-focus rounded-md border border-gray-300 shadow-sm">
            <SelectValue placeholder="Mes" />
          </SelectTrigger>
          <SelectContent className="bg-white text-black border shadow-md">
            {monthIndexes.map((m) => {
              const nombre = meses[m - 1];
              return (
                <SelectItem key={m} value={m.toString()}>
                  {nombre.charAt(0).toUpperCase() + nombre.slice(1)}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        <select
          className="border border-gray-300 bg-white text-black rounded-md px-3 py-1 text-sm"
          value={idTipoServicio ?? ""}
          onChange={(e) => setIdTipoServicio(Number(e.target.value))}
        >
          {tiposServicio.map((servicio) => (
            <option key={servicio.id} value={servicio.id}>
              {servicio.nombre}
            </option>
          ))}
        </select>

        <select
          className="border border-gray-300 bg-white text-black rounded-md px-3 py-1 text-sm"
          value={abreviatura}
          onChange={(e) => setAbreviatura(e.target.value)}
        >
          {facultades.map((f) => (
            <option key={f.abreviatura} value={f.abreviatura}>
              {f.abreviatura === "Todas" ? "TODAS" : f.abreviatura}
            </option>
          ))}
        </select>
      </div>

      {data.length === 0 ? (
        <div className="h-[320px] flex items-center justify-center bg-white border rounded-md text-gray-600 text-sm">
          No hay registros de scanners para los filtros seleccionados.
        </div>
      ) : (
        <>
          <div className="h-[320px] w-full rounded-md bg-white px-2 py-2">
            <Line data={chartData} options={chartOptions} />
          </div>

          <div className="text-right text-sm text-gray-800 mt-2 flex justify-end items-center gap-1">
            <ScanLine size={16} className="text-green-600" />
            <span>Total en {meses[parseInt(mes) - 1]} {anio}:</span>
            <span className="font-bold text-black">
              {totalMes.toLocaleString()} scanners
            </span>
          </div>
        </>
      )}
    </div>
  );
}