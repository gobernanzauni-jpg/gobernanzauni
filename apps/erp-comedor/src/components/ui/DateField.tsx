import * as React from "react";
import { format, parse, isValid } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import type { DropdownProps } from "react-day-picker";
import { Calendar, type CalendarProps } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

/**
 * Campo de fecha (design.md §2.2). Reemplaza <input type="date"> nativo — limitado
 * (sin salto rápido por mes/año, look inconsistente entre navegadores) — por un
 * popover con react-day-picker en modo `captionLayout="dropdown"` (ya es dependencia
 * del repo vía el `Calendar` de shadcn que usa Servicios.tsx; no se agrega ninguna
 * nueva). Popover manual (sin @radix-ui/react-popover, no instalado) con el mismo
 * patrón de click-outside que ya usaba el calendario de Servicios.tsx.
 *
 * Contrato de valor: `value`/`onChange` son strings "yyyy-MM-dd", igual que
 * <input type="date">, para poder reemplazar cualquier uso existente sin tocar el
 * estado del componente que lo consume.
 *
 * `modifiers`/`modifiersClassNames` se exponen tal cual los espera `Calendar` (ver
 * `CalendarProps`) para que pantallas con marcadores por día (p. ej. "Servicios
 * Programados") puedan unificarse sin perder esa funcionalidad — ver §2.2.
 */
export interface DateFieldProps {
  id?: string;
  label?: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: boolean;
  placeholder?: string;
  className?: string;
  fromYear?: number;
  toYear?: number;
  minDate?: string;
  maxDate?: string;
  allowedYears?: number[];
  allowedMonthsByYear?: Record<string, number[]>;
  modifiers?: CalendarProps["modifiers"];
  modifiersClassNames?: CalendarProps["modifiersClassNames"];
}

const DATE_FMT = "yyyy-MM-dd";

function toDate(value: string): Date | undefined {
  if (!value) return undefined;
  const d = parse(value, DATE_FMT, new Date());
  return isValid(d) ? d : undefined;
}

function clampMonth(target: Date, minObj?: Date, maxObj?: Date): Date {
  if (minObj && target < new Date(minObj.getFullYear(), minObj.getMonth(), 1)) {
    return new Date(minObj.getFullYear(), minObj.getMonth(), 1);
  }
  if (maxObj && target > new Date(maxObj.getFullYear(), maxObj.getMonth(), 1)) {
    return new Date(maxObj.getFullYear(), maxObj.getMonth(), 1);
  }
  return target;
}

export function DateField({
  id,
  label,
  required,
  value,
  onChange,
  disabled,
  error,
  placeholder = "dd/mm/aaaa",
  className,
  fromYear = new Date().getFullYear() - 5,
  toYear = new Date().getFullYear() + 5,
  minDate,
  maxDate,
  allowedYears,
  allowedMonthsByYear,
  modifiers,
  modifiersClassNames,
}: DateFieldProps) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const selected = toDate(value);
  const minDateObj = React.useMemo(() => toDate(minDate ?? ""), [minDate]);
  const maxDateObj = React.useMemo(() => toDate(maxDate ?? ""), [maxDate]);
  const effectiveFromYear = minDateObj ? minDateObj.getFullYear() : fromYear;
  const effectiveToYear = maxDateObj ? maxDateObj.getFullYear() : toYear;

  const [displayMonth, setDisplayMonth] = React.useState<Date>(() =>
    clampMonth(selected ?? maxDateObj ?? new Date(), minDateObj, maxDateObj),
  );

  React.useEffect(() => {
    if (selected) {
      setDisplayMonth(clampMonth(selected, minDateObj, maxDateObj));
    } else if (maxDateObj) {
      setDisplayMonth((prev) => clampMonth(prev, minDateObj, maxDateObj));
    }
  }, [value, minDate, maxDate]);

  const disabledMatcher = React.useMemo(() => {
    const allowedSet =
      allowedYears && allowedYears.length > 0 ? new Set(allowedYears) : null;
    if (!minDateObj && !maxDateObj && !allowedSet) return undefined;
    return (date: Date) => {
      if (minDateObj && date < minDateObj) return true;
      if (maxDateObj && date > maxDateObj) return true;
      const y = date.getFullYear();
      if (allowedSet && !allowedSet.has(y)) return true;
      const monthsForYear = allowedMonthsByYear?.[String(y)];
      if (monthsForYear && monthsForYear.length > 0 && !monthsForYear.includes(date.getMonth() + 1)) {
        return true;
      }
      return false;
    };
  }, [minDateObj, maxDateObj, allowedYears, allowedMonthsByYear]);

  const handleMonthChange = React.useCallback(
    (nextMonth: Date) => {
      const y = nextMonth.getFullYear();
      const validMonths = allowedMonthsByYear?.[String(y)];
      if (validMonths && validMonths.length > 0) {
        const m1 = nextMonth.getMonth() + 1;
        if (!validMonths.includes(m1)) {
          const fallback = validMonths[validMonths.length - 1];
          setDisplayMonth(new Date(y, fallback - 1, 1));
          return;
        }
      }
      setDisplayMonth(nextMonth);
    },
    [allowedMonthsByYear],
  );

  const FilteredDropdown = React.useCallback(
    ({ name, children, className: dropClass, value: dropVal, onChange: dropOnChange, "aria-label": ariaLabel }: DropdownProps) => {
      const items = React.Children.toArray(children).filter((child) => {
        if (!React.isValidElement<{ value?: string | number }>(child)) return true;
        const val = Number(child.props.value);
        if (Number.isNaN(val)) return true;

        if (name === "years" && allowedYears && allowedYears.length > 0) {
          return allowedYears.includes(val);
        }
        if (name === "months") {
          const yr = displayMonth.getFullYear();
          const validMonths = allowedMonthsByYear?.[String(yr)];
          if (validMonths && validMonths.length > 0) {
            return validMonths.includes(val + 1);
          }
          if (minDateObj && yr === minDateObj.getFullYear() && val < minDateObj.getMonth()) {
            return false;
          }
          if (maxDateObj && yr === maxDateObj.getFullYear() && val > maxDateObj.getMonth()) {
            return false;
          }
        }
        return true;
      });

      return (
        <select
          name={name}
          aria-label={ariaLabel}
          className={dropClass}
          value={dropVal}
          onChange={dropOnChange}
        >
          {items}
        </select>
      );
    },
    [allowedYears, allowedMonthsByYear, displayMonth, minDateObj, maxDateObj],
  );

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-text-primary">
          {label}
          {required && <span className="text-danger"> *</span>}
        </label>
      )}

      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => {
          if (!open) {
            setDisplayMonth(
              clampMonth(selected ?? maxDateObj ?? new Date(), minDateObj, maxDateObj),
            );
          }
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-xl border border-field-border bg-field-bg px-3.5 text-left text-sm text-text-primary",
          "transition-colors duration-300 ease-out focus:outline-none focus:border-field-focus focus:ring-2 focus:ring-field-focus",
          "disabled:bg-surface-muted disabled:text-text-muted disabled:cursor-not-allowed",
          error && "border-danger",
          className,
        )}
      >
        <CalendarIcon className="h-4 w-4 shrink-0 text-text-secondary" />
        <span className={cn(!selected && "text-text-muted")}>
          {selected ? format(selected, "dd/MM/yyyy", { locale: es }) : placeholder}
        </span>
      </button>

      {open && !disabled && (
        <div className="absolute left-0 z-50 mt-1 rounded-xl border border-surface-border bg-surface-card p-3 shadow-xl">
          <Calendar
            mode="single"
            locale={es}
            selected={selected}
            month={displayMonth}
            onMonthChange={handleMonthChange}
            components={{ Dropdown: FilteredDropdown }}
            onSelect={(date) => {
              onChange(date ? format(date, DATE_FMT) : "");
              setOpen(false);
            }}
            captionLayout="dropdown"
            fromDate={minDateObj}
            toDate={maxDateObj}
            fromYear={effectiveFromYear}
            toYear={effectiveToYear}
            disabled={disabledMatcher}
            modifiers={modifiers}
            modifiersClassNames={modifiersClassNames}
            classNames={{
              months: "space-y-4 text-text-primary",
              month: "space-y-4",
              caption: "flex justify-center pt-1 relative items-center text-text-primary",
              caption_label: "hidden",
              caption_dropdowns: "flex gap-1.5 items-center",
              dropdown:
                "rounded-md border border-field-border bg-field-bg text-text-primary text-sm px-1.5 py-0.5 focus:outline-none focus:border-field-focus focus:ring-2 focus:ring-field-focus",
              dropdown_month: "",
              dropdown_year: "",
              dropdown_icon: "hidden",
              vhidden: "hidden",
              nav: "space-x-1 flex items-center",
              nav_button:
                "h-7 w-7 bg-surface-card text-text-primary border border-surface-border rounded-md hover:bg-surface-hover",
              nav_button_previous: "absolute left-1",
              nav_button_next: "absolute right-1",
              table: "w-full border-collapse",
              head_row: "flex",
              head_cell: "text-text-secondary rounded-md w-9 font-normal text-[12px]",
              row: "flex w-full mt-2",
              cell: "text-center text-sm p-0 relative",
              day: "h-9 w-9 p-0 font-normal rounded-md hover:bg-surface-hover hover:text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-700/30",
              day_selected:
                "bg-brand-700 text-white hover:bg-brand-700 hover:text-white focus:bg-brand-700 focus:text-white",
              day_today: "ring-1 ring-brand-700",
              day_outside: "text-text-muted opacity-70",
              day_disabled: "text-text-muted opacity-50",
            }}
          />
        </div>
      )}
    </div>
  );
}
