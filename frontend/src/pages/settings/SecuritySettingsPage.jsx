import { useCallback, useEffect, useState } from 'react';
import { Laptop, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Skeleton,
  ThemeSwitcher,
} from '../../components/ui/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { authService } from '../../services/authService.js';

export function SecuritySettingsPage() {
  const { user, updateUserState, setAccessToken } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    setSessionError('');
    try {
      const res = await authService.getSessions();
      setSessions(res.data?.sessions || []);
    } catch (err) {
      setSessionError(err.message || 'Unable to load active sessions.');
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      addToast({ title: 'Validation error', message: 'Name must be at least 2 characters.', variant: 'error' });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await authService.updateMe({ name: name.trim(), jobTitle: jobTitle.trim() });
      updateUserState(res.data.user);
      addToast({ title: 'Profile updated', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Update failed', message: err.message, variant: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    if (!currentPassword || newPassword.length < 8) {
      addToast({
        title: 'Invalid password input',
        message: 'Provide your current password and a strong new password.',
        variant: 'error',
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await authService.changePassword({ currentPassword, newPassword });
      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      addToast({ title: 'Password changed', message: 'Other sessions were revoked.', variant: 'success' });
      loadSessions();
    } catch (err) {
      addToast({ title: 'Password update failed', message: err.message, variant: 'error' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    try {
      await authService.revokeSession(sessionId);
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      addToast({ title: 'Session revoked', variant: 'success' });
    } catch (err) {
      addToast({ title: 'Failed to revoke session', message: err.message, variant: 'error' });
    }
  };

  const handleRevokeAllOthers = async () => {
    setRevokingAll(true);
    try {
      await authService.revokeOtherSessions();
      setRevokeAllOpen(false);
      addToast({ title: 'Other sessions signed out', variant: 'success' });
      loadSessions();
    } catch (err) {
      addToast({ title: 'Failed to revoke sessions', message: err.message, variant: 'error' });
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-textPrimary">Account Security & Sessions</h2>
          <p className="text-sm text-textSecondary mt-1">
            Manage your profile identity, password credentials, theme preference, and active sessions.
          </p>
        </div>
        <ThemeSwitcher showSystemOption />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Profile & Verification">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-md bg-subtle border border-borderDefault">
              <div className="flex items-center gap-2 text-sm">
                {user?.isEmailVerified ? (
                  <ShieldCheck className="h-4 w-4 text-[var(--status-success-text)]" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-[var(--status-warning-text)]" />
                )}
                <span>Email verification status</span>
              </div>
              <Badge variant={user?.isEmailVerified ? 'success' : 'warning'}>
                {user?.isEmailVerified ? 'Verified' : 'Unverified'}
              </Badge>
            </div>

            <Input
              label="Full Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <Input label="Email Address" value={user?.email || ''} disabled />

            <Input
              label="Job Title"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Staff Software Engineer"
            />

            <Button type="submit" variant="primary" loading={savingProfile}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card title="Change Password">
          <form onSubmit={handleChangePassword} className="space-y-4">
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              hint="8+ chars with uppercase, lowercase, number, and symbol."
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit" variant="primary" loading={savingPassword}>
              Update Password
            </Button>
          </form>
        </Card>
      </div>

      <Card
        title="Active Sessions"
        subtitle="Revoke unrecognized devices or sign out all other sessions immediately."
        actions={
          sessions.some((s) => !s.isCurrent) ? (
            <Button variant="outline" size="sm" onClick={() => setRevokeAllOpen(true)}>
              Sign Out Other Devices
            </Button>
          ) : null
        }
      >
        {sessionError ? (
          <ErrorBanner title="Failed to load sessions" message={sessionError} onRetry={loadSessions} />
        ) : loadingSessions ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={Laptop}
            title="No active sessions found"
            description="Your current device session appears here once authenticated."
          />
        ) : (
          <div className="divide-y divide-borderDefault">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Laptop className="h-5 w-5 text-textMuted mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-textPrimary truncate max-w-md">
                        {session.userAgent || 'Browser Session'}
                      </p>
                      {session.isCurrent ? <Badge variant="info">Current Session</Badge> : null}
                    </div>
                    <p className="text-xs text-textMuted font-mono tabular-nums mt-0.5">
                      IP: {session.ipAddress || 'Unavailable'} · Last active:{' '}
                      {new Date(session.lastUsedAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!session.isCurrent ? (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={Trash2}
                    onClick={() => handleRevokeSession(session.id)}
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        isOpen={revokeAllOpen}
        onClose={() => setRevokeAllOpen(false)}
        onConfirm={handleRevokeAllOthers}
        loading={revokingAll}
        variant="danger"
        title="Sign out all other sessions?"
        description="Every device except your current browser session will immediately lose access."
        confirmLabel="Revoke Other Sessions"
      />
    </div>
  );
}
