import { useEffect, useState, useRef } from "react";
import { Doughnut } from "react-chartjs-2";
import axios from "../../api/axiosConfig";
import {
  Chart,
  ArcElement,
  Tooltip,
  Legend,
  ChartOptions,
} from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";

Chart.register(ArcElement, Tooltip, Legend, ChartDataLabels);

interface RacionesData {
  totalRacionesPresencial: number;
  totalRacionesVirtual: number;
  totalRacionesProgLibre: number;
}

interface Props {
  fechaInicio: string;
  fechaFin: string;
  idTipoServicio: number | null;
  servicioNombre?: string;
}

export default function GraficoRacionesSemicircular({
  fechaInicio,
  fechaFin,
  idTipoServicio,
  servicioNombre,
}: Props) {
  const [datos, setDatos] = useState<RacionesData | null>(null);
  const chartRef = useRef<any>(null);

  useEffect(() => {
    if (!idTipoServicio) return;

    const fetchRaciones = async () => {
      try {
        // --- 2. REEMPLAZO DE FETCH POR AXIOS ---
        const response = await axios.get<RacionesData>("/dashboard/raciones", {
          params: {
            fechaInicio,
            fechaFin,
            idTipoServicio,
          },
        });
        setDatos(response.data); // En axios, la respuesta ya está en .data
      } catch (err) {
        console.error("Error al obtener raciones", err);
        setDatos(null); // Limpia los datos en caso de error
      }
    };

    fetchRaciones();
  }, [fechaInicio, fechaFin, idTipoServicio]);

  if (!datos) {
    // Muestra un mensaje de carga o de error en lugar de null para una mejor UX
    return (
        <div className="w-full bg-indigo-50 p-4 rounded-lg flex items-center justify-center h-full">
            <p className="text-gray-500">Cargando datos de raciones...</p>
        </div>
    );
  }

  const total =
    datos.totalRacionesPresencial +
    datos.totalRacionesVirtual +
    datos.totalRacionesProgLibre;

  // 🟨 Configuración de gráfico
  const chartData = {
    labels: ["Presencial", "Virtual", "Libre"],
    datasets: [
      {
        data: [
          datos.totalRacionesPresencial,
          datos.totalRacionesVirtual,
          datos.totalRacionesProgLibre,
        ],
        backgroundColor: ["#3B82F6", "#FACC15", "#F87171"],
        borderWidth: 0,
        circumference: 180,
        rotation: 270,
        cutout: "70%",
      },
    ],
  };

  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    plugins: {
      datalabels: {
        color: "#000",
        font: { weight: "bold", size: 14 },
        formatter: (value: number) => value.toLocaleString(),
      },
      legend: {
        display: false,
      },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const label = ctx.label || "";
            const value = ctx.raw || 0;
            return `${label}: ${value.toLocaleString()} raciones`;
          },
        },
      },
    },
  };

  return (
    <div className="w-full bg-indigo-50 p-4 rounded-lg">
      <h2 className="text-lg font-bold text-gray-800 mb-1 text-center">
        Distribución por Tipo de Ración
      </h2>
      {servicioNombre && (
        <p className="text-xs font-medium text-gray-600 text-center mb-2">
          Servicio: <span className="font-semibold text-gray-800">{servicioNombre}</span>
        </p>
      )}

      {total === 0 ? (
        <div className="h-[300px] flex items-center justify-center bg-white border rounded-md text-gray-600 text-sm text-center px-4">
          No hay raciones programadas para el rango de fechas y servicio seleccionados.
        </div>
      ) : (
        <>
          <div className="flex justify-center overflow-visible">
            <div className="w-full max-w-md h-[300px] relative">
              <Doughnut
                ref={chartRef}
                data={chartData}
                options={{
                  ...options,
                  maintainAspectRatio: false,
                }}
                plugins={[ChartDataLabels]}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-sm font-bold text-black">Total</span>
                <span className="text-xl font-bold text-black">{total.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-center gap-4 mt-4 text-sm text-gray-700">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500" />
              <span>Presencial</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-yellow-400" />
              <span>Virtual</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-400" />
              <span>Libre</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}