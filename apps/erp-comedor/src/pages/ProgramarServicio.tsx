import { useEffect, useState } from "react";
import axios from "../api/axiosConfig";
import ProgramacionForm from "../components/ProgramarServicioComponents/ProgramacionForm";
import MenuForm from "../components/ProgramarServicioComponents/MenuForm";
import { useToast } from "@/hooks/use-toast";
import { AppButton } from "@/components/ui/AppButton";

export default function ProgramarServicio() {
  const { toast } = useToast();

  const [step, setStep] = useState<1 | 2>(1);

  // -------- Datos de programación --------
  const [fecha, setFecha] = useState(""); // YYYY-MM-DD
  const [tipoServicio, setTipoServicio] = useState(""); // ID numérico como string
  const [tipoServicioLabel, setTipoServicioLabel] = useState(""); // Nombre visible en el paso 2
  const [rPresencial, setRPresencial] = useState(""); // Raciones presenciales
  const [rPaseLibre, setRPaseLibre] = useState("");   // Solo para compatibilidad visual (no se envía)
  const [rVirtual, setRVirtual] = useState("");       // Raciones virtuales

  // -------- Datos de menú --------
  const [menuItems, setMenuItems] = useState<string[]>(["", "", "", ""]);
  const [energia, setEnergia] = useState("");
  const [proteinas, setProteinas] = useState("");
  const [lipidos, setLipidos] = useState("");
  const [carbohidratos, setCarbohidratos] = useState("");

  // -------- Estado "Hoy" (autocompleta fecha actual) --------
  const [hoyChecked, setHoyChecked] = useState(false);
  const handleHoyToggle = () => {
    const checking = !hoyChecked;
    setHoyChecked(checking);
    if (checking) {
      const today = new Date();
      today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
      setFecha(today.toISOString().split("T")[0]);
    } else {
      setFecha("");
    }
  };

  // -------- Estado Pase Libre --------
  const [usarPaseLibre, setUsarPaseLibre] = useState(false); // Activado/desactivado
  const [conteoPaseLibre, setConteoPaseLibre] = useState(0); // Valor traído del backend

  // -------- Áreas --------
  const [areasDisponibles, setAreasDisponibles] = useState<{ id: number; area: string }[]>([]);
  const [areasSeleccionadas, setAreasSeleccionadas] = useState<number[]>([]);

  /** Cargar áreas activas al montar; seleccionar todas por defecto */
  useEffect(() => {
    axios.get<{ id: number; area: string }[]>("/area/activos").then((res) => {
      setAreasDisponibles(res.data);
      setAreasSeleccionadas(res.data.map((a) => a.id));
    }).catch(() => {});
  }, []);

  /** Refetch conteo de PL filtrado por tipo de servicio seleccionado */
  useEffect(() => {
    const fetchConteo = async () => {
      if (!tipoServicio || areasSeleccionadas.length === 0) {
        setConteoPaseLibre(0);
        return;
      }
      try {
        const params: Record<string, string> = {
          idTipoServicio: tipoServicio,
          areasIds: areasSeleccionadas.join(","),
        };
        if (fecha) params.fecha = fecha;
        const res = await axios.get<number>("/pases_libres/count", { params });
        setConteoPaseLibre(Number(res.data) || 0);
      } catch (e) {
        console.error("Error obteniendo conteo pase libre:", e);
        setConteoPaseLibre(0);
      }
    };
    fetchConteo();
  }, [tipoServicio, areasSeleccionadas, fecha]);

  useEffect(() => {
    if (usarPaseLibre) setRPaseLibre(String(conteoPaseLibre));
    else setRPaseLibre("0");
  }, [usarPaseLibre, conteoPaseLibre]);

  const parseNumeroLocale = (x: string): number => {
    if (!x) return 0;
    const n = Number(x.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const totalRaciones = parseNumeroLocale(rPresencial) + parseNumeroLocale(rVirtual);

  /** Estado para loader del botón de envío final */
  const [sending, setSending] = useState(false);

  // ---------------------- VALIDACIÓN PASO 1 → PASO 2 ----------------------
  const handleGoToStep2 = () => {
    const faltanCampos =
      !fecha ||
      !tipoServicio ||
      rPresencial === "" ||
      rVirtual === "";

    if (faltanCampos) {
      toast({
        title: "Completa el Paso 1",
        description: "Selecciona fecha, tipo de servicio y raciones.",
        variant: "destructive",
      });
      return;
    }

    if (areasSeleccionadas.length === 0) {
      toast({
        title: "Selecciona al menos un área",
        description: "Debes elegir al menos un área para distribuir las raciones.",
        variant: "destructive",
      });
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ---------------------- ENVÍO FINAL ----------------------
  const handleSubmit = async () => {
    /** Valor real de pase libre que se enviará */
    const rPL = usarPaseLibre ? conteoPaseLibre : 0;

    /** Payload final para backend */
    const payload = {
      fecha_programacion: fecha,
      id_tipo_servicio: Number(tipoServicio),
      raciones_presencial: parseNumeroLocale(rPresencial),
      raciones_pase_libre: rPL, // nombre esperado por backend
      raciones_virtual: parseNumeroLocale(rVirtual),
      areas_ids: areasSeleccionadas,
      nombre_plato: menuItems.map((s) => s.trim()).filter(Boolean).join(", "),
      energia: parseNumeroLocale(energia),
      proteinas: parseNumeroLocale(proteinas),
      lipidos: parseNumeroLocale(lipidos),
      carbohidratos: parseNumeroLocale(carbohidratos),
    };

    // Validaciones antes de enviar (Pase Libre opcional)
    if (!fecha || !tipoServicio || rPresencial === "" || rVirtual === "") {
      toast({
        title: "Faltan datos",
        description: "Revisa los campos del Paso 1 antes de guardar.",
        variant: "destructive",
      });
      setStep(1);
      return;
    }
    if (payload.raciones_presencial < rPL) {
      toast({
        title: "Error de validación",
        description: "Las raciones de pase libre no pueden ser mayores a las raciones presenciales.",
        variant: "destructive",
      });
      setStep(1);
      return;
    }

    // Envío a backend
    try {
      setSending(true);
      const res = await axios.post("/programacion/programar", payload);
      const msg = res?.data?.mensaje || "Programación realizada con éxito";
      toast({ title: "Programación enviada", description: msg });

      // Reset de todos los campos
      setFecha("");
      setHoyChecked(false);
      setTipoServicio("");
      setTipoServicioLabel("");
      setRPresencial("");
      setRVirtual("");
      setUsarPaseLibre(false);
      setRPaseLibre("0");
      setMenuItems(["", "", "", ""]);
      setEnergia(""); setProteinas(""); setLipidos(""); setCarbohidratos("");
      setAreasSeleccionadas(areasDisponibles.map((a) => a.id));
      setStep(1);
    } catch (err: any) {
      if (err?.response) {
        const status = err.response.status;
        const msg = err.response.data?.mensaje || "Ocurrió un error inesperado.";
        toast({
          title: status === 409 ? "No se puede programar" : `Error (${status})`,
          description: msg,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error de conexión",
          description: "No se pudo conectar con el servidor.",
          variant: "destructive",
        });
      }
    } finally {
      setSending(false);
    }
  };

  // ---------------------- RENDER ----------------------
  return (
    <div className="min-h-screen bg-surface-bg py-6">
      <div className="mx-auto max-w-3xl px-4">
        {/* Contenido según paso — Stepper como header del card */}
        <div className="bg-surface-card rounded-xl border border-surface-border shadow-sm overflow-hidden">
          {/* Stepper visual dentro del card */}
          <div className="px-8 py-5 flex items-center justify-center border-b border-surface-border bg-surface-bg">
            {/* Paso 1 */}
            <div className="flex items-center gap-2">
              <div className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                step >= 1 ? "bg-brand-700 text-white" : "bg-surface-muted text-text-secondary border border-surface-border"
              }`}>
                1
              </div>
              <span className={`text-sm font-medium ${step === 1 ? "text-brand-700" : "text-text-secondary"}`}>Servicio</span>
            </div>
            {/* Línea de progreso */}
            <div className="mx-4 h-0.5 w-24 relative">
              <div className="absolute inset-0 bg-surface-border rounded-full" />
              <div className={`absolute inset-y-0 left-0 bg-brand-700 rounded-full transition-all duration-300 ${step === 2 ? "w-full" : "w-0"}`} />
            </div>
            {/* Paso 2 */}
            <div className="flex items-center gap-2">
              <div className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                step === 2 ? "bg-brand-700 text-white" : "bg-surface-muted text-text-secondary border border-surface-border"
              }`}>
                2
              </div>
              <span className={`text-sm font-medium ${step === 2 ? "text-brand-700" : "text-text-secondary"}`}>Menú</span>
            </div>
          </div>
        {step === 1 && (
          <>
            <ProgramacionForm
              fecha={fecha}
              tipoServicio={tipoServicio}
              rPresencial={rPresencial}
              rPaseLibre={rPaseLibre}
              rVirtual={rVirtual}
              setFecha={setFecha}
              setTipoServicio={setTipoServicio}
              setRPresencial={setRPresencial}
              setRPaseLibre={setRPaseLibre}
              setRVirtual={setRVirtual}
              hoyChecked={hoyChecked}
              onHoyToggle={handleHoyToggle}
              usarPaseLibre={usarPaseLibre}
              setUsarPaseLibre={setUsarPaseLibre}
              conteoPaseLibre={conteoPaseLibre}
              totalRaciones={totalRaciones}
              onTipoServicioLabelChange={setTipoServicioLabel}
              areasDisponibles={areasDisponibles}
              areasSeleccionadas={areasSeleccionadas}
              onAreasChange={setAreasSeleccionadas}
            />
            <div className="mt-6 pb-6 flex justify-center">
              <AppButton variant="primary" onClick={handleGoToStep2}>
                Programar
              </AppButton>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <MenuForm
              menuItems={menuItems}
              setMenuItems={setMenuItems}
              energia={energia}
              setEnergia={setEnergia}
              proteinas={proteinas}
              setProteinas={setProteinas}
              lipidos={lipidos}
              setLipidos={setLipidos}
              carbohidratos={carbohidratos}
              setCarbohidratos={setCarbohidratos}
              titulo={`Menu Opcional para ${tipoServicioLabel || "…"}`}
            />
            <div className="mt-6 pb-6 flex justify-center gap-3">
              <AppButton variant="cancel" onClick={() => setStep(1)}>
                Volver
              </AppButton>
              <AppButton variant="confirm" onClick={handleSubmit} disabled={sending}>
                {sending ? "Guardando..." : "Guardar Programación"}
              </AppButton>
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
