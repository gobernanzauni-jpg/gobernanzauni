import { ReactNode } from 'react';

interface FormFieldProps {
  label: string;
  error?: string;
  children: ReactNode;
}

export function FormField({ label, error, children }: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className={`text-sm font-medium ${error ? 'text-danger' : 'text-text-primary'}`}>
        {label}
      </label>
      {children}
      {error && (
        <p className="text-xs text-danger">{error}</p>
      )}
    </div>
  );
}
