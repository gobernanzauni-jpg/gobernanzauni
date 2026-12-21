import { useEffect, useState, useRef } from "react";
import axios from "../../api/axiosConfig"; 
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  ChartOptions,
} from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { Doughnut } from "react-chartjs-2";
import { format } from "date-fns";

ChartJS.register(ArcElement, Tooltip, Legend, ChartDataLabels);

interface TipoServicio {
  id: number;
  nombre: string;
}

interface FacultadData {
  facultad: string;
  abreviatura: string;
  totalScanners: number;
}

interface Props {
  fechaInicio: Date;
  fechaFin: Date;
  onTipoServicioChange: (id: number, nombre?: string) => void;
}

export default function GraficoDonaFacultades({
  fechaInicio,
  fechaFin,
  onTipoServicioChange,
}: Props) {
  const [tiposServicio, setTiposServicio] = useState<TipoServicio[]>([]);
  const [idTipoServicio, setIdTipoServicio] = useState<number | null>(null);
  const [dataFacultades, setDataFacultades] = useState<FacultadData[]>([]);
  const chartRef = useRef<any>(null);

  useEffect(() => {
    // --- 2. URL SIMPLIFICADA ---
    // axios usará la baseURL 'http://localhost:8080/api' automáticamente.
    axios
      .get<TipoServicio[]>("/programacion/obtenerTiposDeServicio")
      .then((res) => {
        setTiposServicio(res.data);
        if (res.data.length > 0) {
          const defaultId = res.data[0].id;
          setIdTipoServicio(defaultId);
          onTipoServicioChange(defaultId, res.data[0].nombre);
        }
      })
      .catch(err => console.error("Error al obtener tipos de servicio:", err));
  }, [onTipoServicioChange]); // Añadida dependencia para el hook

  useEffect(() => {
    if (!idTipoServicio) return;
    
    // --- 2. URL SIMPLIFICADA ---
    axios
      .get<FacultadData[]>("/dashboard/facultades", {
        params: {
          fechaInicio: format(fechaInicio, "yyyy-MM-dd"),
          fechaFin: format(fechaFin, "yyyy-MM-dd"),
          idTipoServicio,
        },
      })
      .then((res) => setDataFacultades(res.data))
      .catch(err => console.error("Error al obtener datos de facultades:", err));
  }, [fechaInicio, fechaFin, idTipoServicio]);

  // (El resto de tu componente no necesita ningún cambio)
  const handleTipoServicioChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newId = Number(e.target.value);
    const encontrado = tiposServicio.find((s) => s.id === newId);
    setIdTipoServicio(newId);
    onTipoServicioChange(newId, encontrado?.nombre);
  };

  const chartData = {
    labels: dataFacultades.map((d) => d.facultad),
    datasets: [
      {
        data: dataFacultades.map((d) => d.totalScanners),
        backgroundColor: [
          "#60A5FA", "#F87171", "#34D399", "#FBBF24", "#C084FC",
          "#F472B6", "#A3E635", "#FACC15", "#FDA4AF", "#818CF8", "#FCD34D",
        ],
        borderWidth: 1,
      },
    ],
  };

  const totalScanners = dataFacultades.reduce((sum, f) => sum + f.totalScanners, 0);

  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    cutout: "65%",
    plugins: {
      datalabels: {
        color: "#000",
        font: { weight: "bold", size: 14 },
        formatter: (value: number) => value.toLocaleString(),
      },
      tooltip: {
        callbacks: {
          label: function (context) {
            const facultad = chartData.labels?.[context.dataIndex] || "";
            const value = context.formattedValue;
            return `${facultad}: ${value}`;
          },
          title: () => "",
        },
      },
      legend: { display: false },
    },
  };

  return (
    <div className="w-full bg-indigo-50 p-4 rounded-lg">
      <h2 className="text-lg font-bold text-gray-800 mb-2 text-center">
        Scanners por servicio y facultad
      </h2>

      <div className="mb-4">
        <label className="text-sm font-bold text-gray-700 mr-2">Servicio:</label>
        <select
          className="border border-gray-300 bg-white text-black rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-field-focus focus:border-field-focus"
          value={idTipoServicio ?? ""}
          onChange={handleTipoServicioChange}
        >
          {tiposServicio.map((servicio) => (
            <option key={servicio.id} value={servicio.id}>
              {servicio.nombre}
            </option>
          ))}
        </select>
      </div>

      {dataFacultades.length === 0 ? (
        <div className="h-[300px] flex items-center justify-center bg-white border rounded-md text-gray-600 text-sm text-center px-4">
          No hay registros de scanners para el rango de fechas y servicio seleccionados.
        </div>
      ) : (
        <div className="flex flex-col items-center">
          <div className="w-full flex justify-center overflow-visible">
            <div className="w-full max-w-lg h-[300px] relative">
              <Doughnut
                ref={chartRef}
                data={chartData}
                options={{ ...options, maintainAspectRatio: false }}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-sm font-bold text-black">Total Scanners</span>
                <span className="text-xl font-bold text-black">{totalScanners.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2 mt-6 text-sm text-gray-800">
            {dataFacultades.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{
                    backgroundColor: chartData.datasets[0].backgroundColor[index],
                  }}
                />
                <span>{item.abreviatura}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}