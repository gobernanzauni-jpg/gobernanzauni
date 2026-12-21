import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogOverlay,
  DialogPortal,
} from "@/components/ui/dialog";
import { AppButton } from "@/components/ui/AppButton";
import { DataTable, type Column } from "@/components/ui/DataTable";

interface Area {
  id: number;
  area: string;
  capacidad: number;
}

type Props = {
  open: boolean;
  areas: Area[];
  onReactivate: (id: number) => void;
  onClose: () => void;
};

const AreasDesactivadas: React.FC<Props> = ({ open, areas, onReactivate, onClose }) => {
  const columnas: Column<Area>[] = [
    {
      key: "area",
      header: "Área",
      width: "50%",
      className: "text-text-primary font-medium",
      accessor: (a) => <span className="block truncate" title={a.area}>{a.area}</span>,
    },
    { key: "capacidad", header: "Capacidad", width: "25%", align: "right", className: "text-text-primary" },
    {
      key: "accion",
      header: "Acción",
      width: "25%",
      align: "center",
      accessor: (a) => (
        <AppButton variant="confirm" size="md" className="h-9" onClick={() => onReactivate(a.id)}>
          Reactivar
        </AppButton>
      ),
    },
  ];

  return (
    <Dialog open={open}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 z-[9999] bg-black/55 backdrop-blur-[1px]" />

        <DialogContent
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          // modal flexible: en desktop se ajusta al contenido; en mobile usa ~92vw
          className="z-[10000] sm:w-auto w-[92vw] max-w-[92vw] p-6 rounded-2xl bg-white shadow-2xl border-0"
        >
          <DialogHeader className="p-0">
            <DialogTitle className="text-center text-lg font-semibold text-gray-800">
              Áreas Desactivadas
            </DialogTitle>
          </DialogHeader>

          <div className="mt-4 w-full">
            <DataTable<Area>
              columns={columnas}
              data={areas}
              keyField="id"
              maxWidth="sm"
              emptyMessage="No hay áreas desactivadas."
            />
          </div>

          {/* footer centrado */}
          <DialogFooter className="bg-gray-50 px-5 py-3 flex gap-2 justify-center sm:justify-center border-t">
            <AppButton variant="cancel" onClick={onClose}>
              Cerrar
            </AppButton>
          </DialogFooter>

        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
};

export default AreasDesactivadas;
