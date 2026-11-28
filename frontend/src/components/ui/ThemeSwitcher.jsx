import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.js';

/**
 * Switches between Light, Dark, and System theme modes using rectangular enterprise controls.
 */
export function ThemeSwitcher({ showSystemOption = false }) {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();

  if (!showSystemOption) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
        title={`Current theme: ${resolvedTheme} (click to switch)`}
        className="inline-flex items-center justify-center h-9 w-9 rounded-md border border-borderDefault bg-surface text-textSecondary hover:text-textPrimary hover:bg-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
      >
        {resolvedTheme === 'dark' ? (
          <Sun className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    );
  }

  const options = [
    { key: 'light', label: 'Light', icon: Sun },
    { key: 'dark', label: 'Dark', icon: Moon },
    { key: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div
      className="inline-flex items-center rounded-md border border-borderDefault bg-subtle p-0.5 gap-0.5"
      role="group"
      aria-label="Theme preference"
    >
      {options.map(({ key, label, icon: Icon }) => {
        const active = theme === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => setTheme(key)}
            aria-pressed={active}
            className={[
              'inline-flex items-center gap-1.5 px-2.5 h-7 text-xs font-medium rounded transition-colors',
              active
                ? 'bg-surface text-textPrimary shadow-sm border border-borderDefault'
                : 'text-textMuted hover:text-textPrimary',
            ].join(' ')}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
