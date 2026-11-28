const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[11px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-11 w-11 text-base',
};

function getInitials(name) {
  if (!name || typeof name !== 'string') return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({ name = '', avatarUrl = '', size = 'sm', className = '' }) {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.sm;

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'User avatar'}
        className={[sizeClass, 'rounded-md object-cover border border-borderDefault shrink-0', className].join(
          ' '
        )}
      />
    );
  }

  return (
    <span
      aria-label={name || 'User avatar'}
      className={[
        sizeClass,
        'inline-flex items-center justify-center rounded-md bg-accent-soft text-accent-text border border-borderDefault font-semibold select-none shrink-0',
        className,
      ].join(' ')}
    >
      {getInitials(name)}
    </span>
  );
}
