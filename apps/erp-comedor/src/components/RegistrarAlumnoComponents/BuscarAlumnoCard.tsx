import { FieldLabel, FieldInput } from "@/components/ui/Field";

interface AlumnoBusquedaItem {
  id: number;
  codigoAlumno: string;
  nombreAlumno: string;
  apellidoAlumno: string;
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  onBuscar: () => void;
  resultados: AlumnoBusquedaItem[];
  loading: boolean;
  minChars: number;
  showDropdown: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onSelectAlumno: (alumno: AlumnoBusquedaItem) => void;
}

export default function BuscarAlumnoCard({
  value,
  onChange,
  onBuscar,
  resultados,
  loading,
  minChars,
  showDropdown,
  onFocus,
  onBlur,
  onSelectAlumno,
}: Props) {
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") onBuscar();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative w-full max-w-[420px]">
        <FieldLabel htmlFor="busquedaAlumno">
          {"Buscar Estudiante"}
        </FieldLabel>

        <FieldInput
          id="busquedaAlumno"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          onKeyDown={onKey}
          placeholder={"Buscar por c\u00f3digo, nombre o apellido"}
        />

        {showDropdown && (
          <>
            {value.trim().length > 0 && value.trim().length < minChars ? (
              <div className="mt-1 text-xs text-gray-500">
                {"Escribe al menos "}{minChars}{" caracteres para buscar."}
              </div>
            ) : null}

            {value.trim().length >= minChars && (
              <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-surface-border bg-surface-card shadow-lg">
                {loading ? (
                  <li className="p-2 text-sm text-gray-500">{"Buscando..."}</li>
                ) : resultados.length > 0 ? (
                  resultados.map((alumno) => (
                    <li
                      key={alumno.id}
                      className="cursor-pointer p-2 hover:bg-gray-100"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onSelectAlumno(alumno);
                      }}
                    >
                      {alumno.codigoAlumno} - {alumno.apellidoAlumno}, {alumno.nombreAlumno}
                    </li>
                  ))
                ) : (
                  <li className="p-2 text-sm text-gray-500">{"Sin coincidencias"}</li>
                )}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
