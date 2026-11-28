import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, ErrorBanner, Input } from '../../components/ui/index.js';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { authService } from '../../services/authService.js';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const tokenParam = searchParams.get('token') || '';
  const { user, updateUserState } = useAuth();

  const [token, setToken] = useState(tokenParam);
  const [status, setStatus] = useState(tokenParam ? 'verifying' : 'idle');
  const [error, setError] = useState('');

  const runVerification = useCallback(
    async (verifyTokenValue) => {
      setStatus('verifying');
      setError('');
      try {
        const res = await authService.verifyEmail(verifyTokenValue.trim());
        if (res.data?.user && user) {
          updateUserState(res.data.user);
        }
        setStatus('verified');
      } catch (err) {
        setStatus('error');
        setError(err.message || 'Verification failed.');
      }
    },
    [updateUserState, user]
  );

  useEffect(() => {
    if (tokenParam) {
      runVerification(tokenParam);
    }
  }, [tokenParam, runVerification]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (token.trim().length < 10) {
      setStatus('error');
      setError('Enter a valid verification token.');
      return;
    }
    runVerification(token);
  };

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Confirm ownership of your email address to enable full workspace access."
    >
      {status === 'verified' ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-md border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm">
              <p className="font-semibold">Email verified</p>
              <p className="text-xs mt-1 opacity-90">
                Your account email is now verified across the platform.
              </p>
            </div>
          </div>
          <Link to="/" className="block">
            <Button variant="primary" className="w-full">
              Continue to Platform
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {status === 'error' ? <ErrorBanner title="Verification failed" message={error} /> : null}

          <Input
            label="Verification Token"
            required
            leftIcon={MailCheck}
            placeholder="Paste verification token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />

          <Button
            type="submit"
            variant="primary"
            loading={status === 'verifying'}
            className="w-full"
          >
            Verify Email Address
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
