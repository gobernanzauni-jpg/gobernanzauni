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
import { Separator } from "@/components/ui/separator";
import { Flame, Dumbbell, Droplets, Leaf } from "lucide-react";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"; // 👈 Scroll moderno
import * as React from "react";

const UNI_RED = "#8B0000";

// ====== Tipos ======
interface InfoServicioData {
  id: number;
  tipoServicio: string;
  nombrePlato: string;
  racionesProgLibre: number;
  racionesDisponLibre: number;
  racionesPresencial: number;
  racionesVirtual: number;
  energia: number;
  proteinas: number;
  lipidos: number;
  carbohidratos: number;
  fechaProgramacion: string; // yyyy-MM-dd
  fechaCreacion: string;     // ISO
}

interface Props {
  open: boolean;
  onClose: () => void;
  data: InfoServicioData | null;
  onEdit?: () => void; // opcional
}

// === Config: MM.DD.YYYY con puntos (true) o DD.MM.YYYY (false)
const FECHA_MDY_DOTS = true;

export default function ModalInfoServicio({ open, onClose, data, onEdit }: Props) {
  // Rama “sin datos” (también bloquea cierre por click/ESC)
  if (!data) {
    return (
      <Dialog open={open}>
        <DialogPortal>
          <DialogOverlay className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" />
          <DialogContent
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
            className="sm:max-w-[680px] bg-white shadow-2xl rounded-2xl"
          >
            <DialogHeader>
              <DialogTitle className="text-center">Detalle del Servicio</DialogTitle>
            </DialogHeader>
            <div className="text-sm text-muted-foreground text-center py-6">
              No hay datos para mostrar.
            </div>
            <DialogFooter>
              <AppButton variant="cancel" onClick={onClose}>Cerrar</AppButton>
            </DialogFooter>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    );
  }

  const total = (data.racionesPresencial ?? 0) + (data.racionesVirtual ?? 0);
  const listaPlato = normalizarListaPlato(data.nombrePlato);

  return (
    <Dialog open={open}>
      <DialogPortal>
        {/* Overlay sólido con blur */}
        <DialogOverlay className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" />

        <DialogContent
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          className="
            sm:max-w-[780px] w-[min(92vw,780px)]
            p-0 overflow-hidden rounded-2xl
            bg-white shadow-2xl
            border-0
          "
        >
          {/* Header plano sin degradado ni ícono */}
          <div className="px-5 py-4" style={{ background: UNI_RED }}>
            <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
              <h1 className="text-white text-2xl md:text-3xl font-semibold leading-tight tracking-tight">
                {data.tipoServicio}
              </h1>

              {/* Fechas en texto simple */}
              <div className="text-right text-white/95 text-sm space-y-1">
                <p>
                  <span className="uppercase tracking-wide text-[11px] text-white/80 mr-2">
                    Fecha programada:
                  </span>
                  <span className="font-semibold">
                    {formatearFechaProgramada(data.fechaProgramacion, FECHA_MDY_DOTS)}
                  </span>
                </p>
                <p>
                  <span className="uppercase tracking-wide text-[11px] text-white/80 mr-2">
                    Creación:
                  </span>
                  <span className="font-semibold">
                    {formatearFechaHoraES(data.fechaCreacion)}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Contenido con scroll moderno + fade */}
          <ScrollArea className="max-h-[70vh] scroll-fade">
            <div className="p-5 space-y-6">
              {/* Menú en lista con guiones */}
              <section aria-labelledby="menu-titulo">
                <h2 id="menu-titulo" className="text-sm md:text-[15px] font-semibold text-slate-800 mb-1">
                  Menú
                </h2>
                <div className="rounded-xl border border-gray-200 bg-white p-3">
                  {listaPlato.length === 0 ? (
                    <div className="text-sm text-gray-500">—</div>
                  ) : (
                    <ul className="space-y-1 text-[14px] md:text-[15px] text-gray-900 leading-6">
                      {listaPlato.map((item, idx) => (
                        <li key={idx} className="flex">
                          <span className="mr-2">-</span>
                          <span className="break-words">{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* Raciones */}
              <section aria-labelledby="raciones-titulo">
                <h2 id="raciones-titulo" className="mb-2 text-sm md:text-[15px] font-semibold text-slate-800">
                  Raciones
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <InfoCard label="Total" value={total} highlight />
                  <InfoCard label="Presencial" value={data.racionesPresencial} />
                  <InfoCard label="Virtual" value={data.racionesVirtual} />
                  <InfoCard label="Pase libre" value={data.racionesProgLibre} />
                </div>
              </section>

              <Separator />

              {/* Nutrición */}
              <section aria-labelledby="nutricion-titulo">
                <h2 id="nutricion-titulo" className="mb-2 text-sm md:text-[15px] font-semibold text-slate-800">
                  Aporte nutricional
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <MetricCard icon={<Flame className="h-4 w-4" />} label="Energía" value={fmtNum(data.energia)} unit="kcal" />
                  <MetricCard icon={<Dumbbell className="h-4 w-4" />} label="Proteínas" value={fmtNum(data.proteinas)} unit="g" />
                  <MetricCard icon={<Droplets className="h-4 w-4" />} label="Lípidos" value={fmtNum(data.lipidos)} unit="g" />
                  <MetricCard icon={<Leaf className="h-4 w-4" />} label="Carbohidratos" value={fmtNum(data.carbohidratos)} unit="g" />
                </div>
              </section>
            </div>
            <ScrollBar orientation="vertical" />
          </ScrollArea>

          {/* Footer */}
          <div className="bg-gray-50 px-5 py-3 flex items-center justify-end gap-2 border-t">
            <AppButton variant="cancel" onClick={onClose}>
              Cerrar
            </AppButton>
            {onEdit && (
              <AppButton variant="primary" onClick={onEdit}>
                Editar servicio
              </AppButton>
            )}
          </div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

/* ---------- Subcomponentes ---------- */
function InfoCard({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3 ${
        highlight ? "bg-orange-50 border-orange-200" : "bg-white border-gray-200"
      }`}
    >
      <div className="text-[12.5px] md:text-[13px] font-semibold text-slate-700">
        {label}
      </div>
      <div
        className={`mt-0.5 text-xl font-bold ${
          highlight ? "text-orange-800" : "text-gray-900"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  unit,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  unit?: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="flex items-center gap-2 text-[12.5px] md:text-[13px] font-semibold text-slate-700">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-orange-100 text-orange-800">
          {icon}
        </span>
        {label}
      </div>
      <div className="mt-1 text-lg font-semibold text-gray-900">
        {value} {unit ? <span className="text-xs font-medium text-gray-500">{unit}</span> : null}
      </div>
    </div>
  );
}

/* ---------- Utilidades ---------- */
function fmtNum(n: number | null | undefined) {
  const v = Number(n ?? 0);
  return Number.isFinite(v) ? v : 0;
}

/** Convierte nombrePlato en lista "- item" */
function normalizarListaPlato(nombrePlato: string) {
  const raw = (nombrePlato ?? "").trim();
  if (!raw) return [] as string[];
  return raw
    .split(/[\n,;\/]+/g)
    .map((s) => s.replace(/^\s*-\s*/g, "").trim())
    .filter(Boolean);
}

function formatearFechaProgramada(isoYYYYMMDD: string, mdyDots = true) {
  const d = new Date(`${isoYYYYMMDD}T00:00:00`);
  const weekday = capitalizar(
    new Intl.DateTimeFormat("es-ES", { weekday: "long" }).format(d)
  );
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const core = mdyDots ? `${mm}.${dd}.${yyyy}` : `${dd}.${mm}.${yyyy}`;
  return `${weekday} ${core}`;
}

function formatearFechaHoraES(iso: string) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(d);
}

function capitalizar(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
