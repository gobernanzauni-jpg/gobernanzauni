import React, { useEffect, useState } from "react";
import axios from "../../api/axiosConfig"; // Importar la instancia de axios
import { DateField } from "@/components/ui/DateField";
import { FieldSelect, FieldInput } from "@/components/ui/Field";

/** Tipo básico que llega del backend para poblar el select de tipos de servicio. */
interface TipoServicio { id: number; nombre: string; }

/**
 * Props del formulario de programación (todos controlados desde el padre).
 *
 * Agrupación rápida:
 * - Valores controlados: fecha, tipoServicio, rPresencial, rPaseLibre, rVirtual
 * - Setters: setFecha, setTipoServicio, setRPresencial, setRPaseLibre, setRVirtual
 * - Flags de UI: hoyChecked, usarPaseLibre
 * - Acciones de UI: onHoyToggle, setUsarPaseLibre
 * - Datos derivados/solo lectura: conteoPaseLibre, totalRaciones
 * - Comunicación al padre: onTipoServicioLabelChange (envía el nombre visible del tipo seleccionado)
 */
interface Props {
  fecha: string; tipoServicio: string; rPresencial: string; rPaseLibre: string; rVirtual: string;
  setFecha: (v: string) => void; setTipoServicio: (v: string) => void;
  setRPresencial: (v: string) => void; setRPaseLibre: (v: string) => void; setRVirtual: (v: string) => void;
  hoyChecked: boolean; onHoyToggle: () => void;
  usarPaseLibre: boolean; setUsarPaseLibre: (v: boolean) => void; conteoPaseLibre: number;
  totalRaciones: number;
  onTipoServicioLabelChange: (label: string) => void;
  areasDisponibles: { id: number; area: string }[];
  areasSeleccionadas: number[];
  onAreasChange: (ids: number[]) => void;
}

/**
 * Checkbox visual accesible.
 */
function CheckFill({ id, checked, onChange }: { id: string; checked: boolean; onChange: () => void }) {
  return (
    <span className="inline-flex items-center">
      <input id={id} type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden
        className="grid h-5 w-5 place-items-center rounded-md border-2 border-slate-700 bg-white transition
                   hover:border-slate-800 peer-focus:ring-0 peer-focus:outline-none
                   peer-checked:border-blue-600 peer-checked:bg-blue-50
                   peer-checked:[&>svg]:opacity-100"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-3.5 w-3.5 text-blue-600 opacity-0 transition-opacity duration-150"
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
        >
          <path d="M5 13l4 4L19 7" />
        </svg>
      </span>
    </span>
  );
}

/**
 * Formulario del Paso 1 (Programación del Servicio).
 */
export default function ProgramacionForm(props: Props) {
  const {
    fecha, setFecha, tipoServicio, setTipoServicio,
    rPresencial, setRPresencial, rPaseLibre, setRPaseLibre, rVirtual, setRVirtual,
    hoyChecked, onHoyToggle, usarPaseLibre, setUsarPaseLibre, conteoPaseLibre, totalRaciones,
    onTipoServicioLabelChange, areasDisponibles, areasSeleccionadas, onAreasChange,
  } = props;

  const [tipos, setTipos] = useState<TipoServicio[]>([]);

  // Carga inicial de tipos de servicio.
  useEffect(() => {
    const fetchTipos = async () => {
      try {
        const res = await axios.get("/programacion/obtenerTiposDeServicio");
        const arr = Array.isArray(res.data) ? res.data : [];
        setTipos(arr);

        if (tipoServicio) {
          const sel = arr.find((t) => String(t.id) === String(tipoServicio));
          onTipoServicioLabelChange(sel?.nombre || "");
        }
      } catch (e) {
        console.error("Error fetching tipos de servicio:", e);
        setTipos([]);
      }
    };
    fetchTipos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blockMinusAndE: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === "-" || e.key.toLowerCase() === "e") e.preventDefault();
  };

  const clampNonNegative =
    (setter: (v: string) => void) =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const v = e.target.value;
        if (v === "") return setter("");
        const n = Number(v);
        if (!Number.isNaN(n)) setter(n < 0 ? "0" : String(n));
      };

  const onChangeTipo = (value: string) => {
    setTipoServicio(value);
    const sel = tipos.find((t) => String(t.id) === String(value));
    onTipoServicioLabelChange(sel?.nombre || "");
  };

  return (
    <section className="rounded-none border-0 bg-surface-card p-6">

      <div className="grid grid-cols-1 gap-4">
        {/* Fecha */}
        <div className="flex items-end gap-3">
          <div className="w-[200px]">
            <DateField
              id="fecha"
              label="Fecha de programación"
              value={fecha}
              onChange={setFecha}
              disabled={hoyChecked}
            />
          </div>

          <label htmlFor="hoy" className="inline-flex h-10 cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
            <CheckFill id="hoy" checked={hoyChecked} onChange={onHoyToggle} />
            <span>Hoy</span>
          </label>
        </div>

        {/* Tipo de servicio */}
        <div>
          <label htmlFor="tipoServicio" className="text-sm font-medium text-gray-700">
            <span className="block">Tipo de servicio</span>
            <FieldSelect
              id="tipoServicio"
              value={tipoServicio}
              onChange={(e) => onChangeTipo(e.target.value)}
              className="mt-1 w-[260px]"
            >
              <option value="">Seleccione un servicio</option>
              {tipos.map((t) => (<option key={t.id} value={t.id}>{t.nombre}</option>))}
            </FieldSelect>
          </label>
        </div>

        {/* Áreas a usar */}
        <div>
          <label className="text-sm font-medium text-gray-700 mb-2 block">Áreas a usar</label>
          <div className="flex gap-4 flex-wrap">
            {areasDisponibles.map((area) => (
              <label key={area.id} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={areasSeleccionadas.includes(area.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onAreasChange([...areasSeleccionadas, area.id]);
                    } else {
                      onAreasChange(areasSeleccionadas.filter((id) => id !== area.id));
                    }
                  }}
                  className="w-4 h-4 accent-brand-600"
                />
                <span className="text-sm text-gray-700">Área {area.area}</span>
              </label>
            ))}
          </div>
          {areasSeleccionadas.length === 0 && (
            <p className="text-xs text-red-500 mt-1">Selecciona al menos un área</p>
          )}
        </div>

        {/* Presencial | Virtual | Total */}
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
          <label className="md:col-span-4 text-sm font-medium text-gray-700">
            <span className="block leading-tight">Raciones presenciales</span>
            <FieldInput
              type="number" inputMode="numeric" min={0} onKeyDown={blockMinusAndE}
              value={rPresencial} onChange={clampNonNegative(setRPresencial)} placeholder="Ej: 2000"
              className="mt-1"
            />
          </label>

          <label className="md:col-span-4 text-sm font-medium text-gray-700">
            <span className="block leading-tight">Raciones virtuales</span>
            <FieldInput
              type="number" inputMode="numeric" min={0} onKeyDown={blockMinusAndE}
              value={rVirtual} onChange={clampNonNegative(setRVirtual)} placeholder="Ej: 500"
              className="mt-1"
            />
          </label>

          <div className="md:col-span-4">
            <div className="mb-1 text-center text-xs font-bold text-gray-700">TOTAL DE RACIONES</div>
            <FieldInput
              value={totalRaciones}
              disabled
              readOnly
              className="mt-0 text-center font-semibold disabled:text-text-primary"
            />
          </div>
        </div>

        {/* Pase Libre (opcional) */}
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-12 min-w-0 text-sm font-medium text-gray-700">
            <div className="flex flex-wrap items-center gap-3 leading-tight">
              <label htmlFor="pl" className="flex h-11 cursor-pointer items-center gap-2">
                <CheckFill id="pl" checked={usarPaseLibre} onChange={() => setUsarPaseLibre(!usarPaseLibre)} />
                <span className="text-gray-900">
                  Usar Pase Libre ({conteoPaseLibre} alumno{conteoPaseLibre !== 1 ? "s" : ""})
                </span>
              </label>

              <input
                type="number"
                value={usarPaseLibre ? String(conteoPaseLibre) : "0"}
                readOnly
                className="h-11 w-24 rounded-xl border-2 border-slate-300 bg-gray-100 px-3 text-center font-semibold"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
