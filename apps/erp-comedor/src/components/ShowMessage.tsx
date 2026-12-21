import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AppButton } from "@/components/ui/AppButton";
import { Loader2 } from "lucide-react";

interface Props {
  open: boolean;
  title?: string;
  message: string;
  loading?: boolean;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ShowMessageModal({
  open,
  title = "Confirmar acción",
  message,
  loading = false,
  confirmText = "Aceptar",
  cancelText = "Cancelar",
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={() => !loading && onCancel()}>
      <DialogContent
        className="
          sm:max-w-md rounded-2xl shadow-xl border border-gray-200
          bg-white p-6
          animate-in fade-in-0 zoom-in-95
          flex flex-col items-center text-center
        "
      >
        <DialogHeader className="w-full">
          <DialogTitle className="text-lg font-semibold text-gray-900 text-center">
            {title}
          </DialogTitle>
          <DialogDescription className="mt-3 text-gray-700 text-center whitespace-pre-line">
            {message}
          </DialogDescription>
        </DialogHeader>

        {/* Botones centrados. Todas las llamadas actuales de este modal son
            destructivas (eliminar/quitar/restablecer), por eso el confirm es
            siempre "destructive" — ver design.md §3.3.1. */}
        <div className="mt-6 w-full flex flex-row justify-center gap-4">
          <AppButton
            variant="cancel"
            onClick={onCancel}
            disabled={loading}
            className="min-w-[110px] rounded-full justify-center"
          >
            {cancelText}
          </AppButton>
          <AppButton
            variant="destructive"
            onClick={onConfirm}
            disabled={loading}
            className="min-w-[110px] rounded-full justify-center"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmText}
          </AppButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
