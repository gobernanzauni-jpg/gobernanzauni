import { useEffect, useState } from "react";

const LS_KEY = "dashboard_dates_v3";

function toYMDLocal(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}


function fromYMDLocal(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function useDashboardDates(
  defaultInicio = new Date(),
  defaultFin = new Date()
) {
  const [fechaInicio, setFechaInicio] = useState<Date>(defaultInicio);
  const [fechaFin, setFechaFin] = useState<Date>(defaultFin);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const { inicio, fin } = JSON.parse(raw) as { inicio?: string; fin?: string };
        if (inicio) setFechaInicio(fromYMDLocal(inicio));
        if (fin) setFechaFin(fromYMDLocal(fin));
      }
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        inicio: toYMDLocal(fechaInicio),
        fin: toYMDLocal(fechaFin),
      })
    );
  }, [fechaInicio, fechaFin, loaded]);

  return { fechaInicio, setFechaInicio, fechaFin, setFechaFin, loaded };
}
