import { useId } from 'react';

const SIZE_CLASSES = {
  xs: 'h-5 w-5',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
  xl: 'h-12 w-12',
};

/**
 * Geometric Alpha emblem on a dark navy rounded-square container with crisp white and electric-blue strokes.
 */
export function AlphaLogo({ size = 'md', className = '', decorative = false, title = 'Alpha' }) {
  const uid = useId();
  const bgGradientId = `alpha-bg-${uid}`;
  const blueGradientId = `alpha-blue-${uid}`;
  const isCustomNumber = typeof size === 'number';
  const sizeClass = isCustomNumber ? '' : SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width={isCustomNumber ? size : undefined}
      height={isCustomNumber ? size : undefined}
      fill="none"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative ? 'true' : undefined}
      className={['shrink-0 select-none', sizeClass, className].filter(Boolean).join(' ')}
    >
      <defs>
        <linearGradient id={bgGradientId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#17223B" />
          <stop offset="100%" stopColor="#0B1120" />
        </linearGradient>
        <linearGradient id={blueGradientId} x1="36" y1="50" x2="81" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="96"
        height="96"
        rx="22"
        fill={`url(#${bgGradientId})`}
        stroke="#24385E"
        strokeWidth="3"
      />
      <path
        d="M19 74L42 27C45 21 55 21 58 27L67 45H53L49 37L32 74H19Z"
        fill="#FFFFFF"
      />
      <path
        d="M36 74L49 50H69.25L81 74H67L60 61H49L36 74Z"
        fill={`url(#${blueGradientId})`}
      />
    </svg>
  );
}
