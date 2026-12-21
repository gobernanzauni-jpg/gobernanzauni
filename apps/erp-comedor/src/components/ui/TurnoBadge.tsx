import { cn } from "@/lib/utils";

interface TurnoBadgeProps {
  turno: number;
  className?: string;
}

/** Badge de turno (pill verde "T1", "T2", ...), estándar del sistema. */
export function TurnoBadge({ turno, className }: TurnoBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-lg bg-action-secondary px-2 py-0.5 text-xs font-bold text-white",
        className,
      )}
    >
      T{turno}
    </span>
  );
}
