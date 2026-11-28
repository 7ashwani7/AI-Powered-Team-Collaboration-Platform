import { useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, ErrorBanner, Input } from '../../components/ui/index.js';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { authService } from '../../services/authService.js';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (token.trim().length < 10) {
      setError('A valid reset token is required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters and include upper, lower, digit, and symbol.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authService.resetPassword({ token: token.trim(), newPassword });
      setDone(true);
    } catch (err) {
      setError(err.message || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Updating your password immediately signs out all existing active sessions."
    >
      {done ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-md border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm">
              <p className="font-semibold">Password updated</p>
              <p className="text-xs mt-1 opacity-90">
                Your password has been reset. Sign in with your new credentials.
              </p>
            </div>
          </div>
          <Link to="/login" className="block">
            <Button variant="primary" className="w-full">
              Continue to Sign In
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error ? <ErrorBanner title="Reset failed" message={error} /> : null}

          {!initialToken ? (
            <Input
              label="Reset Token"
              required
              placeholder="Paste token from reset email"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          ) : null}

          <Input
            label="New Password"
            type="password"
            required
            leftIcon={Lock}
            placeholder="Strong password (8+ chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />

          <Input
            label="Confirm New Password"
            type="password"
            required
            leftIcon={Lock}
            placeholder="Re-enter new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            Update Password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
