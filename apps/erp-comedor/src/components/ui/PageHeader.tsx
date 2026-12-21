import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  className?: string;
  children?: ReactNode;
}

/**
 * Título de página del estándar de layout (design.md §4): centrado, con subtítulo
 * opcional también centrado. El botón de acción principal NO va aquí — va debajo,
 * alineado a la izquierda dentro de la primera tarjeta de contenido (ver §4).
 */
export function PageHeader({ title, subtitle, className, children }: PageHeaderProps) {
  return (
    <div className={cn('mb-5 text-center', className)}>
      <h1 className="text-2xl font-bold text-brand-700">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>}
      {children}
    </div>
  );
}
