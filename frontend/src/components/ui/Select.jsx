import { useId } from 'react';
import { AlertCircle } from 'lucide-react';

export function Select({
  label,
  error,
  hint,
  required = false,
  options = [],
  className = '',
  id: providedId,
  children,
  ...props
}) {
  const generatedId = useId();
  const selectId = providedId || generatedId;
  const errorId = `${selectId}-error`;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={selectId} className="block text-sm font-medium text-textPrimary">
          {label}
          {required ? <span className="text-[#dc2626] ml-1">*</span> : null}
        </label>
      ) : null}

      <select
        id={selectId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={[
          'w-full h-9 rounded-md bg-surface px-3 text-sm text-textPrimary',
          'border transition-colors duration-150',
          'focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]',
          'disabled:bg-subtle disabled:cursor-not-allowed',
          error ? 'border-[#dc2626]' : 'border-borderStrong',
          className,
        ].join(' ')}
        {...props}
      >
        {options.length > 0
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>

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
