import { useState } from 'react';
import { Building2, KeyRound, MailWarning } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, ErrorBanner, Input } from '../../components/ui/index.js';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { authService } from '../../services/authService.js';
import { workspaceService } from '../../services/workspaceService.js';

export function WorkspaceOnboardingPage() {
  const { user, logout } = useAuth();
  const { createWorkspace, refreshWorkspaces } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [resending, setResending] = useState(false);

  const handleCreateWorkspace = async (event) => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Workspace name must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await createWorkspace({ name: name.trim(), description: description.trim() });
      addToast({ title: 'Workspace created', variant: 'success' });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (event) => {
    event.preventDefault();
    setError('');
    if (inviteToken.trim().length < 10) {
      setError('Enter a valid invitation token.');
      return;
    }

    setAccepting(true);
    try {
      await workspaceService.acceptInvitation(inviteToken.trim());
      await refreshWorkspaces();
      addToast({ title: 'Joined workspace', variant: 'success' });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to accept invitation.');
    } finally {
      setAccepting(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await authService.resendVerification();
      addToast({ title: 'Verification email sent', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Resend failed', message: err.message, variant: 'error' });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Set up your workspace"
      subtitle="Create a new organization workspace or join one with an invitation token."
    >
      <div className="space-y-5">
        {error ? <ErrorBanner title="Action required" message={error} /> : null}

        {user && !user.isEmailVerified ? (
          <div className="p-3.5 rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] text-xs space-y-2">
            <div className="flex items-start gap-2">
              <MailWarning className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Verify your email ({user.email}) before creating a workspace. You can still accept an
                existing invitation below.
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              loading={resending}
              onClick={handleResend}
              className="bg-surface text-textPrimary"
            >
              Resend Verification Email
            </Button>
          </div>
        ) : null}

        <Card title="Create Organization Workspace">
          <form onSubmit={handleCreateWorkspace} className="space-y-3.5">
            <Input
              label="Workspace Name"
              required
              leftIcon={Building2}
              placeholder="e.g. Acme Engineering"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Description"
              placeholder="Unified workspace for engineering & product teams"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={!user?.isEmailVerified}
              className="w-full"
            >
              Create Workspace
            </Button>
          </form>
        </Card>

        <Card title="Join via Invitation Token">
          <form onSubmit={handleAcceptInvite} className="space-y-3.5">
            <Input
              label="Invitation Token"
              leftIcon={KeyRound}
              placeholder="Paste token from invitation email"
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
            />
            <Button type="submit" variant="outline" loading={accepting} className="w-full">
              Accept Invitation
            </Button>
          </form>
        </Card>

        <div className="text-center">
          <Button variant="ghost" size="sm" onClick={logout}>
            Sign out ({user?.email})
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
