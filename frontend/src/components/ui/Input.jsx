import { useId } from 'react';
import { AlertCircle } from 'lucide-react';

export function Input({
  label,
  error,
  hint,
  required = false,
  leftIcon: LeftIcon = null,
  className = '',
  id: providedId,
  ...props
}) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-textPrimary"
        >
          {label}
          {required ? <span className="text-[#dc2626] ml-1">*</span> : null}
        </label>
      ) : null}

      <div className="relative">
        {LeftIcon ? (
          <LeftIcon
            className="h-4 w-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        ) : null}

        <input
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={[
            'w-full h-9 rounded-md bg-surface text-sm text-textPrimary placeholder:text-textMuted',
            'border transition-colors duration-150',
            'focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]',
            'disabled:bg-subtle disabled:cursor-not-allowed',
            LeftIcon ? 'pl-9 pr-3' : 'px-3',
            error ? 'border-[#dc2626]' : 'border-borderStrong',
            className,
          ].join(' ')}
          {...props}
        />
      </div>

      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-xs text-[var(--status-danger-text)]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-textMuted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
