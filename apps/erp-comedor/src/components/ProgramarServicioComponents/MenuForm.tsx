import React from "react";

/**
 * Props controladas externamente por el contenedor (padre).
 *
 * - menuItems: lista de platos (strings)
 * - setMenuItems: actualiza la lista de platos
 * - energía/proteínas/lípidos/carbohidratos: campos numéricos como string (controlados)
 * - título: encabezado opcional del card
 */
interface Props {
  menuItems: string[];
  setMenuItems: (v: string[]) => void;
  energia: string; setEnergia: (v: string) => void;
  proteinas: string; setProteinas: (v: string) => void;
  lipidos: string; setLipidos: (v: string) => void;
  carbohidratos: string; setCarbohidratos: (v: string) => void;
  /** NUEVO: título dinámico */
  titulo?: string;
}

/**
 * Formulario del Paso 2: captura del Menú + Aporte nutricional.
 * - Los inputs de texto y numéricos comparten look & feel (bordes y focus naranja).
 * - No hay estado interno: todo es controlado por el padre.
 */
export default function MenuForm({
  menuItems, setMenuItems,
  energia, setEnergia, proteinas, setProteinas, lipidos, setLipidos, carbohidratos, setCarbohidratos,
  titulo = "Menú",
}: Props) {
  /** Máximo de ítems de menú permitidos */
  const MAX_ITEMS = 12;
  /** Placeholders de ejemplo (fallback al índice si se superan) */
  const ejemplos = ["Sopa de verduras","Pollo a la plancha","Puré de papas","Ensalada mixta","Jugo de maracuyá"];

  /** Añade un ítem vacío al final mientras no se supere el máximo */
  const handleAddMenuItem = () => {
    if (menuItems.length >= MAX_ITEMS) return;
    setMenuItems([...menuItems, ""]);
  };

  /** Actualiza el valor del ítem de menú en la posición dada */
  const handleChangeMenuItem = (index: number, value: string) => {
    const updated = [...menuItems];
    updated[index] = value;
    setMenuItems(updated);
  };

  /**
   * Evita que el usuario escriba '-' o 'e' en inputs numéricos.
   * (algunos navegadores permiten notación científica por defecto).
   */
  const blockMinusAndE: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === "-" || e.key.toLowerCase() === "e") e.preventDefault();
  };

  /**
   * Higher-order setter para forzar valores no negativos en inputs numéricos controlados.
   * - Permite string vacío para no pelear con el cursor/UX.
   * - Si el valor es numérico y < 0, lo clampa a "0".
   */
  const clampNonNegative =
    (setter: (v: string) => void) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      if (v === "") return setter("");
      const n = Number(v);
      if (Number.isNaN(n)) return;
      setter(n < 0 ? "0" : String(n));
    };

  /**
   * Decide dónde mostrar el botón “+ Añadir ítem”.
   * - Si hay menos de 4 ítems, se muestra en el último.
   * - Si ya hay 4 o más, se fija en el índice 3 (cuarta fila) para evitar desbordar la UI.
   */
  const showAddAtIndex = (idx: number) => {
    if (menuItems.length < 4) return idx === menuItems.length - 1;
    return idx === 3;
  };

  return (
    <section className="rounded-none border-0 bg-surface-card p-6">
      <h2 className="mb-3 text-lg font-semibold text-brand-700">
        {titulo}
      </h2>

      {/* Ítems del menú (texto) - foco naranja */}
      <div className="grid gap-2">
        {menuItems.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            {/* Campo de texto controlado por índice */}
            <input
              type="text"
              placeholder={ejemplos[idx] || `Plato ${idx + 1}`}
              value={item}
              onChange={(e) => handleChangeMenuItem(idx, e.target.value)}
              className="w-full rounded-xl border-2 border-slate-300 bg-gray-100 px-3 py-2
                         text-gray-900 placeholder:text-gray-400 outline-none
                         focus:ring-2 focus:ring-orange-400"
            />

            {/* Botón “+ Añadir ítem” mostrado según showAddAtIndex, hasta MAX_ITEMS */}
            {showAddAtIndex(idx) && menuItems.length < MAX_ITEMS && (
              <button
                type="button"
                onClick={handleAddMenuItem}
                aria-label="Añadir ítem de menú"
                className="shrink-0 px-0 py-0 bg-transparent border-0
                           text-blue-600 font-bold no-underline cursor-pointer
                           hover:text-blue-700 focus:outline-none"
              >
                + Añadir ítem
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Nutrición (numéricos) - foco naranja */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="text-sm font-medium text-gray-700">
          Energía (kcal)
          <input
            type="number" inputMode="decimal" min={0} step="0.01"
            onKeyDown={blockMinusAndE}
            value={energia} onChange={clampNonNegative(setEnergia)} placeholder="20.55"
            className="mt-1 w-full rounded-xl border-2 border-slate-300 bg-gray-100 px-3 py-2
                       text-gray-900 placeholder:text-gray-400 outline-none
                       focus:ring-2 focus:ring-orange-400"
          />
        </label>

        <label className="text-sm font-medium text-gray-700">
          Proteínas (g)
          <input
            type="number" inputMode="decimal" min={0} step="0.01"
            onKeyDown={blockMinusAndE}
            value={proteinas} onChange={clampNonNegative(setProteinas)} placeholder="20.55"
            className="mt-1 w-full rounded-xl border-2 border-slate-300 bg-gray-100 px-3 py-2
                       text-gray-900 placeholder:text-gray-400 outline-none
                       focus:ring-2 focus:ring-orange-400"
          />
        </label>

        <label className="text-sm font-medium text-gray-700">
          Lípidos (g)
          <input
            type="number" inputMode="decimal" min={0} step="0.01"
            onKeyDown={blockMinusAndE}
            value={lipidos} onChange={clampNonNegative(setLipidos)} placeholder="20.55"
            className="mt-1 w-full rounded-xl border-2 border-slate-300 bg-gray-100 px-3 py-2
                       text-gray-900 placeholder:text-gray-400 outline-none
                       focus:ring-2 focus:ring-orange-400"
          />
        </label>

        <label className="text-sm font-medium text-gray-700">
          Carbohidratos (g)
          <input
            type="number" inputMode="decimal" min={0} step="0.01"
            onKeyDown={blockMinusAndE}
            value={carbohidratos} onChange={clampNonNegative(setCarbohidratos)} placeholder="20.55"
            className="mt-1 w-full rounded-xl border-2 border-slate-300 bg-gray-100 px-3 py-2
                       text-gray-900 placeholder:text-gray-400 outline-none
                       focus:ring-2 focus:ring-orange-400"
          />
        </label>
      </div>
    </section>
  );
}
