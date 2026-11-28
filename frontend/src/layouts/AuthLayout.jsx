import { Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher.jsx';

/**
 * Clean centered authentication and legal shell without marketing hype or fake stats.
 */
export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-canvas text-textPrimary flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-borderDefault bg-surface">
        <Link to="/login" className="inline-flex items-center gap-2.5 font-semibold text-sm text-textPrimary">
          <span className="h-8 w-8 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>UnifiedOps</span>
        </Link>
        <ThemeSwitcher />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[440px] bg-surface border border-borderDefault rounded-lg p-6 sm:p-8 shadow-sm">
          {title ? (
            <div className="mb-6">
              <h1 className="text-xl font-semibold text-textPrimary">{title}</h1>
              {subtitle ? <p className="text-sm text-textSecondary mt-1">{subtitle}</p> : null}
            </div>
          ) : null}
          {children}
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-borderDefault bg-surface text-xs text-textMuted flex flex-wrap items-center justify-between gap-2">
        <span>Enterprise Team Collaboration Platform</span>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/privacy-policy" className="hover:text-textPrimary transition-colors">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-textPrimary transition-colors">
            Terms of Service
          </Link>
          <Link to="/login" className="hover:text-textPrimary transition-colors">
            Sign In
          </Link>
          <Link to="/register" className="hover:text-textPrimary transition-colors">
            Create Account
          </Link>
        </div>
      </footer>
    </div>
  );
}
