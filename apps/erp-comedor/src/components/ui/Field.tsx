import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Sistema de campos de formulario (design.md §2.1), formalizado a partir de la
 * referencia visual de Registrar Estudiante. Reemplaza inputs/selects con relleno suelto
 * e inconsistente (algunos `bg-slate-100`, otros `bg-white`) por un relleno y alto únicos.
 *
 * Desde la fase que levantó la exclusión de Programar Servicio e Inscripción, estas dos
 * pantallas también migran a este sistema (antes usaban los componentes shadcn
 * `@/components/ui/input`/`label` sin tocar, ver design.md §4 para el detalle).
 */
/**
 * Foco: el ring y el border usan el MISMO color sólido (sin opacidades distintas) para
 * que se lean como una sola línea más gruesa, no como dos líneas separadas — bug
 * corregido en Fase 7 (antes el ring iba a 40% de opacidad sobre un border sólido, y
 * además el color era el granate de marca, que se leía como estado de error).
 *
 * Radio: sube de `rounded-lg` a `rounded-xl` para seguir la misma escala que `AppButton`
 * (Fase 8b/10) — campos y botones comparten un solo lenguaje visual de esquinas.
 */
const fieldClasses =
  "w-full h-10 px-3.5 text-sm rounded-xl bg-field-bg border border-field-border text-text-primary " +
  "placeholder:text-text-muted focus:outline-none focus:border-field-focus focus:ring-2 focus:ring-field-focus " +
  "transition-colors duration-300 ease-out disabled:bg-surface-muted disabled:text-text-muted disabled:cursor-not-allowed";

const fieldTextareaClasses =
  "w-full min-h-[96px] px-3.5 py-2.5 text-sm rounded-xl bg-field-bg border border-field-border text-text-primary " +
  "placeholder:text-text-muted focus:outline-none focus:border-field-focus focus:ring-2 focus:ring-field-focus " +
  "transition-colors duration-300 ease-out disabled:bg-surface-muted disabled:text-text-muted disabled:cursor-not-allowed";

export interface FieldLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  /** Muestra el asterisco de campo obligatorio. */
  required?: boolean;
}

export const FieldLabel = React.forwardRef<HTMLLabelElement, FieldLabelProps>(
  ({ className, required, children, ...props }, ref) => (
    <label ref={ref} className={cn("mb-1.5 block text-sm font-semibold text-text-primary", className)} {...props}>
      {children}
      {required && <span className="text-danger"> *</span>}
    </label>
  )
);
FieldLabel.displayName = "FieldLabel";

export interface FieldInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const FieldInput = React.forwardRef<HTMLInputElement, FieldInputProps>(
  ({ className, error, ...props }, ref) => (
    <input ref={ref} className={cn(fieldClasses, error && "border-danger", className)} {...props} />
  )
);
FieldInput.displayName = "FieldInput";

export interface FieldSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const FieldSelect = React.forwardRef<HTMLSelectElement, FieldSelectProps>(
  ({ className, error, children, ...props }, ref) => (
    <select ref={ref} className={cn(fieldClasses, error && "border-danger", className)} {...props}>
      {children}
    </select>
  )
);
FieldSelect.displayName = "FieldSelect";

export interface FieldTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const FieldTextarea = React.forwardRef<HTMLTextAreaElement, FieldTextareaProps>(
  ({ className, error, ...props }, ref) => (
    <textarea ref={ref} className={cn(fieldTextareaClasses, error && "border-danger", className)} {...props} />
  )
);
FieldTextarea.displayName = "FieldTextarea";

/** Slot de error de campo — nunca un toast, siempre debajo del input que falló. */
export function FieldError({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-danger">{children}</p>;
}
