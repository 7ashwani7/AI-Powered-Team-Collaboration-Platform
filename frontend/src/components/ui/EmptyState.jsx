import { Inbox } from 'lucide-react';
import { Button } from './Button.jsx';

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel = '',
  onAction = null,
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-borderStrong rounded-lg bg-surface">
      <div className="h-12 w-12 rounded-md bg-subtle border border-borderDefault flex items-center justify-center mb-4">
        <Icon className="h-6 w-6 text-textMuted" aria-hidden="true" />
      </div>
      <h3 className="text-[15px] font-semibold text-textPrimary">{title}</h3>
      {description ? (
        <p className="text-sm text-textSecondary mt-1.5 max-w-md">{description}</p>
      ) : null}
      {actionLabel && onAction ? (
        <div className="mt-5">
          <Button variant="primary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
