import { AlertCircle, CheckCircle, Info, AlertTriangle, X } from 'lucide-react';

type AlertType = 'error' | 'success' | 'warning' | 'info';

const typeConfig: Record<
  AlertType,
  { containerClass: string; iconClass: string; titleClass: string; textClass: string; Icon: typeof AlertCircle }
> = {
  error: {
    containerClass: 'bg-red-50 border-2 border-red-300',
    iconClass:      'text-danger',
    titleClass:     'text-danger',
    textClass:      'text-red-700',
    Icon:           AlertCircle,
  },
  success: {
    containerClass: 'bg-green-50 border-2 border-green-300',
    iconClass:      'text-success',
    titleClass:     'text-green-800',
    textClass:      'text-green-700',
    Icon:           CheckCircle,
  },
  warning: {
    containerClass: 'bg-amber-50 border-2 border-amber-300',
    iconClass:      'text-warning',
    titleClass:     'text-amber-800',
    textClass:      'text-amber-700',
    Icon:           AlertTriangle,
  },
  info: {
    containerClass: 'bg-blue-50 border-2 border-blue-300',
    iconClass:      'text-info',
    titleClass:     'text-blue-800',
    textClass:      'text-blue-700',
    Icon:           Info,
  },
};

interface AlertBannerProps {
  type: AlertType;
  title?: string;
  message: string;
  onDismiss?: () => void;
}

export function AlertBanner({ type, title, message, onDismiss }: AlertBannerProps) {
  const { containerClass, iconClass, titleClass, textClass, Icon } = typeConfig[type];

  return (
    <div
      className={`max-w-3xl mx-auto flex items-start gap-4 p-6 rounded-lg shadow-lg ${containerClass} animate-in slide-in-from-top-2 fade-in duration-300`}
    >
      <Icon className={`h-8 w-8 shrink-0 mt-0.5 ${iconClass}`} />
      <div className="flex-1">
        {title && (
          <p className={`text-xl font-bold ${titleClass}`}>{title}</p>
        )}
        <p className={`text-lg font-semibold ${title ? 'mt-1' : ''} ${textClass}`}>{message}</p>
      </div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="text-current opacity-50 hover:opacity-100 transition-opacity shrink-0"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
