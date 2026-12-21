import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Modal único del sistema (design.md §3.9). Construido sobre Radix Dialog (ya es
 * dependencia del repo, no se agrega ninguna nueva) para heredar gratis: cierre con Esc,
 * cierre al hacer click en el overlay, foco atrapado dentro del modal, y bloqueo del
 * scroll de fondo mientras está abierto.
 *
 * Estructura fija: header (título + botón ✕) → body (scrollea si excede alto) → footer
 * (botones a la derecha). El body es el único que scrollea — header y footer quedan fijos.
 */
const sizeClasses = {
  sm: "max-w-[420px]",
  md: "max-w-[560px]",
  lg: "max-w-[720px]",
} as const;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: keyof typeof sizeClasses;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Elemento a enfocar apenas se abre el modal (ej. el primer input del formulario). */
  initialFocusRef?: React.RefObject<HTMLElement>;
  className?: string;
  /**
   * Centra el título en vez del layout por defecto (título a la izquierda, ✕ a la
   * derecha). Excepción puntual — la mayoría de modales usa el default; no cambiar el
   * default global por esto (ver design.md §3.9).
   */
  centerTitle?: boolean;
  /** Centra los botones del footer en vez de alinearlos a la derecha (default). */
  centerFooter?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  size = "md",
  footer,
  children,
  initialFocusRef,
  className,
  centerTitle = false,
  centerFooter = false,
}: ModalProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => {
            if (initialFocusRef?.current) {
              e.preventDefault();
              initialFocusRef.current.focus();
            }
          }}
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-full -translate-x-1/2 -translate-y-1/2 flex-col",
            "mx-4 rounded-xl border border-surface-border bg-surface-card shadow-xl",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
            sizeClasses[size],
            className,
          )}
        >
          {/* Header */}
          <div
            className={cn(
              "gap-3 border-b border-surface-border px-6 py-4",
              centerTitle
                ? "grid grid-cols-[1fr_auto_1fr] items-center"
                : "flex items-center justify-between",
            )}
          >
            {centerTitle && <span aria-hidden />}
            <DialogPrimitive.Title
              className={cn(
                "text-lg font-semibold text-text-primary",
                centerTitle && "text-center",
              )}
            >
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              className={cn(
                "rounded-lg p-1 text-text-secondary transition-colors duration-300 ease-out hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700",
                centerTitle && "justify-self-end",
              )}
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          {/* Body — único elemento que scrollea */}
          <div className="space-y-4 overflow-y-auto p-6">{children}</div>

          {/* Footer */}
          {footer && (
            <div
              className={cn(
                "flex gap-3 border-t border-surface-border px-6 py-4",
                centerFooter ? "justify-center" : "justify-end",
              )}
            >
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
