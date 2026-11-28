import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorBanner({ title = 'Unable to load data', message, onRetry = null }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-md border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {message ? <p className="text-xs mt-0.5 opacity-90">{message}</p> : null}
        </div>
      </div>

      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          leftIcon={RefreshCw}
          onClick={onRetry}
          className="bg-surface text-textPrimary"
        >
          Retry
        </Button>
      ) : null}
    </div>
  );
}
