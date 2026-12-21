import { useState } from "react";
import { Pencil, Trash2, UserPlus, Search } from "lucide-react";
import { AppButton, type AppButtonProps } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { FieldLabel, FieldInput, FieldSelect, FieldTextarea, FieldError } from "@/components/ui/Field";
import { DateField } from "@/components/ui/DateField";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TurnoBadge } from "@/components/ui/TurnoBadge";

/**
 * Página de referencia del sistema de diseño (design.md §6). Accesible solo por URL
 * (/design-system) — sin entrada en el sidebar a propósito, es una herramienta de
 * validación visual, no una pantalla de producto. Para cambiar un botón/campo en todo
 * el sistema se edita su componente base (AppButton.tsx, Field.tsx, etc.); esta página
 * sirve para verificar el efecto de un vistazo.
 */

const VARIANTS: NonNullable<AppButtonProps["variant"]>[] = [
  "primary",
  "confirm",
  "cancel",
  "destructive",
  "exportExcel",
  "exportTemplate",
  "exportReport",
  "search",
  "refresh",
  "navigate",
  "openModal",
];

const SIZES: NonNullable<AppButtonProps["size"]>[] = ["sm", "md", "lg"];

const ESTADOS_TICKET = [
  "Sin consumir",
  "Consumido",
  "Dobleteado",
  "No registrado",
  "PL consumido",
  "PL dobleteado",
  "Tripleteado",
];

const TOKEN_GROUPS: { title: string; tokens: { name: string; hex: string }[] }[] = [
  {
    title: "brand (marca)",
    tokens: [
      { name: "brand-900", hex: "#7B2D2D" },
      { name: "brand-800", hex: "#943636" },
      { name: "brand-700", hex: "#A83535" },
      { name: "brand-600", hex: "#C43E3E" },
      { name: "brand-200", hex: "#EBC9C9" },
      { name: "brand-100", hex: "#F7E4E4" },
      { name: "brand-50", hex: "#FDF2F2" },
    ],
  },
  {
    title: "graphite (grafito cálido)",
    tokens: [
      { name: "graphite-800", hex: "#44403C" },
      { name: "graphite-700", hex: "#57534E" },
      { name: "graphite-300", hex: "#D6D3D1" },
      { name: "graphite-200", hex: "#E7E5E4" },
    ],
  },
  {
    title: "field (campos de formulario)",
    tokens: [
      { name: "field-bg", hex: "#EEF2F7" },
      { name: "field-border", hex: "#CBD8E8" },
      { name: "field-focus", hex: "#5B8DEF" },
    ],
  },
  {
    title: "action (acciones)",
    tokens: [
      { name: "action-primary", hex: "#E8672A" },
      { name: "action-hover", hex: "#D55A1F" },
      { name: "action-secondary", hex: "#1B6B3A" },
      { name: "action-secHover", hex: "#155A30" },
    ],
  },
  {
    title: "semántica",
    tokens: [
      { name: "success", hex: "#16A34A" },
      { name: "warning", hex: "#F59E0B" },
      { name: "danger", hex: "#DC2626" },
      { name: "info", hex: "#2563EB" },
    ],
  },
  {
    title: "surface (superficies)",
    tokens: [
      { name: "surface-bg", hex: "#FAF9F7" },
      { name: "surface-card", hex: "#FFFFFF" },
      { name: "surface-muted", hex: "#F5F3F0" },
      { name: "surface-border", hex: "#E5E2DD" },
      { name: "surface-hover", hex: "#F0EDEA" },
    ],
  },
  {
    title: "text (texto)",
    tokens: [
      { name: "text-primary", hex: "#1A1A1A" },
      { name: "text-secondary", hex: "#6B6560" },
      { name: "text-muted", hex: "#9C9590" },
      { name: "text-inverse", hex: "#FFFFFF" },
    ],
  },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-surface-card rounded-xl border border-surface-border shadow-sm p-6 space-y-4">
      <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignSystem() {
  const [segValue, setSegValue] = useState<"a" | "b" | "c">("a");
  const [radioValue, setRadioValue] = useState<"1" | "2">("1");
  const [dateValue, setDateValue] = useState("");
  const [textValue, setTextValue] = useState("");

  return (
    <div className="bg-surface-bg min-h-screen p-4 md:p-6">
      <div className="max-w-[1200px] mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-700 text-center mb-1">Sistema de Diseño</h1>
          <p className="text-sm text-text-secondary text-center">
            Referencia visual — accesible solo por URL (/design-system), sin entrada en el sidebar
          </p>
        </div>

        {/* AppButton: 11 variantes x 3 tamaños, normal + disabled (hover es un estado :hover en vivo) */}
        <Section title="AppButton — 11 variantes × 3 tamaños">
          <div className="space-y-4">
            {SIZES.map((size) => (
              <div key={size} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  size="{size}"
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  {VARIANTS.map((variant) => (
                    <AppButton key={variant} variant={variant} size={size}>
                      {variant}
                    </AppButton>
                  ))}
                  {VARIANTS.map((variant) => (
                    <AppButton key={`${variant}-disabled`} variant={variant} size={size} disabled>
                      {variant}
                    </AppButton>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-text-muted">
            El segundo grupo de cada fila está deshabilitado. Pasa el cursor sobre los botones activos para ver el estado hover en vivo.
          </p>
        </Section>

        {/* RowIconButton */}
        <Section title="RowIconButton">
          <div className="flex items-center gap-3">
            <RowIconButton variant="edit" icon={<Pencil className="h-4 w-4" />} label="Editar" />
            <RowIconButton variant="delete" icon={<Trash2 className="h-4 w-4" />} label="Eliminar" />
            <RowIconButton variant="info" icon={<Search className="h-4 w-4" />} label="Info" />
          </div>
        </Section>

        {/* Campos */}
        <Section title="Campos — FieldInput, FieldSelect, FieldTextarea, DateField, RadioGroup">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <FieldLabel htmlFor="ds-input-normal">FieldInput — normal</FieldLabel>
              <FieldInput id="ds-input-normal" placeholder="Texto de ejemplo" />
            </div>
            <div>
              <FieldLabel htmlFor="ds-input-focus">FieldInput — foco (autoFocus)</FieldLabel>
              <FieldInput id="ds-input-focus" autoFocus defaultValue="Con foco al cargar" />
            </div>
            <div>
              <FieldLabel htmlFor="ds-input-disabled">FieldInput — deshabilitado</FieldLabel>
              <FieldInput id="ds-input-disabled" disabled defaultValue="No editable" />
            </div>
            <div>
              <FieldLabel htmlFor="ds-input-error">FieldInput — error</FieldLabel>
              <FieldInput id="ds-input-error" error defaultValue="Valor inválido" />
              <FieldError>Este campo tiene un error de ejemplo.</FieldError>
            </div>

            <div>
              <FieldLabel htmlFor="ds-select-normal">FieldSelect — normal</FieldLabel>
              <FieldSelect id="ds-select-normal" defaultValue="1">
                <option value="1">Opción 1</option>
                <option value="2">Opción 2</option>
              </FieldSelect>
            </div>
            <div>
              <FieldLabel htmlFor="ds-select-disabled">FieldSelect — deshabilitado</FieldLabel>
              <FieldSelect id="ds-select-disabled" disabled defaultValue="1">
                <option value="1">Opción 1</option>
              </FieldSelect>
            </div>

            <div className="md:col-span-2">
              <FieldLabel htmlFor="ds-textarea">FieldTextarea</FieldLabel>
              <FieldTextarea
                id="ds-textarea"
                placeholder="Texto largo de ejemplo…"
                value={textValue}
                onChange={(e) => setTextValue(e.target.value)}
              />
            </div>

            <div>
              <DateField label="DateField — normal" value={dateValue} onChange={setDateValue} />
            </div>
            <div>
              <DateField label="DateField — deshabilitado" value="" onChange={() => {}} disabled />
            </div>
            <div>
              <DateField label="DateField — error" value="" onChange={() => {}} error />
            </div>

            <div>
              <FieldLabel>RadioGroup</FieldLabel>
              <RadioGroup
                name="ds-radio"
                value={radioValue}
                onChange={setRadioValue}
                options={[
                  { value: "1", label: "Activa" },
                  { value: "2", label: "Inactiva" },
                ]}
              />
            </div>
          </div>
        </Section>

        {/* SegmentedControl */}
        <Section title="SegmentedControl">
          <SegmentedControl
            value={segValue}
            onChange={setSegValue}
            options={[
              { value: "a", label: "Registrar", icon: <UserPlus className="h-4 w-4" /> },
              { value: "b", label: "Editar / Eliminar", icon: <Search className="h-4 w-4" /> },
              { value: "c", label: "Tercera opción" },
            ]}
          />
        </Section>

        {/* StatusBadge */}
        <Section title="StatusBadge — 7 estados de ticket">
          <div className="flex flex-wrap gap-2">
            {ESTADOS_TICKET.map((estado) => (
              <StatusBadge key={estado} estado={estado} />
            ))}
          </div>
        </Section>

        {/* TurnoBadge */}
        <Section title="TurnoBadge">
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4].map((n) => (
              <TurnoBadge key={n} turno={n} />
            ))}
          </div>
        </Section>

        {/* Paleta de tokens */}
        <Section title="Paleta de tokens">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {TOKEN_GROUPS.map((group) => (
              <div key={group.title} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  {group.title}
                </p>
                <div className="space-y-1.5">
                  {group.tokens.map((token) => (
                    <div key={token.name} className="flex items-center gap-2">
                      <span
                        className="h-6 w-6 shrink-0 rounded-md border border-surface-border"
                        style={{ backgroundColor: token.hex }}
                      />
                      <span className="text-sm font-medium text-text-primary">{token.name}</span>
                      <span className="text-xs text-text-muted font-mono">{token.hex}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
