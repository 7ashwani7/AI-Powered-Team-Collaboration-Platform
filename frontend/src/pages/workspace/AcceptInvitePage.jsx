import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, ErrorBanner, Input } from '../../components/ui/index.js';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useWorkspace } from '../../hooks/useWorkspace.js';
import { workspaceService } from '../../services/workspaceService.js';

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const { isAuthenticated, isBootstrapping } = useAuth();
  const { refreshWorkspaces } = useWorkspace();
  const navigate = useNavigate();

  const [token, setToken] = useState(initialToken);
  const [status, setStatus] = useState('idle');
  const [joinedWorkspace, setJoinedWorkspace] = useState(null);
  const [error, setError] = useState('');

  const submitAcceptance = useCallback(
    async (inviteTokenValue) => {
      setStatus('submitting');
      setError('');
      try {
        const res = await workspaceService.acceptInvitation(inviteTokenValue.trim());
        await refreshWorkspaces();
        setJoinedWorkspace(res.data);
        setStatus('accepted');
      } catch (err) {
        setStatus('error');
        setError(err.message || 'Unable to accept workspace invitation.');
      }
    },
    [refreshWorkspaces]
  );

  useEffect(() => {
    if (!isBootstrapping && isAuthenticated && initialToken && status === 'idle') {
      submitAcceptance(initialToken);
    }
  }, [initialToken, isAuthenticated, isBootstrapping, status, submitAcceptance]);

  return (
    <AuthLayout
      title="Workspace Invitation"
      subtitle="Join an organization workspace on UnifiedOps."
    >
      {!isAuthenticated && !isBootstrapping ? (
        <div className="space-y-4">
          <p className="text-sm text-textSecondary">
            Sign in or create an account matching the invited email address to accept this
            workspace invitation.
          </p>
          <div className="flex gap-2">
            <Button
              variant="primary"
              className="flex-1"
              onClick={() =>
                navigate('/login', {
                  state: { from: { pathname: `/invitations/accept?token=${encodeURIComponent(token)}` } },
                })
              }
            >
              Sign In
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => navigate('/register')}
            >
              Create Account
            </Button>
          </div>
        </div>
      ) : status === 'accepted' && joinedWorkspace ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-md border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Joined {joinedWorkspace.workspaceName}</p>
              <p className="text-xs mt-1">Assigned workspace role: {joinedWorkspace.role}</p>
            </div>
          </div>
          <Link to="/teams" className="block">
            <Button variant="primary" className="w-full">
              Open Workspace
            </Button>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitAcceptance(token);
          }}
          className="space-y-4"
        >
          {error ? <ErrorBanner title="Invitation error" message={error} /> : null}
          <Input
            label="Invitation Token"
            required
            leftIcon={KeyRound}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste invitation token"
          />
          <Button
            type="submit"
            variant="primary"
            loading={status === 'submitting'}
            className="w-full"
          >
            Accept Invitation
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
