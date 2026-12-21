import { useEffect, useState } from "react";
import axios from "../api/axiosConfig";

export interface RangoFechas {
  fechaMin: string | null;
  fechaMax: string | null;
  aniosDisponibles: number[];
  mesesPorAnio: Record<string, number[]>;
}

export function useRangoFechas(endpoint: string) {
  const [rango, setRango] = useState<RangoFechas | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    axios
      .get<RangoFechas>(endpoint)
      .then((res) => {
        if (active) setRango(res.data);
      })
      .catch((err) => {
        console.error(`Error cargando rango de fechas (${endpoint}):`, err);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [endpoint]);

  return { rango, loaded };
}
