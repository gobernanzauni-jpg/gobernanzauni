import { cn } from "@/lib/utils";

/**
 * Grupo de radio buttons (design.md §2.3). Para elecciones de 2-4 opciones mutuamente
 * excluyentes donde todas caben visibles a la vez — reemplaza un <select> innecesario
 * (ej. Activa/Inactiva) por radios que se leen y se marcan en un clic. Usa el mismo
 * azul de foco que el resto de campos (`field-focus`, §2.1).
 */
export interface RadioGroupOption<T extends string> {
  value: T;
  label: string;
}

export interface RadioGroupProps<T extends string> {
  name: string;
  options: RadioGroupOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

export function RadioGroup<T extends string>({
  name,
  options,
  value,
  onChange,
  disabled,
  className,
}: RadioGroupProps<T>) {
  return (
    <div role="radiogroup" className={cn("flex flex-wrap gap-4", className)}>
      {options.map((opt) => (
        <label
          key={opt.value}
          className={cn(
            "inline-flex items-center gap-2 text-sm text-text-primary",
            disabled ? "cursor-not-allowed text-text-muted" : "cursor-pointer",
          )}
        >
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
            disabled={disabled}
            className="h-4 w-4 accent-field-focus focus:outline-none focus:ring-2 focus:ring-field-focus disabled:cursor-not-allowed"
          />
          {opt.label}
        </label>
      ))}
    </div>
  );
}
