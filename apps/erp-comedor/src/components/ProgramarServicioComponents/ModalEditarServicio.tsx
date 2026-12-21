import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import axios from "@/api/axiosConfig";

const UNI_RED = "#8B0000";

interface Values {
  nombrePlato: string;
  racionesPresencial: string;
  racionesVirtual: string;
  racionesPaseLibre: string;
  energia: string;
  proteinas: string;
  lipidos: string;
  carbohidratos: string;
  fechaProgramacion: string; // YYYY-MM-DD
}

interface Props {
  open: boolean;
  onClose: () => void;
  values: Values;
  yaUsadosPL: number;
  idTipoServicio: number;
  paseLibreActivo: boolean;
  onFieldChange: (campo: keyof Values, valor: string | number) => void;
  onConfirm: (overrideNombrePlato?: string, usarPaseLibre?: boolean) => Promise<void>;
  errorMsg?: string;
  minimoPresencial?: number;
  minimoVirtual?: number;
}

export default function ModalEditarServicio({
  open,
  onClose,
  values,
  yaUsadosPL,
  idTipoServicio,
  paseLibreActivo,
  onFieldChange,
  onConfirm,
  errorMsg,
  minimoPresencial,
  minimoVirtual,
}: Props) {
  const [menuItems, setMenuItems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const fechaRef = useRef<HTMLInputElement | null>(null);

  // Pase Libre state (managed internally)
  const [checkboxPL, setCheckboxPL] = useState(paseLibreActivo);
  const [conDerecho, setConDerecho] = useState<number | null>(null);
  const [plBlockMsg, setPlBlockMsg] = useState<string | undefined>(undefined);

  useEffect(() => {
    setMenuItems(parseNombrePlato(values.nombrePlato));
  }, [values.nombrePlato, open]);

  const totalRaciones = useMemo(() => {
    const p = Number(values.racionesPresencial || 0);
    const v = Number(values.racionesVirtual || 0);
    return (Number.isFinite(p) ? p : 0) + (Number.isFinite(v) ? v : 0);
  }, [values.racionesPresencial, values.racionesVirtual]);

  // Reset on open
  const cargarConDerecho = useCallback(async () => {
    if (!idTipoServicio) {
      setConDerecho(0);
      return;
    }
    try {
      const fechaParam = values.fechaProgramacion ? `&fecha=${values.fechaProgramacion}` : "";
      const res = await axios.get(`/pases_libres/count?idTipoServicio=${idTipoServicio}${fechaParam}`);
      setConDerecho(res.data ?? 0);
    } catch {
      setConDerecho(0);
    }
  }, [idTipoServicio, values.fechaProgramacion]);

  useEffect(() => {
    if (open) {
      setSaving(false);
      setCheckboxPL(paseLibreActivo);
      setPlBlockMsg(undefined);
      setConDerecho(null); // reset to "..." while fetching
      cargarConDerecho();
    }
  }, [open, paseLibreActivo, cargarConDerecho]);

  const handleCheckboxPL = (checked: boolean) => {
    if (!checked && yaUsadosPL > 0) {
      setPlBlockMsg(
        `No se puede desactivar: ya se consumió ${yaUsadosPL} pase(s) libre(s).`
      );
      setCheckboxPL(true); // revert
      return;
    }
    setPlBlockMsg(undefined);
    setCheckboxPL(checked);
  };

  const blockMinusAndE: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === "-" || e.key.toLowerCase() === "e") e.preventDefault();
  };

  const MAX_ITEMS = 12;
  const ejemplos = [
    "Sopa de verduras",
    "Pollo a la plancha",
    "Puré de papas",
    "Ensalada mixta",
    "Jugo de maracuyá",
  ];

  const handleAddMenuItem = () => {
    if (menuItems.length >= MAX_ITEMS) return;
    setMenuItems((prev) => [...prev, ""]);
  };

  const handleChangeMenuItem = (index: number, value: string) => {
    setMenuItems((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  /** Mostrar botón +Añadir sólo en los primeros 4 inputs (UX ligera) */
  const showAddAtIndex = (idx: number) => {
    if (menuItems.length < 4) return idx === menuItems.length - 1;
    return idx === 3;
  };

  /** Abre el calendario nativo del input date */
  const openDatepicker = () => {
    const el = fechaRef.current;
    if (!el) return;
    // @ts-ignore
    if (typeof el.showPicker === "function") el.showPicker();
    else {
      el.focus();
      setTimeout(() => el.click(), 0);
    }
  };

  return (
    <Dialog open={open}>
      <DialogPortal>
        <DialogOverlay className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" />
        <DialogContent
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          className="w-[min(92vw,820px)] sm:max-w-[820px] p-0 rounded-2xl bg-white shadow-2xl border-0 overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4" style={{ background: UNI_RED }}>
            <DialogHeader className="p-0">
              <DialogTitle className="text-white text-2xl md:text-3xl font-semibold leading-tight tracking-tight text-left">
                Editar servicio
              </DialogTitle>
            </DialogHeader>
          </div>

          {/* Error banner — visible solo si hay errorMsg */}
          {errorMsg && (
            <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
              <svg className="mt-0.5 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Contenido con scroll */}
          <ScrollArea className="max-h-[70vh] scroll-fade">
            <div className="px-5 py-6 space-y-6">
              {/* Menú */}
              <section>
                <h3 className="text-sm md:text-[15px] font-semibold text-slate-800 mb-2">
                  Menú
                </h3>
                <div className="grid gap-2">
                  {menuItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={ejemplos[idx] || `Plato ${idx + 1}`}
                        value={item}
                        onChange={(e) => handleChangeMenuItem(idx, e.target.value)}
                        className="w-full rounded-xl border-2 border-slate-300 bg-gray-50 px-3 py-2
                                   text-gray-900 font-medium placeholder:text-gray-400 outline-none
                                   focus:bg-white focus:ring-2 focus:ring-orange-400"
                      />
                      {showAddAtIndex(idx) && menuItems.length < MAX_ITEMS && (
                        <button
                          type="button"
                          onClick={handleAddMenuItem}
                          aria-label="Añadir ítem de menú"
                          className="shrink-0 px-2 py-2 rounded-lg text-blue-600 font-semibold
                                     hover:text-blue-700 focus:outline-none"
                        >
                          + Añadir
                        </button>
                      )}
                    </div>
                  ))}
                  {menuItems.length === 0 && (
                    <button
                      type="button"
                      onClick={handleAddMenuItem}
                      className="self-start mt-1 px-3 py-2 rounded-lg text-blue-600 font-semibold hover:text-blue-700"
                    >
                      + Añadir ítem
                    </button>
                  )}
                </div>
              </section>

              {/* Raciones */}
              <section>
                <h3 className="text-sm md:text-[15px] font-semibold text-slate-800 mb-2">
                  Raciones
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <Label className="text-[13px] font-semibold text-slate-700">
                      Raciones presencial
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      onKeyDown={blockMinusAndE}
                      value={values.racionesPresencial}
                      onChange={(e) =>
                        onFieldChange("racionesPresencial", Number(e.target.value))
                      }
                      className="h-11 rounded-xl border-2 border-slate-300 bg-gray-50 text-gray-900 font-medium focus:bg-white"
                    />
                    {minimoPresencial !== undefined && (
                      <p className="mt-1 text-[11px] text-red-600 font-medium">
                        Mínimo permitido: {minimoPresencial}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-4">
                    <Label className="text-[13px] font-semibold text-slate-700">
                      Raciones virtual
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      onKeyDown={blockMinusAndE}
                      value={values.racionesVirtual}
                      onChange={(e) =>
                        onFieldChange("racionesVirtual", Number(e.target.value))
                      }
                      className="h-11 rounded-xl border-2 border-slate-300 bg-gray-50 text-gray-900 font-medium focus:bg-white"
                    />
                    {minimoVirtual !== undefined && (
                      <p className="mt-1 text-[11px] text-red-600 font-medium">
                        Mínimo permitido: {minimoVirtual}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-4">
                    <div className="mb-1 text-center text-[11px] font-bold text-gray-700">
                      TOTAL DE RACIONES
                    </div>
                    <div className="rounded-xl border-2 border-slate-300 bg-gray-50 px-4 py-2 text-center font-semibold">
                      {totalRaciones}
                    </div>
                  </div>
                </div>

                {/* Pases Libres */}
                <div className="mt-4">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="usar-pase-libre"
                      checked={checkboxPL}
                      onCheckedChange={(v) => handleCheckboxPL(v === true)}
                    />
                    <Label htmlFor="usar-pase-libre" className="text-[13px] font-semibold text-slate-700 cursor-pointer select-none">
                      Usar Pase Libre
                    </Label>
                    {checkboxPL && (
                      <span className="inline-flex items-center justify-center rounded-lg border-2 border-slate-300 bg-gray-100 px-4 py-2 min-w-[60px] text-gray-800 font-semibold text-sm select-none">
                        {conDerecho ?? "…"}
                      </span>
                    )}
                  </div>
                  {checkboxPL && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {yaUsadosPL === 0
                        ? "Ningún estudiante ha ingresado con Pase Libre aún."
                        : `${yaUsadosPL} pase(s) ya consumido(s). No se puede reducir por debajo de este número.`}
                    </p>
                  )}
                  {plBlockMsg && (
                    <p className="mt-1 text-[11px] text-red-600 font-medium">{plBlockMsg}</p>
                  )}
                </div>
              </section>

              {/* Nutrición */}
              <section>
                <h3 className="text-sm md:text-[15px] font-semibold text-slate-800 mb-2">
                  Aporte nutricional
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                  <FieldWithUnit
                    className="md:col-span-3"
                    label="Energía"
                    unit="kcal"
                    value={values.energia}
                    onChange={(v) => onFieldChange("energia", v)}
                  />
                  <FieldWithUnit
                    className="md:col-span-3"
                    label="Proteínas"
                    unit="g"
                    value={values.proteinas}
                    onChange={(v) => onFieldChange("proteinas", v)}
                  />
                  <FieldWithUnit
                    className="md:col-span-3"
                    label="Lípidos"
                    unit="g"
                    value={values.lipidos}
                    onChange={(v) => onFieldChange("lipidos", v)}
                  />
                  <FieldWithUnit
                    className="md:col-span-3"
                    label="Carbohidratos"
                    unit="g"
                    value={values.carbohidratos}
                    onChange={(v) => onFieldChange("carbohidratos", v)}
                  />
                </div>
              </section>

              {/* Fecha (NATIVO + ÍCONO) */}
              <section>
                <h3 className="text-sm md:text-[15px] font-semibold text-slate-800 mb-1">
                  Fecha de programación
                </h3>

                <div className="relative w-[190px]">
                  <input
                    ref={fechaRef}
                    type="date"
                    value={values.fechaProgramacion}
                    onChange={(e) => onFieldChange("fechaProgramacion", e.target.value)}
                    className="h-11 w-full rounded-xl border-2 border-slate-300 bg-white pl-3 pr-10
                               text-gray-900 outline-none focus:ring-0 focus:border-slate-500
                               [color-scheme:light] pointer-events-none"
                  />
                  <button
                    type="button"
                    aria-label="Abrir calendario"
                    onClick={openDatepicker}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  >
                    {/* Icono calendario idéntico al usado en ProgramacionForm */}
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-5 w-5 text-black"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                  </button>
                </div>
              </section>
            </div>

            <ScrollBar orientation="vertical" />
          </ScrollArea>

          {/* Footer */}
          <DialogFooter className="bg-gray-50 px-5 py-3 flex gap-2 justify-end border-t">
            <AppButton
              variant="cancel"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </AppButton>
            <AppButton
              variant="confirm"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onConfirm(composeNombrePlato(menuItems), checkboxPL);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Guardando…" : "Guardar"}
            </AppButton>
          </DialogFooter>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

/* Subcomponentes */
function FieldWithUnit({
  className = "",
  label,
  unit,
  value,
  onChange,
}: {
  className?: string;
  label: string;
  unit: string;
  value: string;
  onChange: (v: number) => void;
}) {
  const blockMinusAndE: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === "-" || e.key.toLowerCase() === "e") e.preventDefault();
  };
  return (
    <div className={className}>
      <Label className="text-[13px] font-semibold text-slate-700">{label}</Label>
      <div className="relative">
        <Input
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          onKeyDown={blockMinusAndE}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-11 rounded-xl border-2 border-slate-300 pr-12 bg-gray-50 text-gray-900 font-medium focus:bg-white"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
          {unit}
        </span>
      </div>
    </div>
  );
}

/* Utilidades */
function parseNombrePlato(nombrePlato: string) {
  const raw = (nombrePlato ?? "").trim();
  if (!raw) return [] as string[];
  return raw
    .split(/[\n,;\/]+/g)
    .map((s) => s.replace(/^\s*-\s*/g, "").trim())
    .filter(Boolean);
}

function composeNombrePlato(items: string[]) {
  const clean = (items ?? []).map((s) => s.trim()).filter(Boolean);
  return clean.join(", ");
}
