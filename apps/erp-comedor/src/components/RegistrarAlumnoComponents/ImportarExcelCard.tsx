import { useRef, useState } from "react";
import { UploadCloud, FileSpreadsheet, X } from "lucide-react";
import { AppButton } from "@/components/ui/AppButton";
import { useToast } from "@/hooks/use-toast";

const MAX_MB = 25;
const bytesToMB = (b: number) => Math.round((b / (1024 * 1024)) * 10) / 10;

interface Props {
  onUpload: (file: File, onProgress: (p: number) => void) => Promise<void>;
  onDownloadTemplate: () => Promise<void>;
}

export default function ImportarExcelCard({ onUpload, onDownloadTemplate }: Props) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);

  const validate = (f: File) => {
    const okExt = /\.xlsx$|\.xls$/i.test(f.name);
    if (!okExt) {
      toast({ title: "Formato no válido", description: "Solo XLS o XLSX.", variant: "destructive" });
      return false;
    }
    const sizeMB = bytesToMB(f.size);
    if (sizeMB > MAX_MB) {
      toast({ title: "Archivo demasiado grande", description: `Máximo ${MAX_MB}MB. (Actual: ${sizeMB}MB)`, variant: "destructive" });
      return false;
    }
    return true;
  };

  const choose = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    if (f && validate(f)) setFile(f);
  };

  const drop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    if (f && validate(f)) setFile(f);
  };

  const upload = async () => {
    if (!file) {
      toast({ title: "Archivo no seleccionado", description: "Elige un archivo o arrástralo.", variant: "destructive" });
      return;
    }
    setProgress(0);
    await onUpload(file, (p) => setProgress(p));
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
    setProgress(0);
  };

  return (
    <section>
      {/* Dropzone: reposo/hover/drag-over mapeados a tokens (design.md §1) */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={drop}
        className={`rounded-3xl border-2 border-dashed p-8 text-center transition-colors duration-300 ease-out
          ${dragActive
            ? "border-brand-700 bg-brand-50 text-brand-700"
            : "border-surface-border bg-surface-muted text-text-secondary hover:border-brand-200 hover:bg-surface-hover"}`}
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-card">
          <UploadCloud className="h-6 w-6 text-text-secondary" />
        </div>
        <p className="text-sm text-text-primary">
          Arrastra y suelta el archivo aquí o{" "}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-brand-700 hover:underline"
          >
            elige un archivo
          </button>
        </p>
        <p className="mt-1 text-xs text-text-muted">Formatos: XLS, XLSX · Máximo: {MAX_MB}MB</p>

        <input
          ref={inputRef}
          type="file"
          accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={choose}
          className="hidden"
        />
      </div>

      {(file || progress > 0) && (
        <div className="mt-4 rounded-2xl border border-success bg-surface-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-success" />
              <div>
                <div className="text-sm font-medium text-text-primary">{file?.name ?? "Subiendo archivo…"}</div>
                {file && <div className="text-xs text-text-muted">{bytesToMB(file.size)} MB</div>}
              </div>
            </div>
            {!!file && (
              <button onClick={() => setFile(null)} className="p-1 rounded hover:bg-surface-hover" title="Quitar archivo">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            )}
          </div>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-xs text-text-secondary">
              <span>Subida</span>
              <span>{progress}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-surface-muted">
              <div className="h-3 rounded-full bg-success transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex justify-end gap-3">
        <AppButton variant="exportTemplate" onClick={onDownloadTemplate}>
          Descargar plantilla
        </AppButton>
        <AppButton variant="confirm" onClick={upload} disabled={!file}>
          Cargar Excel
        </AppButton>
      </div>
    </section>
  );
}
