import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Botón de ícono para acciones por fila de tabla (Editar/Eliminar/Info). Bajo peso visual
 * a propósito (se repite en cada fila): color en el ícono, fondo ghost — nunca sólido
 * granate/rojo (design.md §3.3.1).
 *
 * Corrección Fase 8c (2026-07-23): `edit` subió de `text-text-secondary` a
 * `text-graphite-700` — en reposo (sin hover) se veía demasiado pálido para distinguirse
 * a simple vista en tablas densas. `delete` no cambia (`text-danger` ya tenía contraste
 * suficiente). Se agrega `info` para el ícono "ver info" (ⓘ) que antes no tenía variante
 * propia.
 *
 * Mejora pendiente (no implementada aquí): "eliminar" no dispara un modal de confirmación
 * propio — cada pantalla decide si lo necesita.
 */
const rowIconVariants = {
  edit: "text-graphite-700 hover:text-brand-700 hover:bg-surface-hover focus-visible:ring-brand-700",
  delete: "text-danger hover:bg-red-50 focus-visible:ring-danger",
  info: "text-info hover:bg-surface-hover focus-visible:ring-info",
} as const;

export interface RowIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant: keyof typeof rowIconVariants;
  icon: React.ReactNode;
  /** Texto accesible (sr-only) — también se usa como `title` si no se pasa uno explícito. */
  label: string;
}

export const RowIconButton = React.forwardRef<HTMLButtonElement, RowIconButtonProps>(
  ({ className, variant, icon, label, title, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      title={title ?? label}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-xl p-2 transition-colors duration-300 ease-out focus-visible:outline-none focus-visible:ring-2",
        rowIconVariants[variant],
        className,
      )}
      {...props}
    >
      {icon}
      <span className="sr-only">{label}</span>
    </button>
  )
);
RowIconButton.displayName = "RowIconButton";
