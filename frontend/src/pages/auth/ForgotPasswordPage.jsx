import { useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, ErrorBanner, Input } from '../../components/ui/index.js';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { authService } from '../../services/authService.js';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await authService.forgotPassword(email.trim());
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email associated with your account to receive a reset link."
    >
      {submitted ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-md border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm">
              <p className="font-semibold">Reset instructions dispatched</p>
              <p className="text-xs mt-1 opacity-90">
                If an active account matches {email.trim()}, a password reset link valid for 1 hour
                has been sent.
              </p>
            </div>
          </div>
          <Link to="/login" className="block">
            <Button variant="outline" className="w-full">
              Return to Sign In
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error ? <ErrorBanner title="Request failed" message={error} /> : null}

          <Input
            label="Work Email"
            type="email"
            required
            leftIcon={Mail}
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            Send Reset Link
          </Button>

          <p className="text-xs text-center text-textSecondary pt-2">
            Remembered your password?{' '}
            <Link to="/login" className="font-medium text-accent hover:underline">
              Back to Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
