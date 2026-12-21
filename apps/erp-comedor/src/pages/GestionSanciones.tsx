import { useState, useEffect, useRef, useMemo } from "react";
import axios from "../api/axiosConfig";
import { AppButton } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldLabel, FieldInput, FieldTextarea, FieldError } from "@/components/ui/Field";
import { DateField } from "@/components/ui/DateField";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { useToast } from "@/hooks/use-toast";
import {
  Upload,
  Download,
  Search,
  Pencil,
  Trash,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
} from "lucide-react";
import ShowMessageModal from "@/components/ShowMessage";

interface Sancion {
  id: number;
  codigo: string;
  apellidos: string;
  nombres: string;
  especialidad: string;
  fechaInicio: string;
  fechaFin: string;
  estado: number;
  motivo: string;
}

type EstadoStr = "1" | "2";

const MIN_CHARS = 3;
const MAX_RESULTS = 20;
const PAGE_SIZE = 10;

/** ---------------- Utilidades de estado ---------------- **/
const normalize = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

// Normaliza a 1|2 (número) evitando que "inactiva" coincida con "activa"
function toEstadoId(v: any): 1 | 2 {
  if (v === 1 || v === "1") return 1;
  if (v === 2 || v === "2") return 2;
  if (typeof v === "boolean") return v ? 1 : 2;
  if (typeof v === "number") return v === 0 ? 2 : 1;
  if (typeof v === "string") {
    const t = normalize(v);
    if (t === "activa" || t === "activo" || t === "true" || t === "1") return 1;
    if (
      t === "inactiva" ||
      t === "inactivo" ||
      t === "false" ||
      t === "0" ||
      t === "desactivada" ||
      t === "desactivado"
    )
      return 2;
  }
  return 2;
}
function toEstadoStr(v: any): EstadoStr {
  return toEstadoId(v) === 1 ? "1" : "2";
}

/** ---------------- Otras utilidades ---------------- **/
const normalizeText = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const toDateInput = (value: string) => {
  if (!value) return "";
  if (value.includes("T")) return value.split("T")[0];
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
    const [dd, mm, yyyy] = value.split("/");
    return `${yyyy}-${mm}-${dd}`;
  }
  return value;
};

const formatDateView = (dateString: string) => {
  if (!dateString) return "";
  const only = dateString.includes("T") ? dateString.split("T")[0] : dateString;
  const [y, m, d] = only.split("-");
  if (!y || !m || !d) return dateString;
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  return dt.toLocaleDateString("es-PE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
};

const GestionSanciones = () => {
  const { toast } = useToast();

  const [sanciones, setSanciones] = useState<Sancion[]>([]);
  const [alumnos, setAlumnos] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  // paginación
  const [page, setPage] = useState(1);

  // modales
  const [modalOpen, setModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  // selección
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [selectedSanction, setSelectedSanction] = useState<Sancion | null>(
    null,
  );

  // form sanción
  const [motivo, setMotivo] = useState("");
  const [fechaInicial, setFechaInicial] = useState("");
  const [fechaFinal, setFechaFinal] = useState("");
  const [estadoSancion, setEstadoSancion] = useState<EstadoStr>("1");
  const [searchTermModal, setSearchTermModal] = useState("");

  // upload
  const [selectedFileSanciones, setSelectedFileSanciones] =
    useState<File | null>(null);
  const fileInputRefSanciones = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  // submitting / deleting
  const [submitting, setSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // orden por estado (ciclo: none -> activa -> inactiva)
  const [ordenEstado, setOrdenEstado] = useState<
    "none" | "activa" | "inactiva"
  >("none");
  const toggleOrdenEstado = () =>
    setOrdenEstado((p) =>
      p === "none" ? "activa" : p === "activa" ? "inactiva" : "none",
    );

  const estados = [
    { id: "1" as const, nombre: "Activa" },
    { id: "2" as const, nombre: "Inactiva" },
  ];

  const fetchSanciones = async () => {
    try {
      const { data } = await axios.get("/sanciones");
      setSanciones(
        (data ?? []).map((s: any) => ({
          id: s.id,
          codigo: s.codigoAlumno,
          apellidos: s.apellidoAlumno,
          nombres: s.nombreAlumno,
          especialidad: s.especialidad,
          fechaInicio: s.fechaInicial,
          fechaFin: s.fechaFinal,
          estado: toEstadoId(s.estado),
          motivo: s.descripcion,
        })),
      );
    } catch {
      toast({
        title: "Error",
        description: "No se pudieron cargar las sanciones",
        variant: "destructive",
      });
    }
  };

  const fetchAlumnos = async () => {
    try {
      const { data } = await axios.get("/alumno");
      setAlumnos(data ?? []);
    } catch {
      toast({
        title: "Error",
        description: "No se pudieron cargar los estudiantes",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    fetchSanciones();
  }, []);

  // filtros + orden
  const filteredSanciones = useMemo(() => {
    const t = normalizeText(searchTerm);
    let arr = !t
      ? [...sanciones]
      : sanciones.filter(
          (s) =>
            normalizeText(s.codigo).includes(t) ||
            normalizeText(s.nombres).includes(t) ||
            normalizeText(s.apellidos).includes(t),
        );

    if (ordenEstado !== "none") {
      arr = [...arr].sort((a, b) => {
        const ea = toEstadoId(a.estado);
        const eb = toEstadoId(b.estado);
        return ordenEstado === "activa" ? ea - eb : eb - ea; // 1 antes que 2 o al revés
      });
    }

    return arr;
  }, [sanciones, searchTerm, ordenEstado]);

  // paginación dependiente
  useEffect(() => {
    setPage(1);
  }, [filteredSanciones.length, searchTerm, ordenEstado]);

  const sancionesPaginadas = useMemo(
    () => filteredSanciones.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredSanciones, page],
  );

  // modal aplicar
  const handleOpenModal = () => {
    setSelectedStudent(null);
    setMotivo("");
    setFechaInicial("");
    setFechaFinal("");
    setSearchTermModal("");
    if (alumnos.length === 0) fetchAlumnos();
    setModalOpen(true);
  };

  const handleEditSanction = (s: Sancion) => {
    setSelectedSanction(s);
    setMotivo(s.motivo);
    setFechaInicial(toDateInput(s.fechaInicio));
    setFechaFinal(toDateInput(s.fechaFin));
    setEstadoSancion(toEstadoStr(s.estado));
    setEditError(null);
    setEditModalOpen(true);
  };

  const handleUpdateSanction = async () => {
    if (!selectedSanction) return;

    const dIni = new Date(fechaInicial);
    const dFin = new Date(fechaFinal);
    if (
      !(fechaInicial && fechaFinal) ||
      isNaN(dIni.getTime()) ||
      isNaN(dFin.getTime())
    ) {
      toast({
        title: "Fechas inválidas",
        description: "Usa el formato YYYY-MM-DD.",
        variant: "destructive",
      });
      return;
    }
    if (dIni >= dFin) {
      toast({
        title: "Error en fechas",
        description: "La fecha de inicio debe ser anterior a la final.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    setEditError(null);
    try {
      await axios.put(`/sanciones/${selectedSanction.codigo}`, {
        fechaInicial,
        fechaFinal,
        descripcion: motivo,
        codigoAlumno: selectedSanction.codigo,
        idEstado: Number(estadoSancion),
      });

      // Optimista en UI
      setSanciones((prev) =>
        prev.map((s) =>
          s.id === selectedSanction.id
            ? {
                ...s,
                fechaInicio: fechaInicial,
                fechaFin: fechaFinal,
                motivo,
                estado: Number(estadoSancion),
              }
            : s,
        ),
      );

      setEditModalOpen(false);
      toast({
        title: "Éxito",
        description: "Sanción actualizada correctamente.",
      });
      fetchSanciones();
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        "Hubo un error al actualizar la sanción.";
      setEditError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSanction = (id: number) => {
    setSelectedSanction(sanciones.find((s) => s.id === id) || null);
    setDeleteModalOpen(true);
  };

  const confirmDeleteSanction = async () => {
    if (!selectedSanction) return;
    setDeleting(true);
    try {
      await axios.delete(`/sanciones/${selectedSanction.id}`);
      toast({ title: "Éxito", description: "Sanción eliminada correctamente" });
      await fetchSanciones();
      setDeleteModalOpen(false);
      setSelectedSanction(null);
    } catch {
      toast({
        title: "Error",
        description: "Hubo un error al eliminar la sanción",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateSanction = async () => {
    try {
      await axios.post("/sanciones", {
        codigoAlumno: selectedStudent.codigoAlumno,
        descripcion: motivo,
        fechaInicial,
        fechaFinal,
        idEstado: 1,
      });

      toast({ title: "Éxito", description: "Sanción creada correctamente" });
      setModalOpen(false);
      setSelectedStudent(null);
      setMotivo("");
      setFechaInicial("");
      setFechaFinal("");
      setSearchTerm("");
      await fetchSanciones();
    } catch {
      toast({
        title: "Error",
        description: "Hubo un error al aplicar la sanción",
        variant: "destructive",
      });
    }
  };

  const handleApplySanction = () => {
    if (!selectedStudent || !fechaInicial || !fechaFinal || !motivo) {
      toast({
        title: "Datos incompletos",
        description: "Complete todos los campos.",
        variant: "destructive",
      });
      return;
    }
    if (new Date(fechaInicial) >= new Date(fechaFinal)) {
      toast({
        title: "Error en fechas",
        description: "La fecha de inicio debe ser anterior a la final",
        variant: "destructive",
      });
      return;
    }
    handleCreateSanction();
  };

  // upload
  function handleFileChangeSanciones(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files?.length) setSelectedFileSanciones(e.target.files[0]);
  }
  async function handleUploadSanciones() {
    if (!selectedFileSanciones) {
      toast({
        title: "Error",
        description: "Seleccione un archivo primero",
        variant: "destructive",
      });
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFileSanciones);
      await axios.post("/sanciones/cargarexcelsanciones", formData);
      toast({ title: "Éxito", description: "Archivo subido correctamente" });
      setSelectedFileSanciones(null);
      if (fileInputRefSanciones.current)
        fileInputRefSanciones.current.value = "";
      await fetchSanciones();
    } catch {
      toast({
        title: "Error",
        description: "No se pudo subir el archivo",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  // typeahead alumnos
  const filteredAlumnos = useMemo(() => {
    const t = normalizeText(searchTermModal);
    if (t.length < MIN_CHARS) return [];
    return alumnos
      .filter(
        (a) =>
          normalizeText(a.codigoAlumno).includes(t) ||
          normalizeText(a.nombreAlumno).includes(t) ||
          normalizeText(a.apellidoAlumno).includes(t),
      )
      .slice(0, MAX_RESULTS);
  }, [alumnos, searchTermModal]);

  const columnasSanciones: Column<Sancion>[] = [
    { key: "codigo", header: "Código", className: "text-text-primary whitespace-nowrap" },
    { key: "apellidos", header: "Apellidos", className: "text-text-primary whitespace-nowrap" },
    { key: "nombres", header: "Nombres", className: "text-text-primary whitespace-nowrap" },
    { key: "especialidad", header: "Especialidad", className: "text-text-primary whitespace-nowrap" },
    {
      key: "fechaInicio",
      header: "Fecha Inicio",
      className: "text-text-primary whitespace-nowrap",
      accessor: (s) => formatDateView(s.fechaInicio),
    },
    {
      key: "fechaFin",
      header: "Fecha Fin",
      className: "text-text-primary whitespace-nowrap",
      accessor: (s) => formatDateView(s.fechaFin),
    },
    {
      key: "estado",
      header: "Estado",
      accessor: (s) =>
        toEstadoId(s.estado) === 1 ? (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
            Activa
          </span>
        ) : (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-surface-muted text-text-secondary">
            Inactiva
          </span>
        ),
    },
    {
      key: "motivo",
      header: "Motivo",
      accessor: (s) => (
        <span className="line-clamp-2" title={s.motivo}>
          {s.motivo}
        </span>
      ),
    },
    {
      key: "acciones",
      header: "Acciones",
      align: "center",
      accessor: (s) => (
        <div className="flex justify-center gap-2">
          <RowIconButton
            variant="edit"
            icon={<Pencil className="w-4 h-4" />}
            label="Modificar"
            onClick={() => handleEditSanction(s)}
          />
          <RowIconButton
            variant="delete"
            icon={<Trash className="w-4 h-4" />}
            label="Eliminar"
            onClick={() => handleDeleteSanction(s.id)}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="bg-surface-bg min-h-screen p-4 md:p-6">
      <div className="max-w-[1200px] mx-auto">
        <div className="bg-surface-card border border-surface-border rounded-xl shadow-sm p-6 space-y-6">
          <h2 className="text-lg font-semibold text-brand-700 text-center">Gestión de Sanciones</h2>
          {/* Todos los controles en una sola fila, agrupados por función con separadores */}
          <div className="flex flex-wrap items-center gap-3">
            <AppButton variant="primary" className="h-10" onClick={handleOpenModal}>
              Aplicar Sanción
            </AppButton>

            <div className="hidden md:block h-6 w-px bg-surface-border" />

            <AppButton
              variant="exportTemplate"
              onClick={async () => {
                try {
                  const res = await axios.get(
                    "/sanciones/descargar_plantilla_sanciones",
                    { responseType: "blob" },
                  );
                  const url = window.URL.createObjectURL(
                    new Blob([res.data]),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "plantilla_sanciones.xlsx";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  window.URL.revokeObjectURL(url);
                } catch {
                  toast({
                    title: "Error",
                    description: "No se pudo descargar la plantilla.",
                    variant: "destructive",
                  });
                }
              }}
            >
              <Download className="w-4 h-4" />
              Descargar Plantilla
            </AppButton>

            <AppButton
              variant="exportReport"
              onClick={async () => {
                try {
                  const res = await axios.get(
                    "/sanciones/exportarexcelsanciones",
                    { responseType: "blob" },
                  );
                  const url = window.URL.createObjectURL(
                    new Blob([res.data]),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "sanciones.xlsx";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  window.URL.revokeObjectURL(url);
                } catch {
                  toast({
                    title: "Error",
                    description: "No se pudo descargar el archivo",
                    variant: "destructive",
                  });
                }
              }}
            >
              <Download className="w-4 h-4" />
              Descargar Reporte
            </AppButton>

            <label className="relative w-64 border border-field-border rounded-lg overflow-hidden flex items-center px-4 h-10 bg-field-bg hover:bg-surface-hover cursor-pointer transition-colors duration-300 ease-out">
              <Upload className="w-5 h-5 text-text-secondary mr-2 flex-shrink-0" />
              <span className="text-sm text-text-secondary truncate">
                {selectedFileSanciones
                  ? selectedFileSanciones.name
                  : "Seleccione archivo .xlsx"}
              </span>
              <input
                type="file"
                accept=".xlsx"
                onChange={handleFileChangeSanciones}
                ref={fileInputRefSanciones}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
            <AppButton
              variant="confirm"
              className="h-10"
              onClick={handleUploadSanciones}
              disabled={!selectedFileSanciones || loading}
            >
              <Upload className="w-4 h-4" />
              {loading ? "Subiendo..." : "Subir"}
            </AppButton>

            <div className="hidden md:block h-6 w-px bg-surface-border" />

            <div className="relative flex-1 min-w-[220px] max-w-[420px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <FieldInput
                placeholder="Buscar por código, nombre o apellido…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>

            <AppButton
              variant="refresh"
              size="sm"
              onClick={toggleOrdenEstado}
              title={
                ordenEstado === "none"
                  ? "Ordenar por estado"
                  : ordenEstado === "activa"
                    ? "Activa primero (clic para Inactiva primero)"
                    : "Inactiva primero (clic para Sin ordenar)"
              }
            >
              Estado
              {ordenEstado === "none" && <ArrowUpDown className="w-4 h-4 opacity-70" />}
              {ordenEstado === "activa" && <ChevronUp className="w-4 h-4" />}
              {ordenEstado === "inactiva" && <ChevronDown className="w-4 h-4" />}
            </AppButton>
          </div>

          <DataTable<Sancion>
            columns={columnasSanciones}
            data={sancionesPaginadas}
            keyField="id"
            emptyMessage="No se encontraron sanciones con el criterio actual."
            pagination={{
              page: page - 1,
              pageSize: PAGE_SIZE,
              total: filteredSanciones.length,
              onPageChange: (p) => setPage(p + 1),
            }}
          />
        </div>
      </div>

      {/* Confirmación con tu ShowMessageModal */}
      <ShowMessageModal
        open={deleteModalOpen && !!selectedSanction}
        title="Eliminar sanción"
        message="¿Deseas eliminar esta sanción?"
        confirmText="Eliminar"
        cancelText="Cancelar"
        loading={deleting}
        onCancel={() => {
          if (deleting) return;
          setDeleteModalOpen(false);
          setSelectedSanction(null);
        }}
        onConfirm={confirmDeleteSanction}
      />

      {/* Modal editar */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent
          className="bg-surface-card shadow-lg rounded-xl border border-surface-border p-6 max-w-md"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Modificar Sanción</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <DateField id="edit-fecha-inicial" label="Fecha Inicial" value={fechaInicial} onChange={setFechaInicial} />
            </div>
            <div>
              <DateField id="edit-fecha-final" label="Fecha Final" value={fechaFinal} onChange={setFechaFinal} />
            </div>
            <div>
              <FieldLabel htmlFor="edit-motivo">Motivo</FieldLabel>
              <FieldTextarea
                id="edit-motivo"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className="min-h-[96px]"
              />
            </div>
            <div>
              <FieldLabel>Estado</FieldLabel>
              <RadioGroup
                name="edit-estado"
                value={estadoSancion}
                onChange={setEstadoSancion}
                options={estados.map((e) => ({ value: e.id, label: e.nombre }))}
              />
            </div>

            <FieldError>{editError}</FieldError>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <AppButton
                variant="cancel"
                className="w-full h-10"
                onClick={() => {
                  setEditError(null);
                  setEditModalOpen(false);
                }}
              >
                Cancelar
              </AppButton>
              <AppButton
                variant="confirm"
                className="w-full h-10"
                onClick={handleUpdateSanction}
                disabled={submitting}
              >
                {submitting ? "Guardando..." : "Actualizar Sanción"}
              </AppButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal aplicar sanción */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent
          className="bg-surface-card shadow-lg rounded-xl border border-surface-border p-6 max-w-md"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Aplicar Sanción a Estudiante</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="relative">
              <FieldLabel htmlFor="buscar-estudiante" required>Buscar Estudiante</FieldLabel>
              <FieldInput
                id="buscar-estudiante"
                type="text"
                placeholder="Código, nombre o apellido…"
                value={searchTermModal}
                onChange={(e) => setSearchTermModal(e.target.value)}
              />
              {searchTermModal.length > 0 &&
                searchTermModal.length < MIN_CHARS && (
                  <div className="mt-1 text-xs text-text-secondary">
                    Escribe al menos {MIN_CHARS} caracteres para buscar.
                  </div>
                )}
              {searchTermModal.length >= MIN_CHARS &&
                filteredAlumnos.length > 0 && (
                  <ul className="absolute z-10 w-full bg-surface-card border border-surface-border rounded-lg shadow-lg max-h-60 overflow-y-auto mt-1">
                    {filteredAlumnos.map((alumno) => (
                      <li
                        key={alumno.codigoAlumno}
                        className="p-2 hover:bg-surface-hover cursor-pointer"
                        onClick={() => {
                          setSelectedStudent(alumno);
                          setSearchTermModal(
                            `${alumno.codigoAlumno} - ${alumno.apellidoAlumno}, ${alumno.nombreAlumno}`,
                          );
                        }}
                      >
                        {alumno.codigoAlumno} - {alumno.apellidoAlumno},{" "}
                        {alumno.nombreAlumno}
                      </li>
                    ))}
                    {alumnos.length > MAX_RESULTS && (
                      <li className="p-2 text-xs text-text-secondary">
                        Mostrando máximo {MAX_RESULTS} resultados. Refina tu
                        búsqueda.
                      </li>
                    )}
                  </ul>
                )}
            </div>

            {selectedStudent && (
              <div className="bg-surface-muted p-3 rounded-lg">
                <p className="font-semibold">
                  {selectedStudent.codigoAlumno} -{" "}
                  {selectedStudent.apellidoAlumno},{" "}
                  {selectedStudent.nombreAlumno}
                </p>
              </div>
            )}

            {selectedStudent && (
              <div className="space-y-4">
                <div>
                  <DateField id="apply-fecha-inicial" label="Fecha Inicial" required value={fechaInicial} onChange={setFechaInicial} />
                </div>
                <div>
                  <DateField id="apply-fecha-final" label="Fecha Final" required value={fechaFinal} onChange={setFechaFinal} />
                </div>
                <div>
                  <FieldLabel htmlFor="apply-motivo" required>Motivo</FieldLabel>
                  <FieldTextarea
                    id="apply-motivo"
                    placeholder="Detalle de la sanción..."
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    className="min-h-[96px]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <AppButton variant="cancel" className="w-full h-10" onClick={() => setModalOpen(false)}>
                Cancelar
              </AppButton>
              <AppButton
                variant="confirm"
                className="w-full h-10"
                onClick={handleApplySanction}
                disabled={!selectedStudent}
              >
                Aplicar Sanción
              </AppButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GestionSanciones;
