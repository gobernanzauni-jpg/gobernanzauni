import { useEffect, useMemo, useState } from "react";
import axios from "../api/axiosConfig";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import RegistroAlumnoForm from "@/components/RegistrarAlumnoComponents/RegistroAlumnoForm";
import ImportarExcelCard from "@/components/RegistrarAlumnoComponents/ImportarExcelCard";
import BuscarAlumnoCard from "@/components/RegistrarAlumnoComponents/BuscarAlumnoCard";
import EditarAlumnoForm from "@/components/RegistrarAlumnoComponents/EditarAlumnoForm";
import { AppButton } from "@/components/ui/AppButton";
import { Search, UserPlus } from "lucide-react";
import ShowMessageModal from "@/components/RegistrarAlumnoComponents/ShowMessageModal";
import ErroresExcelModal from "@/components/RegistrarAlumnoComponents/ErroresExcelModal";
import ConfirmModal from "@/components/ShowMessage";
import { motion } from "framer-motion";

export interface Facultad { id: number; nombre: string; }
export interface Especialidad { id: number; especialidad: string; }
export interface Situacion { id: number; situacion: string; }

interface AlumnoBusquedaItem {
  id: number;
  codigoAlumno: string;
  nombreAlumno: string;
  apellidoAlumno: string;
}

type TabKey = "registrar" | "editar";

const MIN_SEARCH_LENGTH = 3;
const SEARCH_LIMIT = 20;

export default function RegistrarAlumno() {
  const { toast } = useToast();

  const initialTab: TabKey = useMemo(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab");
    return t === "editar" ? "editar" : "registrar";
  }, []);

  const [tab, setTab] = useState<TabKey>(initialTab);
  const [facultades, setFacultades] = useState<Facultad[]>([]);
  const [situaciones, setSituaciones] = useState<Situacion[]>([]);
  const [especialidadesRegistro, setEspecialidadesRegistro] = useState<Especialidad[]>([]);
  const [especialidadesEdicion, setEspecialidadesEdicion] = useState<Especialidad[]>([]);

  const [formData, setFormData] = useState({
    codigoAlumno: "",
    nombreAlumno: "",
    apellidoAlumno: "",
    id_facultad: "",
    id_situacion: "",
    id_especialidad: "",
    creditos: "",
    sexo: "",
  });
  const [errorsRegistro, setErrorsRegistro] = useState({
    codigoAlumno: "",
    nombreAlumno: "",
    apellidoAlumno: "",
  });

  const [formUpdateData, setFormUpdateData] = useState({
    codigoAlumno: "",
    nombreAlumno: "",
    apellidoAlumno: "",
    id_facultad: "",
    id_situacion: "",
    id_especialidad: "",
    creditos: "",
    sexo: "",
  });
  const [codigoBusqueda, setCodigoBusqueda] = useState("");
  const [busquedaAlumno, setBusquedaAlumno] = useState("");
  const [alumnoBuscado, setAlumnoBuscado] = useState<any | null>(null);
  const [resultadosBusqueda, setResultadosBusqueda] = useState<AlumnoBusquedaItem[]>([]);
  const [busquedaLoading, setBusquedaLoading] = useState(false);
  const [mostrarDropdownBusqueda, setMostrarDropdownBusqueda] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMessage, setModalMessage] = useState("");
  const [modalLoading, setModalLoading] = useState(false);
  const [previewFilas, setPreviewFilas] = useState<number[]>([]);
  const [totalErrores, setTotalErrores] = useState(0);
  const [erroresDetalle, setErroresDetalle] = useState<{ fila?: number; mensaje: string }[]>([]);
  const [detalleOpen, setDetalleOpen] = useState(false);

  const [openDelete, setOpenDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const setTabAndUrl = (t: TabKey) => {
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    q.set("tab", t);
    window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`);
  };

  useEffect(() => {
    (async () => {
      try {
        const [resF, resS] = await Promise.all([
          axios.get(`/facultad/obtener_todas`),
          axios.get(`/situacion/obtener_todas`),
        ]);
        setFacultades(resF.data ?? []);
        setSituaciones(resS.data ?? []);
      } catch {
        toast({
          title: "Error de red",
          description: "No se pudo obtener la lista de facultades/situaciones.",
          variant: "destructive",
        });
      }
    })();
  }, [toast]);

  useEffect(() => {
    if (!formData.id_facultad) return setEspecialidadesRegistro([]);
    axios.get(`/especialidad/obtener_por_facultad/${formData.id_facultad}`)
      .then((res) => setEspecialidadesRegistro(res.data ?? []))
      .catch(() => setEspecialidadesRegistro([]));
  }, [formData.id_facultad]);

  useEffect(() => {
    if (!formUpdateData.id_facultad) return setEspecialidadesEdicion([]);
    axios.get(`/especialidad/obtener_por_facultad/${formUpdateData.id_facultad}`)
      .then((res) => setEspecialidadesEdicion(res.data ?? []))
      .catch(() => setEspecialidadesEdicion([]));
  }, [formUpdateData.id_facultad]);

  useEffect(() => {
    if (tab !== "editar" || !mostrarDropdownBusqueda) {
      setBusquedaLoading(false);
      return;
    }

    const texto = busquedaAlumno.trim();
    if (texto.length < MIN_SEARCH_LENGTH) {
      setResultadosBusqueda([]);
      setBusquedaLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setBusquedaLoading(true);
      try {
        const res = await axios.get(`/alumno/buscar-parcial`, {
          params: { query: texto, limit: SEARCH_LIMIT },
          signal: controller.signal,
        });
        setResultadosBusqueda(Array.isArray(res.data) ? res.data : []);
      } catch (e: any) {
        if (e?.code !== "ERR_CANCELED" && e?.name !== "CanceledError") {
          setResultadosBusqueda([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setBusquedaLoading(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [busquedaAlumno, mostrarDropdownBusqueda, tab]);

  const handleChangeRegistro = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    let error = "";

    if (name === "codigoAlumno") {
      const trimmed = value.replace(/\s/g, "");
      if (!/^[A-Z0-9]{9}$/i.test(trimmed)) error = "9 caracteres alfanum\u00e9ricos.";
      setFormData({ ...formData, [name]: trimmed });
      setErrorsRegistro({ ...errorsRegistro, [name]: error });
      return;
    }

    if (name === "nombreAlumno" || name === "apellidoAlumno") {
      const valido = /^[\p{L}'\-\s]+$/u.test(value);
      if (!valido) error = "Solo letras y espacios.";
    }

    setFormData({ ...formData, [name]: value });
    setErrorsRegistro({ ...errorsRegistro, [name]: error });
  };

  const handleSelectChangeRegistro = (name: string, value: string) => {
    setFormData({
      ...formData,
      [name]: value,
      ...(name === "id_facultad" ? { id_especialidad: "" } : null),
    });
  };

  const handleSubmitRegistro = async () => {
    if (!formData.codigoAlumno || !formData.nombreAlumno || !formData.apellidoAlumno || !formData.id_facultad) {
      toast({ title: "Campos incompletos", description: "Debe llenar los campos obligatorios.", variant: "destructive" });
      return;
    }

    if (errorsRegistro.codigoAlumno || errorsRegistro.nombreAlumno || errorsRegistro.apellidoAlumno) {
      toast({ title: "Acci\u00f3n no posible", description: "Verifique los campos.", variant: "destructive" });
      return;
    }

    try {
      const res = await axios.post(`/alumno`, {
        codigoAlumno: formData.codigoAlumno,
        nombreAlumno: formData.nombreAlumno,
        apellidoAlumno: formData.apellidoAlumno,
        idFacultad: Number(formData.id_facultad),
        idSituacion: Number(formData.id_situacion),
        idEspecialidad: Number(formData.id_especialidad),
        creditos: formData.creditos !== "" ? Number(formData.creditos) : null,
        sexo: formData.sexo || null,
      });
      toast({ title: "Estudiante registrado.", description: res.data?.mensaje ?? "Operaci\u00f3n exitosa", variant: "default" });
      setFormData({ codigoAlumno: "", nombreAlumno: "", apellidoAlumno: "", id_facultad: "", id_situacion: "", id_especialidad: "", creditos: "", sexo: "" });
      setEspecialidadesRegistro([]);
      setErrorsRegistro({ codigoAlumno: "", nombreAlumno: "", apellidoAlumno: "" });
    } catch (e: any) {
      const msg = e.response?.data?.message || "Ocurri\u00f3 un error al registrar.";
      toast({ title: "Error", description: msg, variant: "destructive" });
    }
  };

  const obtenerCodigoDesdeBusqueda = (valor: string) => valor.split(" - ")[0].trim();

  const handleBuscarAlumno = async (codigoParam?: string) => {
    const textoBase = codigoParam ?? busquedaAlumno.trim();
    const codigoObjetivo = obtenerCodigoDesdeBusqueda(textoBase);

    if (!codigoObjetivo) {
      toast({ title: "C\u00f3digo vac\u00edo", description: "Ingrese un c\u00f3digo para buscar.", variant: "destructive" });
      return;
    }

    try {
      const res = await axios.get(`/alumno/buscar/${codigoObjetivo}`);
      const a = res.data;
      setCodigoBusqueda(codigoObjetivo);
      setAlumnoBuscado(a);
      setFormUpdateData({
        codigoAlumno: a.codigoAlumno,
        nombreAlumno: a.nombreAlumno,
        apellidoAlumno: a.apellidoAlumno,
        id_facultad: String(a.facultad.id),
        id_situacion: String(a.situacion.id),
        id_especialidad: String(a.especialidad.id),
        creditos: a.creditos != null ? String(a.creditos) : "",
        sexo: a.sexo ?? "",
      });
      const resE = await axios.get(`/especialidad/obtener_por_facultad/${a.facultad.id}`);
      setEspecialidadesEdicion(resE.data ?? []);
      setBusquedaAlumno(`${a.codigoAlumno} - ${a.apellidoAlumno}, ${a.nombreAlumno}`);
      setResultadosBusqueda([]);
      setMostrarDropdownBusqueda(false);
      toast({ title: "Estudiante encontrado", description: `${a.nombreAlumno} ${a.apellidoAlumno}`, variant: "default" });
    } catch {
      setCodigoBusqueda("");
      setAlumnoBuscado(null);
      setFormUpdateData({
        codigoAlumno: "",
        nombreAlumno: "",
        apellidoAlumno: "",
        id_facultad: "",
        id_situacion: "",
        id_especialidad: "",
        creditos: "",
        sexo: "",
      });
      setEspecialidadesEdicion([]);
      toast({ title: "No encontrado", description: `No existe estudiante con c\u00f3digo "${codigoObjetivo}".`, variant: "destructive" });
    }
  };

  const handleActualizarAlumno = async () => {
    try {
      await axios.put(`/alumno/actualizar`, {
        codigoAlumno: formUpdateData.codigoAlumno,
        nombreAlumno: formUpdateData.nombreAlumno,
        apellidoAlumno: formUpdateData.apellidoAlumno,
        idFacultad: Number(formUpdateData.id_facultad),
        idSituacion: Number(formUpdateData.id_situacion),
        idEspecialidad: Number(formUpdateData.id_especialidad),
        creditos: formUpdateData.creditos !== "" ? Number(formUpdateData.creditos) : null,
        sexo: formUpdateData.sexo || null,
      } as any);
      toast({
        title: "Estudiante actualizado",
        description: `C\u00f3digo: ${formUpdateData.codigoAlumno} - ${formUpdateData.nombreAlumno} ${formUpdateData.apellidoAlumno}.`,
        variant: "default",
      });
    } catch {
      toast({ title: "Error", description: "Error al actualizar.", variant: "destructive" });
    }
  };

  const handleEliminarAlumno = async () => {
    try {
      await axios.delete(`/alumno/eliminar/${codigoBusqueda}`);
      setAlumnoBuscado(null);
      setFormUpdateData({ codigoAlumno: "", nombreAlumno: "", apellidoAlumno: "", id_facultad: "", id_situacion: "", id_especialidad: "", creditos: "", sexo: "" });
      setCodigoBusqueda("");
      setBusquedaAlumno("");
      setResultadosBusqueda([]);
      setMostrarDropdownBusqueda(false);
      toast({ title: "Estudiante eliminado", description: `Se elimin\u00f3 el estudiante ${codigoBusqueda}.`, variant: "default" });
    } catch (e: any) {
      const mensajeError = e.response?.data?.message || "Error al eliminar";
      toast({ title: "No se pudo eliminar", description: mensajeError, variant: "destructive" });
      throw e;
    }
  };

  const handleSeleccionarAlumno = (alumno: AlumnoBusquedaItem) => {
    setBusquedaAlumno(`${alumno.codigoAlumno} - ${alumno.apellidoAlumno}, ${alumno.nombreAlumno}`);
    setResultadosBusqueda([]);
    setMostrarDropdownBusqueda(false);
    void handleBuscarAlumno(alumno.codigoAlumno);
  };

  return (
    <div className="min-h-screen bg-surface-bg p-4 md:p-6">
      <Card className="w-full max-w-4xl mx-auto rounded-xl border border-surface-border bg-surface-card shadow-sm">
        <CardHeader className="pb-0">
          <div className="flex w-full justify-center">
            <SegmentedControl
              value={tab}
              onChange={setTabAndUrl}
              options={[
                { value: "registrar", label: "Registrar", icon: <UserPlus className="h-4 w-4" /> },
                { value: "editar", label: "Editar / Eliminar", icon: <Search className="h-4 w-4" /> },
              ]}
            />
          </div>
        </CardHeader>

        <CardContent className="px-5 pb-8 pt-6 md:px-8">
          <motion.div
            key={tab}
            initial={{ opacity: 0, height: "auto" }}
            animate={{ opacity: 1, height: "auto" }}
            transition={{ duration: 0.2 }}
            className="min-h-[650px]"
          >
            <Tabs value={tab} onValueChange={(v) => setTabAndUrl(v as TabKey)}>
              <TabsContent value="registrar" className="space-y-6">
                <h2 className="text-center text-xl font-semibold text-brand-700">{"Registrar Estudiante"}</h2>

                <RegistroAlumnoForm
                  formData={formData}
                  errors={errorsRegistro}
                  facultades={facultades}
                  situaciones={situaciones}
                  especialidades={especialidadesRegistro}
                  onChangeInput={handleChangeRegistro}
                  onChangeSelect={handleSelectChangeRegistro}
                  onSubmit={handleSubmitRegistro}
                />

                <div className="my-6 h-px bg-slate-200" />

                <ImportarExcelCard
                  onUpload={async (file, onProgress) => {
                    setModalMessage("Procesando registros... por favor espera.");
                    setModalLoading(true);
                    setModalOpen(true);

                    const form = new FormData();
                    form.append("file", file);

                    try {
                      const res = await axios.post(`/alumno/cargar_excel`, form, {
                        onUploadProgress: (ev) => {
                          if (ev.total) onProgress(Math.round((ev.loaded * 100) / ev.total));
                        },
                      });

                      const data = res.data ?? {};
                      const filas: number[] = Array.isArray(data.errores_filas) ? data.errores_filas : [];
                      const detalle: { fila?: number; mensaje: string }[] =
                        Array.isArray(data.errores_detalle) ? data.errores_detalle : [];
                      const total: number =
                        Number.isFinite(data.total_errores) ? Number(data.total_errores)
                        : (Array.isArray(data.errores) ? data.errores.length : 0);

                      const okFlag = data.ok === true || total === 0;
                      const baseMsg = data.mensaje || (okFlag
                        ? "Todos los estudiantes fueron registrados correctamente."
                        : "Algunos registros no pudieron ser cargados.");

                      setModalLoading(false);
                      setModalMessage(baseMsg);
                      setPreviewFilas(filas.slice(0, 5));
                      setTotalErrores(total);
                      setErroresDetalle(detalle);
                    } catch (e: any) {
                      setModalLoading(false);
                      const msg = e?.response?.data?.message || e?.message || "No se pudo procesar el archivo.";
                      setModalMessage(`Error: ${msg}`);
                      setPreviewFilas([]);
                      setTotalErrores(0);
                      setErroresDetalle([]);
                    }
                  }}
                  onDownloadTemplate={async () => {
                    try {
                      const res = await axios.get(`/alumno/descargar_plantilla`, { responseType: "blob" });
                      const url = window.URL.createObjectURL(new Blob([res.data]));
                      const link = document.createElement("a");
                      link.href = url;
                      link.setAttribute("download", "plantilla-alumnos.xlsx");
                      document.body.appendChild(link);
                      link.click();
                      link.remove();
                      window.URL.revokeObjectURL(url);
                    } catch {
                      toast({ title: "Error en la descarga", description: "No se pudo descargar la plantilla.", variant: "destructive" });
                    }
                  }}
                />
              </TabsContent>

              <TabsContent value="editar" className="space-y-6">
                <h2 className="text-center text-xl font-semibold text-brand-700">{"Editar / Eliminar Estudiante"}</h2>

                <div className="mt-2">
                  <BuscarAlumnoCard
                    value={busquedaAlumno}
                    onChange={(value) => {
                      setBusquedaAlumno(value);
                      setMostrarDropdownBusqueda(true);
                    }}
                    onBuscar={handleBuscarAlumno}
                    resultados={resultadosBusqueda}
                    loading={busquedaLoading}
                    minChars={MIN_SEARCH_LENGTH}
                    showDropdown={mostrarDropdownBusqueda}
                    onFocus={() => setMostrarDropdownBusqueda(true)}
                    onBlur={() => {
                      window.setTimeout(() => setMostrarDropdownBusqueda(false), 150);
                    }}
                    onSelectAlumno={handleSeleccionarAlumno}
                  />
                </div>

                {!alumnoBuscado ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-slate-600">
                    {"Busca un estudiante para editar o eliminar."}
                  </div>
                ) : (
                  <>
                    <EditarAlumnoForm
                      data={formUpdateData}
                      facultades={facultades}
                      situaciones={situaciones}
                      especialidades={especialidadesEdicion}
                      onChangeInput={(e) => setFormUpdateData({ ...formUpdateData, [e.target.name]: e.target.value })}
                      onChangeSelect={(name, value) =>
                        setFormUpdateData((prev) => ({
                          ...prev,
                          [name]: value,
                          ...(name === "id_facultad" ? { id_especialidad: "" } : null),
                        }))
                      }
                    />

                    <div className="mt-4 flex flex-col items-center gap-3">
                      <AppButton variant="confirm" className="w-40" onClick={handleActualizarAlumno}>
                        Actualizar
                      </AppButton>

                      <AppButton variant="destructive" className="w-40" onClick={() => setOpenDelete(true)}>
                        Eliminar
                      </AppButton>
                    </div>
                  </>
                )}
              </TabsContent>
            </Tabs>
          </motion.div>
        </CardContent>
      </Card>

      <ShowMessageModal
        open={modalOpen}
        message={modalMessage}
        loading={modalLoading}
        onClose={() => setModalOpen(false)}
        previewFilas={previewFilas}
        totalErrores={totalErrores}
        onVerMas={totalErrores > 0 ? () => setDetalleOpen(true) : undefined}
      />

      <ErroresExcelModal
        open={detalleOpen}
        onClose={() => setDetalleOpen(false)}
        errores={erroresDetalle}
      />

      <ConfirmModal
        open={openDelete && !!formUpdateData.codigoAlumno}
        title={"Eliminar estudiante"}
        message={`\u00bfDeseas eliminar al estudiante ${formUpdateData.codigoAlumno}?`}
        confirmText={"Eliminar"}
        cancelText={"Cancelar"}
        loading={deleting}
        onCancel={() => {
          if (deleting) return;
          setOpenDelete(false);
        }}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await handleEliminarAlumno();
          } catch {
          } finally {
            setDeleting(false);
            setOpenDelete(false);
          }
        }}
      />
    </div>
  );
}
