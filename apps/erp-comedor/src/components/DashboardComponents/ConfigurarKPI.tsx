import { Fragment, useEffect, useState } from "react";
import { AppButton } from "@/components/ui/AppButton";
import { FieldLabel, FieldInput } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { KPIConfig, Objetivo } from "@/hooks/useKpiConfig";

interface Props {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    value: KPIConfig;
    onSave: (cfg: KPIConfig) => void;
    onReset: () => void;
}

export default function ConfigurarKPI({
    open,
    onOpenChange,
    value,
    onSave,
    onReset,
}: Props) {
    const [form, setForm] = useState<KPIConfig>(value);

    useEffect(() => {
        setForm(value);
    }, [value]);

    const setObjetivo =
        (key: keyof KPIConfig, obj: Partial<Objetivo>) => {
            setForm((prev) => ({ ...prev, [key]: { ...prev[key], ...obj } }));
        };

    const handleNum =
        (key: keyof KPIConfig) => (e: React.ChangeEvent<HTMLInputElement>) => {
            const num = Number(e.target.value);
            setObjetivo(key, { valor: isNaN(num) ? 0 : num });
        };

    const handleSubmit = () => {
        onSave(form);
        onOpenChange(false);
    };

    const handleReset = () => {
        onReset();
        onOpenChange(false);
    };

    // Reutilizables — un solo grid compartido (no uno por fila) para que las 3 columnas
    // (Campo / Objetivo / Meta) midan exactamente lo mismo en todas las filas.
    const selectTrigger = "bg-field-bg border-field-border text-text-primary h-10 rounded-lg w-full transition-colors duration-300 ease-out focus:outline-none focus:border-field-focus focus:ring-2 focus:ring-field-focus";
    const selectContent = "bg-surface-card text-text-primary border border-surface-border shadow-md";
    const selectItem = "text-text-primary";
    const input = "w-full";
    const columnHeader = "text-xs font-semibold uppercase tracking-wider text-text-secondary";

    return (
        <Modal
            open={open}
            onClose={() => onOpenChange(false)}
            title="Configurar metas de KPI"
            size="sm"
            centerTitle
            centerFooter
            footer={
                <>
                    <AppButton variant="destructive" onClick={handleReset}>
                        Restaurar por defecto
                    </AppButton>
                    <AppButton variant="confirm" onClick={handleSubmit}>
                        Guardar
                    </AppButton>
                </>
            }
        >
            <p className="text-sm text-text-secondary">
                Define los límites/metas para evaluar los indicadores del dashboard.
                Se guardan en este navegador.
            </p>

            {/* Un solo grid compartido: las 3 columnas miden lo mismo en todas las filas */}
            <div className="grid grid-cols-[1fr_112px_96px] items-center gap-x-4 gap-y-3">
                <span className={columnHeader}>Campo</span>
                <span className={cn(columnHeader, "text-center")}>Objetivo</span>
                <span className={cn(columnHeader, "text-center")}>Meta</span>

                {(
                    [
                        { key: "consumidos", label: "Tickets Consumidos" },
                        { key: "dobles", label: "Tickets Dobles" },
                        { key: "perdidos", label: "Tickets Perdidos" },
                        { key: "noRegistrados", label: "No Registrados" },
                        { key: "kcal", label: "Total Calorías" },
                    ] as const
                ).map(({ key, label }) => (
                    <Fragment key={key}>
                        <FieldLabel className="mb-0 font-semibold">
                            {label}
                        </FieldLabel>
                        <Select
                            value={form[key].tipo}
                            onValueChange={(v) => setObjetivo(key, { tipo: v as "min" | "max" })}
                        >
                            <SelectTrigger className={selectTrigger} aria-label={`Objetivo de ${label}`}>
                                <SelectValue placeholder="Objetivo" />
                            </SelectTrigger>
                            <SelectContent className={selectContent}>
                                <SelectItem className={selectItem} value="min">Mínimo</SelectItem>
                                <SelectItem className={selectItem} value="max">Máximo</SelectItem>
                            </SelectContent>
                        </Select>
                        <FieldInput
                            type="number"
                            value={form[key].valor}
                            onChange={handleNum(key)}
                            min={0}
                            className={input}
                            aria-label={`Meta de ${label}`}
                        />
                    </Fragment>
                ))}
            </div>
        </Modal>
    );
}
