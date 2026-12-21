import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogOverlay,
} from "@/components/ui/dialog";
import { AppButton } from "@/components/ui/AppButton";
import { DataTable, type Column } from "@/components/ui/DataTable";

export interface ErrItem { fila?: number; mensaje: string; }

const columnasErrores: Column<ErrItem>[] = [
  { key: "fila", header: "Fila", width: "20%", className: "align-top", accessor: (e) => e.fila ?? "—" },
  { key: "mensaje", header: "Mensaje", className: "whitespace-pre-wrap" },
];

export default function ErroresExcelModal({
  open,
  onClose,
  errores,
}: {
  open: boolean;
  onClose: () => void;
  errores: ErrItem[];
}) {

  const total = Array.isArray(errores) ? errores.length : 0;

  const descargarCSV = () => {
    const encabezados = ["Fila", "Mensaje"];
    const lineas = errores.map(e => {
      const fila = (e.fila ?? "").toString().replace(/"/g, '""');
      const msg = (e.mensaje ?? "").toString().replace(/"/g, '""');
      return `"${fila}","${msg}"`;
    });
    const csv = [encabezados.join(","), ...lineas].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "errores_carga_alumnos.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogOverlay className="bg-black/65 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <DialogContent className="sm:max-w-3xl w-[92vw] rounded-2xl bg-white shadow-2xl">
        <DialogHeader>
          <DialogTitle>
            Detalle de errores {total > 0 ? `(${total})` : ""}
          </DialogTitle>
        </DialogHeader>

        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="text-sm text-slate-600">
            {total > 0
              ? "Revisa las filas y corrige en tu archivo para volver a cargarlo."
              : "Sin errores."}
          </div>
          <div className="flex gap-2">
            <AppButton variant="exportExcel" size="md" className="h-9" onClick={descargarCSV} disabled={total === 0}>
              Descargar CSV
            </AppButton>
          </div>
        </div>

        <div className="max-h-[60vh] overflow-auto">
          <DataTable<ErrItem>
            columns={columnasErrores}
            data={errores}
            getRowKey={(_e, idx) => idx}
            emptyMessage="No se registraron errores en esta carga."
          />
        </div>

        <DialogFooter className="pt-4">
          <AppButton variant="cancel" onClick={onClose}>
            Cerrar
          </AppButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
