import { useEffect, useState, useRef, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AppButton } from "@/components/ui/AppButton";
import { useToast } from "@/hooks/use-toast";
import { Clock, Lock } from "lucide-react";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import axios from "@/api/axiosConfig";

const UNI_RED = "#8B0000";

interface TurnoProgramado {
  id?: number;
  numero: number;
  horaInicio: string;
  horaFin: string;
}

interface ModalEditarTurnosProps {
  idProgramacion: number;
  open: boolean;
  onClose: () => void;
}

export default function ModalEditarTurnos({
  idProgramacion,
  open,
  onClose,
}: ModalEditarTurnosProps) {
  const { toast } = useToast();
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [turnos, setTurnos] = useState<TurnoProgramado[]>([]);
  const [turnosEliminados, setTurnosEliminados] = useState<number[]>([]);
  const [horaInicioBase, setHoraInicioBase] = useState("07:00");
  const [intervaloMinutos, setIntervaloMinutos] = useState(15);
  const [ajusteManual, setAjusteManual] = useState(false);
  const [tieneTickets, setTieneTickets] = useState(false);

  const CARD_W = 172;
  const GAP = 16;
  const PADDING_X = 24;
  const GRID_MIN_W = 5 * CARD_W + 4 * GAP;
  const CONTENT_MIN_W = GRID_MIN_W + 2 * PADDING_X;

  // Lógica para cargar los turnos, ahora con axios
  const cargarTurnos = useCallback(async () => {
    setAjusteManual(false);
    try {
      const [resTurnos, resTickets] = await Promise.all([
        axios.get(`/programacion/turnos/${idProgramacion}`),
        axios.get(`/programacion/${idProgramacion}/tiene-tickets`),
      ]);
      const data: TurnoProgramado[] = resTurnos.data;
      setTurnos((data ?? []).sort((a, b) => a.numero - b.numero));
      setTieneTickets(resTickets.data?.tieneTickets === true);
    } catch {
      toast({ title: "Error al cargar turnos", variant: "destructive" });
    }
  }, [idProgramacion, toast]);

  useEffect(() => {
    if (open) {
      setTurnosEliminados([]);
      setTieneTickets(false);
      cargarTurnos();
    }
  }, [open, cargarTurnos]);

  const actualizarCampo = (
    idx: number,
    campo: keyof TurnoProgramado,
    valor: string
  ) => {
    setAjusteManual(true);
    setTurnos((prev) => {
      const nuevos = [...prev];
      nuevos[idx] = { ...nuevos[idx], [campo]: valor };
      return nuevos;
    });
  };

  const agregarTurno = () => {
    const nuevos = [...turnos];
    const numero = nuevos.length ? nuevos[nuevos.length - 1].numero + 1 : 1;
    const ultimaHoraFin = nuevos.length
      ? nuevos[nuevos.length - 1].horaFin
      : horaInicioBase;

    const [h, m] = ultimaHoraFin.split(":").map(Number);
    const inicio = new Date();
    inicio.setHours(h);
    inicio.setMinutes(m);
    const fin = new Date(inicio.getTime() + intervaloMinutos * 60000);

    nuevos.push({
      numero,
      horaInicio: inicio.toTimeString().substring(0, 5),
      horaFin: fin.toTimeString().substring(0, 5),
    });
    setTurnos(nuevos);
  };

  const quitarUltimoTurno = () => {
    setTurnos((prev) => {
      const copia = [...prev];
      const ultimo = copia.pop();
      if (ultimo?.id) setTurnosEliminados((del) => [...del, ultimo.id!]);
      return copia;
    });
  };

  useEffect(() => {
    if (!open || ajusteManual) return;
    let inicio = new Date();
    const [h, m] = horaInicioBase.split(":").map(Number);
    inicio.setHours(h);
    inicio.setMinutes(m);

    const nuevos: TurnoProgramado[] = turnos.map((t, i) => {
      const fin = new Date(inicio.getTime() + intervaloMinutos * 60000);
      const turno = {
        ...t,
        numero: i + 1,
        horaInicio: inicio.toTimeString().substring(0, 5),
        horaFin: fin.toTimeString().substring(0, 5),
      };
      inicio = fin;
      return turno;
    });

    setTurnos(nuevos);
  }, [horaInicioBase, intervaloMinutos, ajusteManual, open, turnos.length]);

  // Lógica para guardar los cambios, ahora con axios
  const guardarTodosLosCambios = async () => {
    try {
      await axios.put(
        `/programacion/${idProgramacion}/reemplazar-turnos`,
        turnos.map((t, i) => ({
          numero: i + 1,
          horaInicio: t.horaInicio,
          horaFin: t.horaFin,
        }))
      );
      toast({ title: "Turnos y raciones actualizados correctamente." });
      onClose();
    } catch (e: any) {
      const msg: string =
        e.response?.data?.error ??
        "Error al guardar cambios";
      toast({ title: msg, variant: "destructive" });
    }
  };

  const showPicker = (key: string) => {
    const el = inputRefs.current[key] as HTMLInputElement | null;
    // @ts-ignore
    el?.showPicker?.();
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        className="p-0 rounded-2xl bg-white shadow-2xl border-0 overflow-hidden max-h-[88vh]"
        style={{
          minWidth: CONTENT_MIN_W,
          maxWidth: "98vw",
          width: "fit-content",
        }}
      >
        {/* Header */}
        <div className="px-6 py-4" style={{ background: UNI_RED }}>
          <DialogHeader className="p-0">
            <DialogTitle className="text-white text-2xl md:text-3xl font-semibold">
              Editar Turnos Programados
            </DialogTitle>
          </DialogHeader>
        </div>

        {/* Contenido con ScrollArea */}
        <ScrollArea className="px-6 py-6 h-[70vh]">
          <div className="space-y-6">
            {/* Banner de bloqueo cuando ya hay tickets emitidos */}
            {tieneTickets && (
              <div className="bg-amber-50 border border-amber-200 rounded-md p-3 mb-2 flex items-center gap-2 text-sm text-amber-800">
                <Lock size={14} className="flex-shrink-0" />
                <span>
                  Los turnos no pueden modificarse: ya existen tickets emitidos
                  para este servicio. Solo se pueden editar las horas de cada turno.
                </span>
              </div>
            )}

            {/* Controles superiores */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Hora inicio base
                </label>
                <div className="relative w-[140px]">
                  <Input
                    type="time"
                    value={horaInicioBase}
                    onChange={(e) => setHoraInicioBase(e.target.value)}
                    className="h-11 pr-8 rounded-xl border-2 border-slate-300 bg-gray-50 text-gray-900 font-medium focus:bg-white"
                    ref={(el) => {
                      inputRefs.current["base"] = el;
                    }}
                  />
                  <Clock
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 cursor-pointer text-slate-700"
                    onClick={() => showPicker("base")}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Intervalo (minutos)
                </label>
                <Input
                  type="number"
                  min={1}
                  value={intervaloMinutos}
                  onChange={(e) => setIntervaloMinutos(Number(e.target.value))}
                  className="h-11 w-[140px] rounded-xl border-2 border-slate-300 bg-gray-50 text-gray-900 font-medium focus:bg-white"
                />
              </div>

              <div className="flex gap-3 sm:col-span-2 lg:col-span-3">
                <AppButton variant="refresh" onClick={agregarTurno} disabled={tieneTickets}>
                  + Agregar turno
                </AppButton>
                <AppButton variant="destructive" onClick={quitarUltimoTurno} disabled={tieneTickets}>
                  - Quitar turno
                </AppButton>
              </div>
            </div>

            {/* Grid */}
            <div
              className="grid gap-4"
              style={{ gridTemplateColumns: `repeat(5, ${CARD_W}px)` }}
            >
              {turnos.map((t, i) => (
                <div
                  key={i}
                  className="rounded-2xl border-2 border-orange-300 bg-white p-3 shadow-sm hover:shadow transition"
                  style={{ width: CARD_W }}
                >
                  <h3 className="text-slate-900 font-semibold mb-2 text-center">
                    Turno {t.numero}
                  </h3>

                  <div className="mb-3">
                    <div className="text-xs font-semibold text-slate-700 mb-1">
                      Inicio
                    </div>
                    <div className="relative">
                      <Input
                        type="time"
                        value={t.horaInicio}
                        onChange={(e) =>
                          actualizarCampo(i, "horaInicio", e.target.value)
                        }
                        className="h-10 pr-8 rounded-xl border-2 border-slate-300 bg-gray-50 text-gray-900 font-medium focus:bg-white"
                        ref={(el) => {
                          inputRefs.current[`inicio-${i}`] = el;
                        }}
                      />
                      <Clock
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer text-slate-700"
                        onClick={() => showPicker(`inicio-${i}`)}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-1">
                      Fin
                    </div>
                    <div className="relative">
                      <Input
                        type="time"
                        value={t.horaFin}
                        onChange={(e) =>
                          actualizarCampo(i, "horaFin", e.target.value)
                        }
                        className="h-10 pr-8 rounded-xl border-2 border-slate-300 bg-gray-50 text-gray-900 font-medium focus:bg-white"
                        ref={(el) => {
                          inputRefs.current[`fin-${i}`] = el;
                        }}
                      />
                      <Clock
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer text-slate-700"
                        onClick={() => showPicker(`fin-${i}`)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="flex justify-center gap-3 pt-2">
              <AppButton variant="confirm" onClick={guardarTodosLosCambios}>
                Guardar cambios
              </AppButton>
              <AppButton variant="cancel" onClick={onClose}>
                Cancelar
              </AppButton>
            </div>
          </div>

          {/* Barra de scroll personalizada */}
          <ScrollBar orientation="vertical" />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
