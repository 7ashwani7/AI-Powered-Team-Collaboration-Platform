import { Link } from 'react-router-dom';
import { ArrowLeft, Layers, Shield } from 'lucide-react';
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher.jsx';

export function PrivacyPolicyPage() {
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
          <Link to="/terms" className="text-xs font-medium text-textSecondary hover:text-textPrimary">
            Terms of Service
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
            <Shield className="h-5 w-5 text-accent-text" />
            <h1 className="text-2xl font-semibold text-textPrimary">Privacy Policy</h1>
          </div>
          <p className="text-xs text-textMuted mt-1">Effective Date: November 28, 2026</p>
        </div>

        <div className="bg-surface border border-borderDefault rounded-lg p-6 space-y-6 text-sm text-textSecondary leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">1. Multi-Tenant Data Isolation</h2>
            <p>
              UnifiedOps processes workspace data strictly within tenant boundaries keyed by verified
              workspace membership. Projects, tasks, documents, meetings, analytics metrics, and
              notifications are isolated per workspace and filtered by user and team permissions on
              every request.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">2. Account &amp; Session Data</h2>
            <p>
              We collect account registration details (name, email, hashed credentials using bcrypt)
              and active session metadata (IP address, user-agent, hashed refresh tokens) solely to
              authenticate users, enforce role-based access control, and support instant session
              revocation.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">3. Integrations &amp; Credentials</h2>
            <p>
              Third-party OAuth tokens and webhook secrets configured for GitHub integration are
              encrypted at rest on the backend using AES-256-GCM before persistence in MongoDB and
              are never transmitted to frontend clients or browser storage.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">4. Server-Side AI Processing</h2>
            <p>
              When an optional external AI provider is configured by the platform administrator,
              prompts contain only workspace records that the requesting user is authorized to
              access. Automated AI actions never mutate workspace records without explicit human
              confirmation, and every AI decision is recorded in immutable workspace audit logs.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-textPrimary">5. Security &amp; Auditability</h2>
            <p>
              Security events, authentication changes, document permission edits, and AI action
              approvals are logged per workspace for organizational governance. Administrators may
              revoke active sessions, disconnect integrations, or manage member access at any time.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
