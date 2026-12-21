import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Sistema único de variantes de botón (design.md §3.3.1). El color se elige por lo que
 * hace el botón, nunca por dónde está — "Guardar"/"Confirmar" es siempre `confirm`
 * (naranja), en página o en modal, sin distinción.
 *
 * Corrección Fase 9 (2026-07-23): `secondary` (grafito único para todo lo "de apoyo") se
 * reemplazó por 7 variantes específicas por categoría de acción — exportExcel,
 * exportTemplate, exportReport, search, refresh, navigate, openModal. La regla de fondo
 * no cambia: **una sola variante por tipo de acción** — todo botón de la misma categoría
 * en el sistema comparte color entre sí (ej. las 3 "Descargar Plantilla" del sistema son
 * siempre `exportTemplate`, nunca una mezcla). Lo que cambia es el grano de la categoría:
 * antes "apoyo" era una sola bolsa, ahora son 7 bolsas más específicas.
 *
 * Token de movimiento único: `transition-colors duration-300 ease-out` en la base — no
 * repetir `duration-*` sueltos en el JSX de las pantallas. El anillo de foco no usa esta
 * transición (`transition-colors` no anima `box-shadow`), por lo que aparece de inmediato.
 */
const appButton = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        primary:
          "bg-brand-700 text-white hover:bg-brand-800 focus-visible:ring-brand-700",
        confirm:
          "bg-action-primary text-white hover:bg-action-hover focus-visible:ring-action-primary",
        cancel:
          "bg-graphite-200 text-graphite-800 hover:bg-graphite-300 focus-visible:ring-graphite-700",
        destructive:
          "bg-danger text-white hover:bg-red-700 focus-visible:ring-danger",

        // Categorías específicas — reemplazan a `secondary` (Fase 9)
        exportExcel:
          "bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-600",
        exportTemplate:
          "bg-sky-600 text-white hover:bg-sky-700 focus-visible:ring-sky-600",
        exportReport:
          "bg-purple-600 text-white hover:bg-purple-700 focus-visible:ring-purple-600",
        search:
          "bg-cyan-600 text-white hover:bg-cyan-700 focus-visible:ring-cyan-600",
        refresh:
          "bg-amber-500 text-white hover:bg-amber-600 focus-visible:ring-amber-500",
        navigate:
          "bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:ring-indigo-600",
        openModal:
          "bg-teal-600 text-white hover:bg-teal-700 focus-visible:ring-teal-600",
      },
      size: {
        sm: "h-9 px-3 text-sm", // toggles de orden (§3.10.2), acciones compactas de fila
        md: "px-5 py-2.5 text-sm",
        lg: "px-6 py-3 text-base", // Recepción / Inscripción
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface AppButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof appButton> {}

export const AppButton = React.forwardRef<HTMLButtonElement, AppButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(appButton({ variant, size }), className)}
      {...props}
    />
  ),
);
AppButton.displayName = "AppButton";
