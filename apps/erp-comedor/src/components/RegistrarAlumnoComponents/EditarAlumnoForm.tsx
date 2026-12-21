import { FieldLabel, FieldInput, FieldSelect } from "@/components/ui/Field";
import type { Facultad, Especialidad, Situacion } from "@/pages/RegistrarAlumno";

interface Props {
  data: {
    codigoAlumno: string;
    nombreAlumno: string;
    apellidoAlumno: string;
    id_facultad: string;
    id_situacion: string;
    id_especialidad: string;
    creditos: string;
    sexo: string;
  };
  facultades: Facultad[];
  situaciones: Situacion[];
  especialidades: Especialidad[];
  onChangeInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onChangeSelect: (name: string, value: string) => void;
}

export default function EditarAlumnoForm({
  data,
  facultades,
  situaciones,
  especialidades,
  onChangeInput,
  onChangeSelect,
}: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <FieldLabel htmlFor="edit-codigoAlumno">{"Código de Estudiante"}</FieldLabel>
        <FieldInput
          id="edit-codigoAlumno"
          type="text"
          value={data.codigoAlumno}
          disabled
        />
      </div>

      <div>
        <FieldLabel htmlFor="edit-facultad">{"Facultad"}</FieldLabel>
        <FieldSelect
          id="edit-facultad"
          value={data.id_facultad}
          onChange={(e) => onChangeSelect("id_facultad", e.target.value)}
        >
          <option value="">{"Seleccione facultad"}</option>
          {facultades.map((f) => (
            <option key={f.id} value={String(f.id)}>{f.nombre}</option>
          ))}
        </FieldSelect>
      </div>

      <div>
        <FieldLabel htmlFor="edit-nombreAlumno">{"Nombres"}</FieldLabel>
        <FieldInput
          id="edit-nombreAlumno"
          type="text"
          name="nombreAlumno"
          value={data.nombreAlumno}
          onChange={onChangeInput}
          placeholder={"Ej: José Luis"}
        />
      </div>

      <div>
        <FieldLabel htmlFor="edit-especialidad">{"Especialidad"}</FieldLabel>
        <FieldSelect
          id="edit-especialidad"
          value={data.id_especialidad}
          onChange={(e) => onChangeSelect("id_especialidad", e.target.value)}
          disabled={!data.id_facultad}
        >
          <option value="">{"Seleccione especialidad"}</option>
          {especialidades.map((e) => (
            <option key={e.id} value={String(e.id)}>{e.especialidad}</option>
          ))}
        </FieldSelect>
      </div>

      <div>
        <FieldLabel htmlFor="edit-apellidoAlumno">{"Apellidos"}</FieldLabel>
        <FieldInput
          id="edit-apellidoAlumno"
          type="text"
          name="apellidoAlumno"
          value={data.apellidoAlumno}
          onChange={onChangeInput}
          placeholder={"Ej: Canales Cuéllar"}
        />
      </div>

      <div>
        <FieldLabel htmlFor="edit-situacion">{"Condición"}</FieldLabel>
        <FieldSelect
          id="edit-situacion"
          value={data.id_situacion}
          onChange={(e) => onChangeSelect("id_situacion", e.target.value)}
        >
          <option value="">{"Seleccione condición"}</option>
          {situaciones.map((s) => (
            <option key={s.id} value={String(s.id)}>{s.situacion}</option>
          ))}
        </FieldSelect>
      </div>

      <div>
        <FieldLabel htmlFor="edit-creditos">{"Créditos"}</FieldLabel>
        <FieldInput
          id="edit-creditos"
          type="number"
          name="creditos"
          min={0}
          value={data.creditos}
          onChange={onChangeInput}
          placeholder={"Ej: 120"}
        />
      </div>

      <div>
        <FieldLabel htmlFor="edit-sexo">{"Sexo"}</FieldLabel>
        <FieldSelect
          id="edit-sexo"
          value={data.sexo}
          onChange={(e) => onChangeSelect("sexo", e.target.value)}
        >
          <option value="">{"Seleccionar sexo"}</option>
          <option value="Masculino">{"Masculino"}</option>
          <option value="Femenino">{"Femenino"}</option>
        </FieldSelect>
      </div>
    </div>
  );
}
