import { Key, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Definición de una columna del DataTable. */
export type Column<T> = {
  /** Identificador único de la columna (también usado como React key). */
  key: string;
  /** Texto del encabezado. Se renderiza en mayúsculas vía CSS (uppercase). */
  header: string;
  /** Celda personalizada (badges, negritas, formateos). Si se omite, se usa row[key]. */
  accessor?: (row: T, index: number) => ReactNode;
  /** Clases adicionales para la celda (ej. font-bold para código). */
  className?: string;
  align?: "left" | "center" | "right";
  /** Ancho fijo de columna (activa layout tipo table-fixed vía <colgroup>). */
  width?: string;
};

export interface DataTablePagination {
  /** Página activa, 0-indexada (igual que Page de Spring Data). */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  /** Campo del row a usar como key. Alternativa simple a getRowKey. */
  keyField?: keyof T;
  /** Función para obtener la key de fila. Tiene prioridad sobre keyField. */
  getRowKey?: (row: T, index: number) => Key;
  loading?: boolean;
  emptyMessage?: string;
  /** Si se omite, la tabla no renderiza el pie de paginación. */
  pagination?: DataTablePagination;
  /** Clases extra por fila (ej. resaltar filas "Sin consumir"). */
  rowClassName?: (row: T, index: number) => string | undefined;
  /** Si se pasa, la fila es clicable (cursor-pointer) y dispara esto al hacer click. */
  onRowClick?: (row: T, index: number) => void;
  /**
   * Ancho máximo de la tarjeta (design.md §3.4). Tablas de ≤4 columnas usan "sm", 5-6 "md",
   * 7+ (o con datos largos) se quedan en "full". Centra la tarjeta con mx-auto.
   */
  maxWidth?: "sm" | "md" | "lg" | "full";
}

const maxWidthClasses = {
  sm: "max-w-2xl mx-auto",
  md: "max-w-4xl mx-auto",
  lg: "max-w-6xl mx-auto",
  full: "",
} as const;

function alignClass(align?: Column<unknown>["align"]) {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
}

/** Genera la lista de páginas visibles con elipsis, igual al patrón de Historial de Tickets. */
function buildPageList(page: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i);
  const pages: (number | "...")[] = [];
  if (page <= 3) {
    pages.push(0, 1, 2, 3, 4, "...", totalPages - 1);
  } else if (page >= totalPages - 4) {
    pages.push(
      0,
      "...",
      totalPages - 5,
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
    );
  } else {
    pages.push(0, "...", page - 1, page, page + 1, "...", totalPages - 1);
  }
  return pages;
}

/**
 * Tabla de datos estándar del sistema (tarjeta blanca, encabezado gris mayúsculas,
 * filas con borde inferior engrosado y paginación "Mostrando X–Y de Z registros").
 * Extraída del patrón de Historial de Tickets — ver design.md para el estándar visual.
 *
 * @example
 * <DataTable<HistorialTicketDTO>
 *   columns={[
 *     { key: "ticketId", header: "N° Ticket" },
 *     { key: "codAlumno", header: "Código", className: "font-bold text-text-primary" },
 *     { key: "nombreCompleto", header: "Estudiante" },
 *     { key: "servicio", header: "Servicio" },
 *     { key: "area", header: "Área", align: "center" },
 *     { key: "turno", header: "Turno", align: "center", accessor: (r) => <TurnoBadge turno={r.turno} /> },
 *     { key: "estado", header: "Estado", accessor: (r) => <StatusBadge estado={r.estado} /> },
 *     { key: "fecha", header: "Fecha y hora", className: "text-text-secondary", accessor: (r) => formatFecha(r.fechaGeneracion) },
 *   ]}
 *   data={data.content}
 *   keyField="historialId"
 *   loading={loadingTabla}
 *   pagination={{ page: data.number, pageSize: data.size, total: data.totalElements, onPageChange: irAPagina }}
 * />
 */
export function DataTable<T>({
  columns,
  data,
  keyField,
  getRowKey,
  loading = false,
  emptyMessage = "No hay registros para mostrar.",
  pagination,
  rowClassName,
  onRowClick,
  maxWidth = "full",
}: DataTableProps<T>) {
  const rowKey = (row: T, index: number): Key => {
    if (getRowKey) return getRowKey(row, index);
    if (keyField) return String(row[keyField]);
    return index;
  };

  const totalPages = pagination
    ? Math.max(1, Math.ceil(pagination.total / pagination.pageSize))
    : 0;
  const desde =
    pagination && pagination.total > 0
      ? pagination.page * pagination.pageSize + 1
      : 0;
  const hasta = pagination
    ? Math.min((pagination.page + 1) * pagination.pageSize, pagination.total)
    : 0;

  return (
    <div
      className={cn(
        "bg-surface-card rounded-xl border border-surface-border shadow-sm overflow-hidden",
        maxWidthClasses[maxWidth],
      )}
    >
      <div className="overflow-x-auto">
        <table
          className={cn(
            "w-full border-collapse text-[13px]",
            columns.some((c) => c.width) && "table-fixed",
          )}
        >
          {columns.some((c) => c.width) && (
            <colgroup>
              {columns.map((col) => (
                <col key={col.key} style={{ width: col.width }} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr className="bg-surface-muted border-b-2 border-gray-300">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    "px-2 py-2 md:px-2.5 md:py-3 text-xs font-semibold uppercase tracking-wider text-text-secondary whitespace-nowrap overflow-hidden text-ellipsis",
                    alignClass(col.align),
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="text-center py-10 text-text-secondary"
                >
                  Cargando...
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="text-center py-10 text-text-secondary"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((row, index) => (
                <tr
                  key={rowKey(row, index)}
                  onClick={onRowClick ? () => onRowClick(row, index) : undefined}
                  className={cn(
                    "border-b-2 border-gray-300 hover:bg-surface-hover transition-colors last:border-b-0",
                    onRowClick && "cursor-pointer",
                    rowClassName?.(row, index),
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "px-2 py-2 md:px-2.5 md:py-3 align-middle",
                        alignClass(col.align),
                        col.className,
                      )}
                    >
                      {col.accessor
                        ? col.accessor(row, index)
                        : String((row as Record<string, unknown>)[col.key] ?? "")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.total > 0 && (
        <div className="flex justify-between items-center px-4 py-3 border-t border-surface-border flex-wrap gap-2">
          <span className="text-sm font-medium text-text-primary">
            Mostrando {desde}–{hasta} de {pagination.total} registros
          </span>

          <div className="flex gap-1 items-center">
            <button
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              disabled={pagination.page === 0}
              className="px-2.5 py-1 border border-surface-border rounded-lg text-[13px] font-medium bg-surface-card text-text-primary hover:bg-surface-hover disabled:text-text-muted disabled:cursor-not-allowed disabled:hover:bg-surface-card"
            >
              Anterior
            </button>

            {buildPageList(pagination.page, totalPages).map((p, i) =>
              p === "..." ? (
                <span
                  key={`ellipsis-${i}`}
                  className="px-2 py-1 text-text-secondary text-[13px]"
                >
                  ...
                </span>
              ) : (
                <button
                  key={p}
                  onClick={() => pagination.onPageChange(p)}
                  className={cn(
                    "px-2.5 py-1 border rounded-lg text-[13px] font-medium",
                    p === pagination.page
                      ? "bg-brand-700 border-brand-700 text-white font-bold"
                      : "bg-surface-card border-surface-border text-text-primary hover:bg-surface-hover",
                  )}
                >
                  {p + 1}
                </button>
              ),
            )}

            <button
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              disabled={pagination.page >= totalPages - 1}
              className="px-2.5 py-1 border border-surface-border rounded-lg text-[13px] font-medium bg-surface-card text-text-primary hover:bg-surface-hover disabled:text-text-muted disabled:cursor-not-allowed disabled:hover:bg-surface-card"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
