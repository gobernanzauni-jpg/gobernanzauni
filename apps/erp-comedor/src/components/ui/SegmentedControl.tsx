import { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Control segmentado (design.md §3.10): opciones mutuamente excluyentes visibles a la
 * vez (pestañas, filtros de tipo Todos/Hoy/Próximos/Pasados). Mismo lenguaje de "pill
 * activa granate" que el Sidebar (§3.7) para que el sistema sea coherente de arriba a
 * abajo.
 *
 * No confundir con un toggle de orden (un solo botón que cicla un criterio) — ese caso
 * usa `AppButton variant="refresh" size="sm"` con ícono de dirección, no este
 * componente. Ver §3.10 para la distinción completa.
 */
export interface SegmentedControlOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex gap-1 rounded-xl border border-surface-border bg-surface-muted p-1",
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm transition-colors duration-300 ease-out",
              active
                ? "bg-brand-700 text-white font-semibold shadow-sm"
                : "text-text-secondary hover:bg-surface-hover hover:text-text-primary",
            )}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
