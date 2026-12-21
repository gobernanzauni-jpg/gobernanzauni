import { useEffect, useState } from "react";

export type Objetivo = {
  tipo: "min" | "max"; // cómo se evalúa el KPI
  valor: number;       // meta numérica
};

export type KPIConfig = {
  consumidos: Objetivo;      // Tickets Consumidos
  dobles: Objetivo;          // Tickets Dobles
  perdidos: Objetivo;        // Tickets Perdidos
  noRegistrados: Objetivo;   // Tickets No Registrados
  kcal: Objetivo;            // Total Calorías
};

const LS_KEY = "kpiConfig:v2";

export const DEFAULT_CONFIG: KPIConfig = {
  consumidos: { tipo: "min", valor: 15000 },
  dobles: { tipo: "max", valor: 50 },
  perdidos: { tipo: "max", valor: 50 },
  noRegistrados: { tipo: "max", valor: 300 },
  kcal: { tipo: "min", valor: 10000 },
};

export function useKpiConfig() {
  const [config, setConfig] = useState<KPIConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // merge para compatibilidad hacia adelante
        setConfig({ ...DEFAULT_CONFIG, ...parsed });
      }
    } catch (e) {
      console.warn("No se pudo leer kpiConfig de localStorage", e);
    } finally {
      setLoaded(true);
    }
  }, []);

  const saveConfig = (next: KPIConfig) => {
    setConfig(next);
    localStorage.setItem(LS_KEY, JSON.stringify(next));
  };

  const resetConfig = () => {
    setConfig(DEFAULT_CONFIG);
    localStorage.setItem(LS_KEY, JSON.stringify(DEFAULT_CONFIG));
  };

  // util para evaluar tendencia según objetivo
  const trendFromObjective = (valor: number, obj: Objetivo) => {
    if (obj.tipo === "min") {
      return valor >= obj.valor ? "up" : "down";
    }
    // tipo === "max"
    return valor > obj.valor ? "down" : "up";
  };

  return { config, saveConfig, resetConfig, loaded, trendFromObjective };
}
