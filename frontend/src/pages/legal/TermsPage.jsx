import { Link } from 'react-router-dom';
import { ArrowLeft, FileCheck2, Layers } from 'lucide-react';
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher.jsx';

export function TermsPage() {
  return (
    <div className="min-h-screen bg-canvas text-textPrimary flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-borderDefault bg-surface">
        <Link to="/" className="inline-flex items-center gap-2.5 font-semibold text-sm text-textPrimary">
          <span className="h-8 w-8 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>UnifiedOps</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            to="/privacy-policy"
            className="text-xs font-medium text-textSecondary hover:text-textPrimary"
          >
            Privacy Policy
          </Link>
          <ThemeSwitcher />
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs text-textMuted hover:text-textPrimary mb-3"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Sign In</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-5 w-5 text-accent-text" />
            <h1 className="text-2xl font-semibold text-textPrimary">Terms of Service</h1>
          </div>
          <p className="text-xs text-textMuted mt-1">Effective Date: November 28, 2026</p>
        </div>

        <div className="bg-surface border border-borderDefault rounded-lg p-6 space-y-6 text-sm text-textSecondary leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">1. Workspace Administration</h2>
            <p>
              Workspace owners and administrators govern member invitations, team assignments,
              permission roles (Owner, Admin, Member, Guest), and external integration bindings.
              Authorized administrators are responsible for ensuring user privileges match
              organizational policies.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">2. Acceptable Use &amp; Security</h2>
            <p>
              Users agree not to attempt unauthorized cross-tenant access, credential circumvention,
              automated scraping outside authorized API limits, or uploading prohibited executable or
              malicious payloads into workspace attachments or document repositories.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">3. AI Governance &amp; Human Review</h2>
            <p>
              AI workspace insights, health assessments, blocker detection, and suggested next
              actions are advisory decision-support outputs. Workspace personnel remain solely
              responsible for reviewing, approving, or rejecting AI-generated recommendations prior to
              execution.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">4. Availability &amp; Maintenance</h2>
            <p>
              Service health endpoints monitor database connectivity and core process readiness.
              Platform operators manage scheduled upgrades, environment secrets, and backup
              procedures in accordance with organizational SLAs.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
