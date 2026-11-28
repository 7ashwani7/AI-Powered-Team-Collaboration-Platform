import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useToast } from '../../hooks/useToast.js';

const TOAST_STYLES = {
  success: {
    icon: CheckCircle2,
    classes:
      'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]',
  },
  error: {
    icon: AlertCircle,
    classes:
      'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]',
  },
  warning: {
    icon: AlertTriangle,
    classes:
      'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]',
  },
  info: {
    icon: Info,
    classes:
      'border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-text)]',
  },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const config = TOAST_STYLES[toast.variant] || TOAST_STYLES.info;
        const Icon = config.icon;
        return (
          <div
            key={toast.id}
            className={[
              'pointer-events-auto flex items-start gap-3 p-3.5 rounded-md border shadow-lg',
              config.classes,
            ].join(' ')}
          >
            <Icon className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.message ? <p className="text-xs mt-0.5 opacity-90">{toast.message}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded hover:opacity-75"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
