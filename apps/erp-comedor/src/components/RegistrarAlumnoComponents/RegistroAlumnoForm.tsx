import { FieldLabel, FieldInput, FieldSelect, FieldError } from "@/components/ui/Field";
import { AppButton } from "@/components/ui/AppButton";
import type { Facultad, Especialidad, Situacion } from "@/pages/RegistrarAlumno";

interface Props {
  formData: {
    codigoAlumno: string; nombreAlumno: string; apellidoAlumno: string;
    id_facultad: string; id_situacion: string; id_especialidad: string;
    creditos: string; sexo: string;
  };
  errors: { codigoAlumno: string; nombreAlumno: string; apellidoAlumno: string; };
  facultades: Facultad[];
  situaciones: Situacion[];
  especialidades: Especialidad[];
  onChangeInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onChangeSelect: (name: string, value: string) => void;
  onSubmit: () => void;
}

export default function RegistroAlumnoForm({
  formData, errors, facultades, situaciones, especialidades, onChangeInput, onChangeSelect, onSubmit
}: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* Código */}
      <div>
        <FieldLabel htmlFor="codigoAlumno" required>Código de Estudiante</FieldLabel>
        <FieldInput
          id="codigoAlumno"
          name="codigoAlumno"
          value={formData.codigoAlumno}
          onChange={onChangeInput}
          error={!!errors.codigoAlumno}
          placeholder="Ej: COD-EJEMPLO"
        />
        <FieldError>{errors.codigoAlumno}</FieldError>
      </div>

      {/* Facultad */}
      <div>
        <FieldLabel htmlFor="facultad">Facultad</FieldLabel>
        <FieldSelect
          id="facultad"
          value={formData.id_facultad}
          onChange={(e) => onChangeSelect("id_facultad", e.target.value)}
        >
          <option value="">Seleccione facultad</option>
          {facultades.map(f => (
            <option key={f.id} value={String(f.id)}>{f.nombre}</option>
          ))}
        </FieldSelect>
      </div>

      {/* Nombres */}
      <div>
        <FieldLabel htmlFor="nombreAlumno" required>Nombres</FieldLabel>
        <FieldInput
          id="nombreAlumno"
          name="nombreAlumno"
          value={formData.nombreAlumno}
          onChange={onChangeInput}
          error={!!errors.nombreAlumno}
          placeholder="Ej: María Fernanda"
        />
        <FieldError>{errors.nombreAlumno}</FieldError>
      </div>

      {/* Especialidad */}
      <div>
        <FieldLabel htmlFor="especialidad">Especialidad</FieldLabel>
        <FieldSelect
          id="especialidad"
          value={formData.id_especialidad}
          onChange={(e) => onChangeSelect("id_especialidad", e.target.value)}
          disabled={!formData.id_facultad}
        >
          <option value="">Seleccione especialidad</option>
          {especialidades.map(e => (
            <option key={e.id} value={String(e.id)}>{e.especialidad}</option>
          ))}
        </FieldSelect>
      </div>

      {/* Apellidos */}
      <div>
        <FieldLabel htmlFor="apellidoAlumno" required>Apellidos</FieldLabel>
        <FieldInput
          id="apellidoAlumno"
          name="apellidoAlumno"
          value={formData.apellidoAlumno}
          onChange={onChangeInput}
          error={!!errors.apellidoAlumno}
          placeholder="Ej: Pérez García"
        />
        <FieldError>{errors.apellidoAlumno}</FieldError>
      </div>

      {/* Situación */}
      <div>
        <FieldLabel htmlFor="situacion">Condición</FieldLabel>
        <FieldSelect
          id="situacion"
          value={formData.id_situacion}
          onChange={(e) => onChangeSelect("id_situacion", e.target.value)}
        >
          <option value="">Seleccione condición</option>
          {situaciones.map(s => (
            <option key={s.id} value={String(s.id)}>{s.situacion}</option>
          ))}
        </FieldSelect>
      </div>

      {/* Créditos */}
      <div>
        <FieldLabel htmlFor="creditos">Créditos</FieldLabel>
        <FieldInput
          id="creditos"
          name="creditos"
          type="number"
          min={0}
          value={formData.creditos}
          onChange={onChangeInput}
          placeholder="Ej: 120"
        />
      </div>

      {/* Sexo */}
      <div>
        <FieldLabel htmlFor="sexo">Sexo</FieldLabel>
        <FieldSelect
          id="sexo"
          value={formData.sexo}
          onChange={(e) => onChangeSelect("sexo", e.target.value)}
        >
          <option value="">Seleccionar sexo</option>
          <option value="Masculino">Masculino</option>
          <option value="Femenino">Femenino</option>
        </FieldSelect>
      </div>

      <div className="sm:col-span-2 mt-6 flex justify-center">
        <AppButton variant="confirm" onClick={onSubmit}>
          Registrar Estudiante
        </AppButton>
      </div>
    </div>
  );
}
