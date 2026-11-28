import { AlphaLogo } from './AlphaLogo.jsx';

const TEXT_CLASSES = {
  xs: 'text-xs font-semibold',
  sm: 'text-sm font-semibold',
  md: 'text-base font-bold',
  lg: 'text-xl font-bold',
  xl: 'text-2xl font-bold',
};

const GAP_CLASSES = {
  xs: 'gap-1.5',
  sm: 'gap-2',
  md: 'gap-2.5',
  lg: 'gap-3',
  xl: 'gap-3.5',
};

/**
 * Full Alpha brand lockup combining AlphaLogo and the Alpha wordmark across header, auth, and sidebar sizes.
 */
export function AlphaBrand({
  size = 'md',
  collapsed = false,
  subtitle = '',
  className = '',
  textClassName = '',
}) {
  const textClass = TEXT_CLASSES[size] || TEXT_CLASSES.md;
  const gapClass = GAP_CLASSES[size] || GAP_CLASSES.md;

  return (
    <span className={['inline-flex items-center min-w-0', gapClass, className].filter(Boolean).join(' ')}>
      <AlphaLogo size={size} decorative />
      {!collapsed ? (
        <span className="min-w-0 flex flex-col leading-none">
          <span
            className={['tracking-tight text-textPrimary truncate', textClass, textClassName]
              .filter(Boolean)
              .join(' ')}
          >
            Alpha
          </span>
          {subtitle ? (
            <span className="text-[11px] font-normal text-textMuted mt-0.5 truncate">{subtitle}</span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
