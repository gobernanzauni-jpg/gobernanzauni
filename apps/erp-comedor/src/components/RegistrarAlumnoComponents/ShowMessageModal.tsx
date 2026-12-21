import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogOverlay,
} from "@/components/ui/dialog";
import { AppButton } from "@/components/ui/AppButton";
import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

interface Props {
  open: boolean;
  message: string;
  loading: boolean;
  onClose: () => void;
  title?: string;
  previewFilas?: number[];   
  totalErrores?: number;     
  onVerMas?: () => void;     
}

export default function ShowMessageModal({
  open,
  message,
  loading,
  onClose,
  title = "Procesando…",
  previewFilas = [],
  totalErrores = 0,
  onVerMas,
}: Props) {
  const trimmed = (message ?? "").trim();
  const isError = !loading && /^error:/i.test(trimmed);
  const hayErrores = !loading && totalErrores > 0;

  const previewTexto =
    previewFilas.length > 0
      ? `Filas: ${previewFilas.slice(0, 5).join(", ")}${totalErrores > previewFilas.length ? " …" : ""}`
      : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!loading && !v) onClose();
      }}
    >
      <DialogOverlay className="bg-black/65 data-[state=open]:animate-in data-[state=open]:fade-in-0" />

      <DialogContent
        className="
          sm:max-w-md w-[92vw]
          rounded-2xl p-0 overflow-hidden
          bg-white shadow-2xl ring-1 ring-black/10
          data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95
        "
        onEscapeKeyDown={(e) => { if (loading) e.preventDefault(); }}
        onPointerDownOutside={(e) => { if (loading) e.preventDefault(); }}
      >
        {/* Header con estado */}
        <div
          className={`px-6 py-4 flex items-center gap-2
            ${loading ? "bg-orange-600" : isError ? "bg-red-600" : "bg-emerald-600"} text-white`}
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : isError ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <CheckCircle2 className="h-5 w-5" />
          )}
          <DialogTitle className="text-base font-semibold tracking-wide">
            {loading ? title : "Resultado"}
          </DialogTitle>
        </div>

        {/* Mensaje y preview */}
        <DialogHeader className="px-6 pt-5">
          <DialogDescription className="text-slate-700 leading-relaxed text-[15px] whitespace-pre-line">
            {message}
          </DialogDescription>

          {hayErrores && (
            <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">
              <div className="mb-2">
                <span className="font-medium">Estudiantes con errores:</span>{" "}
                <span className="text-slate-600">
                  {previewTexto || "—"}
                </span>
              </div>

              {onVerMas && (
                <AppButton variant="openModal" size="md" className="h-9" onClick={onVerMas}>
                  Ver más
                </AppButton>
              )}
            </div>
          )}
        </DialogHeader>

        {/* Footer */}
        {!loading ? (
          <DialogFooter className="px-6 pb-5 pt-3 flex justify-center">
            <AppButton variant="cancel" onClick={onClose}>
              Cerrar
            </AppButton>
          </DialogFooter>
        ) : (
          <div className="pb-6" />
        )}
      </DialogContent>
    </Dialog>
  );
}
