import { useState, useEffect, useRef, useCallback } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { RowIconButton } from "@/components/ui/RowIconButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FieldLabel, FieldInput } from "@/components/ui/Field";
import { CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Pencil, ChevronUp, ChevronDown } from "lucide-react";
import axios from "@/api/axiosConfig";

interface TipoServicio {
  id: number;
  nombre: string;
}

interface Props {
  embedded?: boolean;
}

function TiposServicio({ embedded = false }: Props) {
  const [modo, setModo] = useState<"crear" | "editar">("crear");
  const [nombre, setNombre] = useState("");
  const [buscar, setBuscar] = useState("");
  const [servicios, setServicios] = useState<TipoServicio[]>([]);
  const [pagina, setPagina] = useState(1);
  const porPagina = 20;
  const [ordenAlfabeticoAsc, setOrdenAlfabeticoAsc] = useState(true);
  const [selectedRowId, setSelectedRowId] = useState<number | null>(null);
  const [idSeleccionado, setIdSeleccionado] = useState<number | null>(null);
  const { toast } = useToast();
  const baseUrl = "/tipo_servicio";
  const inicializado = useRef(false);

  const clearAll = () => {
    setModo("crear");
    setIdSeleccionado(null);
    setSelectedRowId(null);
    setNombre("");
    setBuscar("");
  };

  const highlightRow = (s: TipoServicio) => {
    setSelectedRowId(s.id);
    setNombre(s.nombre);
    setIdSeleccionado(s.id);
  };

  const editRow = (s: TipoServicio) => {
    setModo("editar");
    highlightRow(s);
  };

  const obtenerServicios = useCallback(async (silent = false) => {
    try {
      const res = await axios.get(`${baseUrl}/obtener`);
      const data: TipoServicio[] = res.data ?? [];
      setServicios(data);
      setPagina(1);
      if (!silent && !inicializado.current) {
        toast({
          title: "Lista cargada",
          description: "Servicios obtenidos.",
        });
        inicializado.current = true;
      }
    } catch {
      toast({
        title: "Error al cargar servicios",
        description: "No se pudo obtener la lista de servicios.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const guardarServicio = useCallback(async () => {
    if (!nombre.trim()) {
      toast({
        title: "Campo incompleto",
        description: "Debe ingresar nombre del servicio.",
        variant: "destructive",
      });
      return;
    }

    if (modo === "crear") {
      const yaExiste = servicios.some(
        (s) => s.nombre.toLowerCase() === nombre.trim().toLowerCase()
      );
      if (yaExiste) {
        toast({
          title: "Servicio duplicado",
          description: `Ya existe un tipo de servicio con el nombre "${nombre}".`,
          variant: "destructive",
        });
        return;
      }
    }

    const payload = { nombre };
    const url =
      modo === "editar" && idSeleccionado !== null
        ? `${baseUrl}/${idSeleccionado}`
        : baseUrl;

    try {
      if (modo === "editar") await axios.put(url, payload);
      else await axios.post(url, payload);

      toast({
        title:
          modo === "editar" ? "Servicio actualizado" : "Servicio registrado",
        description: `Servicio "${nombre}" ${
          modo === "editar" ? "actualizado" : "registrado"
        }.`,
      });

      clearAll();
      await obtenerServicios(true);
    } catch {
      toast({
        title: "Error en la operación",
        description: `No se pudo ${
          modo === "editar" ? "actualizar" : "registrar"
        } el servicio.`,
        variant: "destructive",
      });
    }
  }, [nombre, modo, servicios, idSeleccionado, obtenerServicios, toast]);

  const buscarLocal = useCallback(() => {
    if (!buscar.trim()) {
      toast({
        title: "Campo vacío",
        description: "Ingrese nombre del servicio.",
        variant: "destructive",
      });
      return;
    }
    const f = servicios.find(
      (s) => s.nombre.toLowerCase() === buscar.trim().toLowerCase()
    );
    if (f) {
      highlightRow(f);
      toast({
        title: "Encontrado",
        description: `Se seleccionó "${f.nombre}".`,
      });
    } else {
      toast({
        title: "No encontrado",
        description: `No existe servicio con nombre "${buscar}".`,
        variant: "destructive",
      });
    }
  }, [buscar, servicios, toast]);

  useEffect(() => {
    obtenerServicios();
  }, [obtenerServicios]);

  useEffect(() => {
    setPagina(1);
  }, [ordenAlfabeticoAsc]);

  const serviciosOrdenados = [...servicios].sort((a, b) =>
    ordenAlfabeticoAsc
      ? a.nombre.localeCompare(b.nombre)
      : b.nombre.localeCompare(a.nombre)
  );
  const mostrar = serviciosOrdenados.slice(
    (pagina - 1) * porPagina,
    pagina * porPagina
  );

  const columnasServicio: Column<TipoServicio>[] = [
    {
      key: "numero",
      header: "#",
      width: "15%",
      align: "center",
      className: "text-text-secondary",
      accessor: (_s, i) => (pagina - 1) * porPagina + i + 1,
    },
    {
      key: "nombre",
      header: "Servicio",
      width: "60%",
      className: "text-text-primary font-medium",
      accessor: (s) => <span className="block truncate" title={s.nombre}>{s.nombre}</span>,
    },
    {
      key: "editar",
      header: "Editar",
      width: "25%",
      align: "center",
      accessor: (s) => (
        <RowIconButton
          variant="edit"
          icon={<Pencil className="w-4 h-4" />}
          label="Modificar Tipo Servicio"
          onClick={(e) => { e.stopPropagation(); editRow(s); }}
        />
      ),
    },
  ];

  const Inner = (
    <div className="space-y-4 min-w-0" onClick={(e) => e.stopPropagation()}>
      {/* ===== Form (alta/edición en una fila) + Buscar (otra fila) ===== */}
      <div className="space-y-4 bg-surface-muted p-6 rounded-xl min-w-0">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-[220px]">
            <FieldLabel htmlFor="tipoServicioNombre">
              Nombre del Servicio
            </FieldLabel>
            <FieldInput
              id="tipoServicioNombre"
              type="text"
              value={nombre}
              placeholder="Ej: Almuerzo"
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>

          <AppButton
            variant="confirm"
            onClick={(e) => {
              e.stopPropagation();
              guardarServicio();
            }}
          >
            {modo === "editar" ? "Actualizar" : "Guardar"}
          </AppButton>

          {modo === "editar" && (
            <AppButton
              variant="cancel"
              onClick={(e) => {
                e.stopPropagation();
                clearAll();
                toast({
                  title: "Edición cancelada",
                  description: "Formulario reiniciado.",
                });
              }}
            >
              Cancelar
            </AppButton>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-surface-border">
          <div className="w-[240px]">
            <FieldLabel htmlFor="tipoServicioBuscar">
              Buscar por Servicio
            </FieldLabel>
            <FieldInput
              id="tipoServicioBuscar"
              type="text"
              value={buscar}
              placeholder="Ej: Almuerzo"
              onChange={(e) => setBuscar(e.target.value)}
            />
          </div>
          <AppButton
            variant="search"
            onClick={(e) => {
              e.stopPropagation();
              buscarLocal();
            }}
          >
            Buscar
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
            Servicio
            {ordenAlfabeticoAsc ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </AppButton>
        </div>
        <DataTable<TipoServicio>
          columns={columnasServicio}
          data={mostrar}
          keyField="id"
          maxWidth="sm"
          emptyMessage="No hay servicios para mostrar."
          onRowClick={(s) => highlightRow(s)}
          rowClassName={(s) => (selectedRowId === s.id ? "bg-brand-50" : undefined)}
          pagination={{
            page: pagina - 1,
            pageSize: porPagina,
            total: serviciosOrdenados.length,
            onPageChange: (p) => setPagina(p + 1),
          }}
        />
      </div>
    </div>
  );

  if (embedded) return Inner;

  // Standalone
  return (
    <div
      className="flex justify-center bg-surface-bg min-h-screen py-6 px-4"
      onClick={clearAll}
    >
      <div
        className="bg-surface-card shadow-sm rounded-xl border border-surface-border w-full max-w-[900px] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h1 className="text-brand-700 text-2xl font-bold text-center mb-4">
          Gestión de Tipos de Servicio
        </h1>
        {Inner}
      </div>
    </div>
  );
}

export default TiposServicio;
export { TiposServicio as TiposServicioComponent };
