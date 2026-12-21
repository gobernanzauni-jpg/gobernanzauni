import { useEffect, useState, useRef, useCallback } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FieldLabel, FieldInput } from "@/components/ui/Field";
import { useToast } from "@/hooks/use-toast";
import { Plus, Minus, Clock, Save } from "lucide-react";
import axios from "@/api/axiosConfig";

interface TurnoCard {
  id?: number;
  numero: number;
  horaInicio: string;
  horaFin: string;
  idTipoServicio: number;
}

interface ConfigEmision {
  id?: number;
  horaInicioEmision: string;
  horaFinEmision: string;
  activo: boolean;
  modalidad: string;
  idTipoServicio?: number;
}

interface FilaEmision {
  svcId: number;
  svcNombre: string;
  modalidad: string;
  config: ConfigEmision | null;   // null = no existe en BD
  form: { horaInicio: string; horaFin: string; activo: boolean };
}

const MODALIDADES = ["VIRTUAL", "PRESENCIAL"] as const;

const HorariosTurno = () => {
  const { toast } = useToast();
  const inicializado = useRef(false);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  interface Servicio { id: number; nombre: string; }
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [turnosPorServicio, setTurnosPorServicio] = useState<Record<number, TurnoCard[]>>({});
  const [horaInicioServicio, setHoraInicioServicio] = useState("12:00");
  const [intervaloMinutos, setIntervaloMinutos] = useState(15);

  // Tabla de emisión: clave = `${svcId}-${modalidad}`
  const [filasEmision, setFilasEmision] = useState<Record<string, FilaEmision>>({});
  const [paginaEmision, setPaginaEmision] = useState(1);
  const porPaginaEmision = 10;

  const smallFieldClass = "h-9 w-28 px-2 text-center font-mono text-sm";

  const panelClass = "bg-surface-card border border-surface-border rounded-xl p-6 shadow-sm";

  const filaKey = (svcId: number, modalidad: string) => `${svcId}-${modalidad}`;

  const cargarConfigEmision = useCallback(async (svc: Servicio, modalidad: string) => {
    const key = filaKey(svc.id, modalidad);
    try {
      const res = await axios.get<ConfigEmision>(`/config-emision/${svc.id}/${modalidad}`);
      const cfg = res.data;
      setFilasEmision((prev) => ({
        ...prev,
        [key]: {
          svcId: svc.id,
          svcNombre: svc.nombre,
          modalidad,
          config: cfg,
          form: { horaInicio: cfg.horaInicioEmision, horaFin: cfg.horaFinEmision, activo: cfg.activo },
        },
      }));
    } catch {
      setFilasEmision((prev) => ({
        ...prev,
        [key]: {
          svcId: svc.id,
          svcNombre: svc.nombre,
          modalidad,
          config: null,
          form: { horaInicio: "", horaFin: "", activo: true },
        },
      }));
    }
  }, []);

  const cargarServiciosYTurnos = useCallback(async () => {
    try {
      const resSvc = await axios.get<Servicio[]>("/tipo_servicio/obtener");
      const dataSvc = resSvc.data;
      setServicios(dataSvc);
      if (!inicializado.current) {
        toast({ title: "Lista cargada", description: "Turnos obtenidos correctamente.", variant: "default" });
        inicializado.current = true;
      }
      const turnosMap: Record<number, TurnoCard[]> = {};
      for (const svc of dataSvc) {
        const resT = await axios.get<TurnoCard[]>(`/turno/por_servicio/${svc.id}`);
        turnosMap[svc.id] = resT.data.sort((a: any, b: any) => a.numero - b.numero);
        for (const mod of MODALIDADES) {
          cargarConfigEmision(svc, mod);
        }
      }
      setTurnosPorServicio(turnosMap);
    } catch {
      toast({ title: "Error", description: "No se pudieron cargar los servicios/turnos", variant: "destructive" });
    }
  }, [toast, cargarConfigEmision]);

  useEffect(() => { cargarServiciosYTurnos(); }, [cargarServiciosYTurnos]);

  const agregarTurno = async (svcId: number) => {
    const actuales = turnosPorServicio[svcId] || [];
    const usados = actuales.map((t) => t.numero).sort((a, b) => a - b);

    let numeroDisponible = 1;
    for (let i = 0; i < usados.length; i++) {
      if (usados[i] !== i + 1) {
        numeroDisponible = i + 1;
        break;
      } else {
        numeroDisponible = usados.length + 1;
      }
    }

    const nuevaHoraInicio = actuales.length ? actuales[actuales.length - 1].horaFin : horaInicioServicio;
    const [h, m] = nuevaHoraInicio.split(":").map(Number);
    const inicio = new Date(); inicio.setHours(h); inicio.setMinutes(m);
    const fin = new Date(inicio.getTime() + intervaloMinutos * 60000);

    if (fin.getHours() >= 24 || (fin.getHours() === 23 && fin.getMinutes() > 59)) {
      toast({ title: "Límite de horario", description: "No se pueden agregar turnos más allá de las 23:59.", variant: "destructive" });
      return;
    }
    const horaFin = fin.toTimeString().substring(0, 5);
    if (horaFin <= nuevaHoraInicio) {
      toast({ title: "Hora inválida", description: "La hora de fin debe ser mayor que la de inicio.", variant: "destructive" });
      return;
    }

    try {
      const res = await axios.post("/turno", { numero: numeroDisponible, horaInicio: nuevaHoraInicio, horaFin, idTipoServicio: svcId });
      const nuevo = res.data;
      setTurnosPorServicio((prev) => {
        const lista = prev[svcId] || [];
        return {
          ...prev,
          [svcId]: [...lista, { id: nuevo.id, numero: nuevo.numero, horaInicio: nuevo.horaInicio, horaFin: nuevo.horaFin, idTipoServicio: svcId }]
            .sort((a, b) => a.numero - b.numero),
        };
      });
      toast({ title: "Turno creado", description: `Turno ${numeroDisponible} fue agregado.`, variant: "default" });
    } catch {
      toast({ title: "Error", description: "No se pudo crear el nuevo turno.", variant: "destructive" });
    }
  };

  const guardarTodosLosTurnos = async (svcId: number) => {
    const turnos = [...(turnosPorServicio[svcId] || [])].sort((a, b) => a.numero - b.numero);
    const [h, m] = horaInicioServicio.split(":").map(Number);
    const inicioBase = new Date(); inicioBase.setHours(h); inicioBase.setMinutes(m);
    const turnosActualizados = turnos.map((t, i) => {
      const inicio = new Date(inicioBase.getTime() + i * intervaloMinutos * 60000);
      const fin = new Date(inicio.getTime() + intervaloMinutos * 60000);
      return { ...t, horaInicio: inicio.toTimeString().substring(0, 5), horaFin: fin.toTimeString().substring(0, 5) };
    });
    setTurnosPorServicio((prev) => ({ ...prev, [svcId]: turnosActualizados }));
    for (const turno of turnosActualizados) {
      if (!turno.id) continue;
      try {
        await axios.put(`/turno/${turno.id}`, { horaInicio: turno.horaInicio, horaFin: turno.horaFin });
      } catch {
        toast({ title: "Error", description: `Error al actualizar el turno ${turno.numero}.`, variant: "destructive" });
        return;
      }
    }
    toast({ title: "Éxito", description: "Todos los turnos fueron actualizados correctamente.", variant: "default" });
  };

  const eliminarTurno = async (svcId: number, id?: number) => {
    if (!id) return;
    try {
      await axios.delete(`/turno/${id}`);
      toast({ title: "Turno eliminado", description: `El turno fue eliminado correctamente.`, variant: "default" });
      setTurnosPorServicio((prev) => ({ ...prev, [svcId]: prev[svcId].filter((t) => t.id !== id) }));
    } catch {
      toast({ title: "Error", description: "No se pudo eliminar el turno.", variant: "destructive" });
    }
  };

  const quitarUltimoTurno = (svcId: number) => {
    const actuales = turnosPorServicio[svcId] || [];
    if (actuales.length === 0) return;
    const turnoAEliminar = actuales[actuales.length - 1];
    if (!turnoAEliminar.id) {
      setTurnosPorServicio((prev) => ({ ...prev, [svcId]: prev[svcId].slice(0, -1) }));
    } else {
      eliminarTurno(svcId, turnoAEliminar.id);
    }
  };

  const showPicker = (key: string) => {
    const el = inputRefs.current[key] as HTMLInputElement | null;
    // @ts-ignore
    el?.showPicker?.();
  };

  const setFormField = (svcId: number, modalidad: string, field: "horaInicio" | "horaFin" | "activo", value: string | boolean) => {
    const key = filaKey(svcId, modalidad);
    setFilasEmision((prev) => {
      const fila = prev[key];
      if (!fila) return prev;
      return { ...prev, [key]: { ...fila, form: { ...fila.form, [field]: value } } };
    });
  };

  const guardarEmision = async (svcId: number, modalidad: string) => {
    const key = filaKey(svcId, modalidad);
    const fila = filasEmision[key];
    if (!fila) return;
    const body = {
      horaInicioEmision: fila.form.horaInicio,
      horaFinEmision: fila.form.horaFin,
      activo: fila.form.activo,
      modalidad,
      idTipoServicio: svcId,
    };
    try {
      if (fila.config?.id) {
        await axios.put(`/config-emision/${fila.config.id}`, body);
      } else {
        await axios.post("/config-emision", body);
      }
      toast({ title: "Guardado", description: `Emisión ${modalidad} de ${fila.svcNombre} actualizada.`, variant: "default" });
      cargarConfigEmision({ id: svcId, nombre: fila.svcNombre }, modalidad);
    } catch (err: any) {
      const msg = err?.response?.data ?? "No se pudo guardar la configuración.";
      toast({ title: "Error", description: String(msg), variant: "destructive" });
    }
  };

  // Construir filas de la tabla en orden: por servicio, luego VIRTUAL y PRESENCIAL
  const filasTabla: FilaEmision[] = servicios.flatMap((svc) =>
    MODALIDADES.map((mod) => filasEmision[filaKey(svc.id, mod)]).filter(Boolean) as FilaEmision[]
  );
  const filasEmisionPagina = filasTabla.slice(
    (paginaEmision - 1) * porPaginaEmision,
    paginaEmision * porPaginaEmision,
  );

  const columnasEmision: Column<FilaEmision>[] = [
    {
      key: "servicio",
      header: "Servicio",
      className: "font-medium text-text-primary whitespace-nowrap",
      accessor: (fila) => fila.svcNombre,
    },
    {
      key: "modalidad",
      header: "Modalidad",
      accessor: (fila) => (
        <span
          className={`inline-block px-2 py-0.5 rounded-lg text-xs font-semibold ${
            fila.modalidad === "VIRTUAL"
              ? "bg-blue-100 text-blue-800"
              : "bg-brand-50 text-brand-700"
          }`}
        >
          {fila.modalidad}
        </span>
      ),
    },
    {
      key: "horaInicio",
      header: "Hora Inicio",
      accessor: (fila) => {
        const key = filaKey(fila.svcId, fila.modalidad);
        return (
          <div className="relative w-28">
            <FieldInput
              type="time"
              value={fila.form.horaInicio}
              onChange={(e) => setFormField(fila.svcId, fila.modalidad, "horaInicio", e.target.value)}
              className={`${smallFieldClass} pr-7`}
              ref={(el) => { inputRefs.current[`tabla-inicio-${key}`] = el; }}
            />
            <Clock
              className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 cursor-pointer text-text-secondary"
              onClick={() => showPicker(`tabla-inicio-${key}`)}
            />
          </div>
        );
      },
    },
    {
      key: "horaFin",
      header: "Hora Fin",
      accessor: (fila) => {
        const key = filaKey(fila.svcId, fila.modalidad);
        return (
          <div className="relative w-28">
            <FieldInput
              type="time"
              value={fila.form.horaFin}
              onChange={(e) => setFormField(fila.svcId, fila.modalidad, "horaFin", e.target.value)}
              className={`${smallFieldClass} pr-7`}
              ref={(el) => { inputRefs.current[`tabla-fin-${key}`] = el; }}
            />
            <Clock
              className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 cursor-pointer text-text-secondary"
              onClick={() => showPicker(`tabla-fin-${key}`)}
            />
          </div>
        );
      },
    },
    {
      key: "activo",
      header: "Activo",
      align: "center",
      accessor: (fila) => (
        <button
          onClick={() => setFormField(fila.svcId, fila.modalidad, "activo", !fila.form.activo)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full border-2 transition-colors duration-300 ease-out ${
            fila.form.activo
              ? "bg-action-secondary border-action-secondary"
              : "bg-surface-muted border-surface-border"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-surface-card shadow transition-transform ${
              fila.form.activo ? "translate-x-5" : "translate-x-1"
            }`}
          />
        </button>
      ),
    },
    {
      key: "estado",
      header: "Estado",
      className: "whitespace-nowrap",
      accessor: (fila) =>
        fila.config === null && !fila.form.horaInicio ? (
          <span className="inline-block px-2 py-0.5 rounded-lg text-xs font-semibold bg-surface-muted text-text-secondary">
            Sin configurar
          </span>
        ) : fila.config?.activo ? (
          <span className="inline-block px-2 py-0.5 rounded-lg text-xs font-semibold bg-green-100 text-green-800">
            Activo
          </span>
        ) : fila.config && !fila.config.activo ? (
          <span className="inline-block px-2 py-0.5 rounded-lg text-xs font-semibold bg-red-100 text-red-800">
            Inactivo
          </span>
        ) : (
          <span className="inline-block px-2 py-0.5 rounded-lg text-xs font-semibold bg-surface-muted text-text-secondary">
            Sin configurar
          </span>
        ),
    },
    {
      key: "acciones",
      header: "Acciones",
      align: "center",
      accessor: (fila) => (
        <AppButton
          variant="confirm"
          size="md"
          className="h-8 px-3 text-sm"
          onClick={() => guardarEmision(fila.svcId, fila.modalidad)}
          aria-label="Guardar configuración"
        >
          <Save size={15} />
          Guardar
        </AppButton>
      ),
    },
  ];

  return (
    <div className="horarios-turno-page bg-surface-bg min-h-screen p-4 md:p-6">
      <div className="max-w-[1200px] mx-auto">
      <h1 className="text-2xl font-bold text-brand-700 text-center mb-5">
        Gestión de Horarios de Turnos
      </h1>

      <div className="space-y-8">
        {servicios.map((svc) => (
          <section key={svc.id} className={panelClass}>
            {/* Nombre del servicio */}
            <h2 className="text-xl md:text-2xl text-center text-brand-700 font-semibold mb-4">
              {svc.nombre}
            </h2>

            {/* Acciones */}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <span className="text-sm font-semibold text-text-primary">
                Administrar turnos de {svc.nombre}
              </span>
              <AppButton variant="refresh" className="h-10" onClick={() => agregarTurno(svc.id)}>
                <Plus className="w-4 h-4" />
                Agregar turno
              </AppButton>
              <AppButton variant="destructive" className="h-10" onClick={() => quitarUltimoTurno(svc.id)}>
                <Minus className="w-4 h-4" />
                Quitar turno
              </AppButton>
            </div>

            {/* Configuración de serie */}
            <div className="flex flex-wrap items-end gap-4 mb-6">
              <div>
                <FieldLabel htmlFor={`base-${svc.id}`}>
                  Hora de inicio del servicio
                </FieldLabel>
                <div className="relative w-28">
                  <FieldInput
                    id={`base-${svc.id}`}
                    type="time"
                    value={horaInicioServicio}
                    onChange={(e) => setHoraInicioServicio(e.target.value)}
                    className={`${smallFieldClass} pr-8`}
                    ref={(el) => { inputRefs.current[`base-${svc.id}`] = el; }}
                  />
                  <Clock
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 cursor-pointer text-text-secondary"
                    onClick={() => showPicker(`base-${svc.id}`)}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor={`intervalo-${svc.id}`}>
                  Intervalo (minutos)
                </FieldLabel>
                <FieldInput
                  id={`intervalo-${svc.id}`}
                  type="number"
                  min={1}
                  value={intervaloMinutos}
                  onChange={(e) => setIntervaloMinutos(Number(e.target.value))}
                  className={smallFieldClass}
                />
              </div>

              <AppButton variant="confirm" className="h-10" onClick={() => guardarTodosLosTurnos(svc.id)}>
                Guardar cambios
              </AppButton>
            </div>

            {/* ── CAMBIO 1: Tarjetas con ícono Clock por línea ── */}
            <div className="grid grid-cols-5 gap-3">
              {(turnosPorServicio[svc.id] || [])
                .sort((a, b) => a.numero - b.numero)
                .map((turno, idx) => (
                  <div
                    key={turno.id ?? idx}
                    className="p-2 bg-surface-card rounded-xl shadow-sm border border-surface-border hover:border-brand-700 transition-colors duration-300 ease-out"
                  >
                    <p className="text-center text-sm font-semibold text-text-primary mb-1.5">
                      Turno {turno.numero}
                    </p>
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-xs text-text-secondary">Ini.</span>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-text-secondary shrink-0" strokeWidth={2.5} />
                        <span className="text-base font-mono font-semibold text-text-primary">{turno.horaInicio}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-center gap-0.5 mt-1">
                      <span className="text-xs text-text-secondary">Fin</span>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-text-secondary shrink-0" strokeWidth={2.5} />
                        <span className="text-base font-mono font-semibold text-text-primary">{turno.horaFin}</span>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        ))}

        {/* ── CAMBIO 2: Tabla global de Emisión de Tickets ── */}
        <section className={panelClass}>
          <h2 className="text-xl md:text-2xl text-center text-brand-700 font-semibold mb-6">
            Configuración de Emisión de Tickets
          </h2>

          <DataTable<FilaEmision>
            columns={columnasEmision}
            data={filasEmisionPagina}
            getRowKey={(fila) => filaKey(fila.svcId, fila.modalidad)}
            emptyMessage="Cargando configuraciones..."
            pagination={{
              page: paginaEmision - 1,
              pageSize: porPaginaEmision,
              total: filasTabla.length,
              onPageChange: (p) => setPaginaEmision(p + 1),
            }}
          />
        </section>
      </div>
      </div>
    </div>
  );
};

export default HorariosTurno;
