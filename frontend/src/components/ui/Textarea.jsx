import { useId } from 'react';
import { AlertCircle } from 'lucide-react';

export function Textarea({
  label,
  error,
  hint,
  required = false,
  rows = 4,
  className = '',
  id: providedId,
  ...props
}) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={inputId} className="block text-sm font-medium text-textPrimary">
          {label}
          {required ? <span className="text-[#dc2626] ml-1">*</span> : null}
        </label>
      ) : null}

      <textarea
        id={inputId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={[
          'w-full rounded-md bg-surface px-3 py-2 text-sm text-textPrimary placeholder:text-textMuted',
          'border transition-colors duration-150',
          'focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]',
          'disabled:bg-subtle disabled:cursor-not-allowed',
          error ? 'border-[#dc2626]' : 'border-borderStrong',
          className,
        ].join(' ')}
        {...props}
      />

      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-xs text-[var(--status-danger-text)]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="text-xs text-textMuted">{hint}</p>
      ) : null}
    </div>
  );
}
