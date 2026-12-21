import { cn } from "@/lib/utils";

/** Estilos por estado de ticket, extraídos del patrón de Historial de Tickets. */
const ESTADO_STYLES: Record<string, string> = {
  "Sin consumir": "bg-amber-100 text-amber-800",
  Consumido: "bg-green-100 text-green-800",
  Dobleteado: "bg-blue-100 text-blue-800",
  "No registrado": "bg-surface-muted text-text-secondary",
  "PL consumido": "bg-purple-100 text-purple-800",
  "PL dobleteado": "bg-purple-200 text-purple-900",
  Tripleteado: "bg-indigo-100 text-indigo-800",
};

const DEFAULT_STYLE = "bg-surface-muted text-text-secondary";

interface StatusBadgeProps {
  /** Texto del estado tal como llega del backend, ej. "Sin consumir", "PL dobleteado". */
  estado: string;
  className?: string;
}

/** Badge de estado de ticket. Mapea el texto del estado a su color estándar. */
export function StatusBadge({ estado, className }: StatusBadgeProps) {
  const colorClass = ESTADO_STYLES[estado] ?? DEFAULT_STYLE;

  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        colorClass,
        className,
      )}
    >
      {estado}
    </span>
  );
}
