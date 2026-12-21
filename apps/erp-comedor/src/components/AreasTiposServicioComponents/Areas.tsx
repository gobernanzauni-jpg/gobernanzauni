import { useState, useEffect, useRef, useCallback } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FieldLabel, FieldInput } from "@/components/ui/Field";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Pencil, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import axios from "@/api/axiosConfig";
import AreasDesactivaidas from "@/components/AreasTiposServicioComponents/AreasDesactivadas";

interface Area { id: number; area: string; capacidad: number; }
interface Props { embedded?: boolean; }

function Areas({ embedded = false }: Props) {
  const [modo, setModo] = useState<"crear" | "editar">("crear");
  const [area, setArea] = useState("");
  const [capacidad, setCapacidad] = useState("");
  const [buscar, setBuscar] = useState("");
  const [areas, setAreas] = useState<Area[]>([]);
  const [pagina, setPagina] = useState(1);
  const porPagina = 20;
  const [ordenAlfabeticoAsc, setOrdenAlfabeticoAsc] = useState(true);
  const [selectedRowId, setSelectedRowId] = useState<number | null>(null);
  const [idSeleccionado, setIdSeleccionado] = useState<number | null>(null);
  const [mostrarModalInactivos, setMostrarModalInactivos] = useState(false);
  const [areasInactivas, setAreasInactivas] = useState<Area[]>([]);
  const { toast } = useToast();
  const baseUrl = "/area";
  const inicializado = useRef(false);

  const clearAll = () => {
    setModo("crear"); setIdSeleccionado(null); setSelectedRowId(null);
    setArea(""); setCapacidad(""); setBuscar("");
  };

  const highlightRow = (a: Area) => {
    setSelectedRowId(a.id);
    setArea(a.area);
    setCapacidad(a.capacidad.toString());
    setIdSeleccionado(a.id);
  };
  const editRow = (a: Area) => { setModo("editar"); highlightRow(a); };

  const obtenerAreas = useCallback(async (silent = false) => {
    try {
      const res = await axios.get<Area[]>(`${baseUrl}/activos`);
      const data: Area[] = res.data ?? [];
      setAreas(data);
      setPagina(1);
      if (!silent && !inicializado.current) {
        toast({ title: "Lista cargada", description: "Áreas obtenidas correctamente." });
        inicializado.current = true;
      }
    } catch {
      toast({ title: "Error al cargar áreas", description: "No se pudo obtener la lista de áreas.", variant: "destructive" });
    }
  }, [toast]);

  const obtenerInactivas = useCallback(async () => {
    try { const r = await axios.get<Area[]>(`${baseUrl}/inactivos`); setAreasInactivas(r.data ?? []); }
    catch { toast({ title: "Error", description: "No se pudo obtener las áreas inactivas.", variant: "destructive" }); }
  }, [toast]);

  const reactivarArea = useCallback(async (id: number) => {
    try {
      await axios.put(`${baseUrl}/activar/${id}`);
      toast({ title: "Área reactivada", description: "Área reactivada correctamente." });
      await obtenerInactivas();
      await obtenerAreas(true);
    } catch {
      toast({ title: "Error", description: "No se pudo reactivar el área.", variant: "destructive" });
    }
  }, [obtenerInactivas, obtenerAreas, toast]);

  const guardarArea = useCallback(async () => {
    if (!area.trim() || !capacidad.trim()) {
      toast({ title: "Campos incompletos", description: "Debe ingresar nombre de área y capacidad.", variant: "destructive" });
      return;
    }
    const capacidadNum = parseInt(capacidad, 10);
    if (!Number.isFinite(capacidadNum) || capacidadNum < 0) {
      toast({ title: "Capacidad inválida", description: "Ingrese un número válido (0 o mayor).", variant: "destructive" });
      return;
    }
    if (modo === "crear") {
      try {
        const existeRes = await axios.get<string>(`${baseUrl}/existe?nombre=${area}`);
        if (existeRes.data === "EXISTE_ACTIVA") {
          toast({ title: "Área duplicada", description: `Ya existe un área activa con el nombre "${area}".`, variant: "destructive" });
          return;
        }
      } catch {
        toast({ title: "Error de validación", description: "No se pudo verificar si el área ya existe.", variant: "destructive" });
        return;
      }
    }
    const payload = { area, capacidad: capacidadNum };
    const url = modo === "editar" && idSeleccionado !== null ? `${baseUrl}/${idSeleccionado}` : baseUrl;
    try {
      if (modo === "editar") await axios.put(url, payload);
      else await axios.post(url, payload);
      toast({ title: modo === "editar" ? "Área actualizada" : "Área registrada", description: `Área "${area}" ${modo === "editar" ? "actualizada" : "registrada"} exitosamente.` });
      clearAll();
      await obtenerAreas(true);
    } catch {
      toast({ title: "Error en la operación", description: `No se pudo ${modo === "editar" ? "actualizar" : "registrar"} el área.`, variant: "destructive" });
    }
  }, [area, capacidad, modo, idSeleccionado, obtenerAreas, toast]);

  const eliminarArea = useCallback(async (id: number) => {
    try {
      await axios.delete(`${baseUrl}/eliminar/${id}`);
      toast({ title: "Área eliminada", description: `Se eliminó el área "${areas.find((x) => x.id === id)?.area}".` });
      clearAll();
      await obtenerAreas(true);
    } catch (e: any) {
      toast({ title: "Error inesperado", description: e?.response?.data?.message || "No se pudo eliminar el área.", variant: "destructive" });
    }
  }, [areas, obtenerAreas, toast]);

  const buscarLocal = useCallback(() => {
    if (!buscar.trim()) {
      toast({ title: "Campo vacío", description: "Ingrese nombre de área.", variant: "destructive" });
      return;
    }
    const f = areas.find((a) => a.area.toLowerCase() === buscar.trim().toLowerCase());
    if (f) {
      highlightRow(f);
      toast({ title: "Área encontrada", description: `Se seleccionó el área "${f.area}".` });
    } else {
      toast({ title: "No encontrada", description: `No existe área con nombre "${buscar}".`, variant: "destructive" });
    }
  }, [buscar, areas, toast]);

  useEffect(() => { obtenerAreas(); }, [obtenerAreas]);
  useEffect(() => { setPagina(1); }, [ordenAlfabeticoAsc]);

  const areasOrdenadas = [...areas].sort((a, b) => {
    const A = a.area.toLowerCase(); const B = b.area.toLowerCase();
    return ordenAlfabeticoAsc ? A.localeCompare(B) : B.localeCompare(A);
  });
  const mostrar = areasOrdenadas.slice((pagina - 1) * porPagina, pagina * porPagina);

  const columnasArea: Column<Area>[] = [
    {
      key: "numero",
      header: "#",
      width: "10%",
      align: "center",
      className: "text-text-secondary",
      accessor: (_a, i) => (pagina - 1) * porPagina + i + 1,
    },
    {
      key: "area",
      header: "Área",
      width: "40%",
      className: "text-text-primary font-medium",
      accessor: (a) => <span className="block truncate" title={a.area}>{a.area || "—"}</span>,
    },
    {
      key: "capacidad",
      header: "Capacidad",
      width: "25%",
      align: "right",
      className: "text-text-primary",
    },
    {
      key: "accion",
      header: "Acción",
      width: "25%",
      align: "center",
      accessor: (a) => (
        <div className="flex justify-center gap-1.5">
          <RowIconButton
            variant="edit"
            icon={<Pencil className="w-4 h-4" />}
            label="Editar Área"
            onClick={(e) => { e.stopPropagation(); editRow(a); }}
          />
          <RowIconButton
            variant="delete"
            icon={<Trash2 className="w-4 h-4" />}
            label="Eliminar Área"
            onClick={(e) => { e.stopPropagation(); eliminarArea(a.id); }}
          />
        </div>
      ),
    },
  ];

  const Inner = (
    <div className="space-y-4 min-w-0" onClick={(e) => e.stopPropagation()}>
      {/* ===== Form (alta/edición en una fila) + Buscar (otra fila) ===== */}
      <div className="space-y-4 bg-surface-muted p-6 rounded-xl min-w-0">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-[200px]">
            <FieldLabel htmlFor="areaNombre">Nombre del Área</FieldLabel>
            <FieldInput id="areaNombre" type="text" value={area} placeholder="Ej: Comedor A" onChange={(e) => setArea(e.target.value)} />
          </div>
          <div className="w-[140px]">
            <FieldLabel htmlFor="areaCapacidad">Capacidad</FieldLabel>
            <FieldInput id="areaCapacidad" type="number" min={0} value={capacidad} placeholder="Ej: 120" onChange={(e) => setCapacidad(e.target.value)} />
          </div>
          <AppButton variant="confirm" onClick={(e) => { e.stopPropagation(); guardarArea(); }}>
            {modo === "editar" ? "Actualizar" : "Guardar"}
          </AppButton>
          {modo === "editar" && (
            <AppButton variant="cancel" onClick={(e) => { e.stopPropagation(); clearAll(); toast({ title: "Edición cancelada", description: "Formulario reiniciado." }); }}>
              Cancelar edición
            </AppButton>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-surface-border">
          <div className="w-[240px]">
            <FieldLabel htmlFor="areaBuscar">Buscar por Área</FieldLabel>
            <FieldInput id="areaBuscar" type="text" value={buscar} placeholder="Ej: Comedor A" onChange={(e) => setBuscar(e.target.value)} />
          </div>
          <AppButton variant="search" onClick={(e) => { e.stopPropagation(); buscarLocal(); }}>
            Buscar
          </AppButton>
          <AppButton variant="openModal" onClick={async () => { await obtenerInactivas(); setMostrarModalInactivos(true); }}>
            Ver áreas desactivadas
          </AppButton>
        </div>
      </div>

      {/* ===== Tabla ===== */}
      <div className="space-y-2">
        <div className="flex max-w-2xl mx-auto justify-end">
          <AppButton
            variant="refresh"
            size="sm"
            onClick={() => setOrdenAlfabeticoAsc((prev) => !prev)}
            title="Ordenar alfabéticamente"
          >
            Área
            {ordenAlfabeticoAsc ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </AppButton>
        </div>
        <DataTable<Area>
          columns={columnasArea}
          data={mostrar}
          keyField="id"
          maxWidth="sm"
          emptyMessage="No hay áreas para mostrar."
          onRowClick={(a) => highlightRow(a)}
          rowClassName={(a) => (selectedRowId === a.id ? "bg-brand-50" : undefined)}
          pagination={{
            page: pagina - 1,
            pageSize: porPagina,
            total: areasOrdenadas.length,
            onPageChange: (p) => setPagina(p + 1),
          }}
        />
      </div>

      {/* ===== Modal de áreas desactivadas (componente) ===== */}
      <AreasDesactivaidas
        open={mostrarModalInactivos}
        areas={areasInactivas}
        onReactivate={reactivarArea}
        onClose={() => setMostrarModalInactivos(false)}
      />
    </div>
  );

  if (embedded) return Inner;

  return (
    <div className="flex justify-center bg-surface-bg min-h-screen py-6 px-4" onClick={clearAll}>
      <Card className="bg-surface-card shadow-sm rounded-xl border border-surface-border w-full max-w-[1100px] p-6" onClick={(e) => e.stopPropagation()}>
        <CardHeader className="pb-4">
          <CardTitle className="text-brand-700 text-2xl text-center">Gestión de Áreas</CardTitle>
        </CardHeader>
        <CardContent>{Inner}</CardContent>
      </Card>
    </div>
  );
}

export default Areas;
export { Areas as AreasComponent };
