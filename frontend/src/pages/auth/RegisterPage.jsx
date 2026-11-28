import { useState } from 'react';
import { Briefcase, Check, Lock, Mail, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, ErrorBanner, Input } from '../../components/ui/index.js';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { label: 'Uppercase & lowercase letter', test: (v) => /[A-Z]/.test(v) && /[a-z]/.test(v) },
  { label: 'At least one number', test: (v) => /[0-9]/.test(v) },
  { label: 'At least one special character', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export function RegisterPage() {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    jobTitle: '',
    password: '',
    confirmPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const validate = () => {
    const errors = {};
    if (form.name.trim().length < 2) {
      errors.name = 'Full name must be at least 2 characters.';
    }
    if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      errors.email = 'Enter a valid work email address.';
    }
    const passesAllRules = PASSWORD_RULES.every((rule) => rule.test(form.password));
    if (!passesAllRules) {
      errors.password = 'Password does not meet all security requirements.';
    }
    if (form.confirmPassword !== form.password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        jobTitle: form.jobTitle.trim(),
        password: form.password,
      });
      addToast({
        title: 'Account created',
        message: 'Check your email to verify your address.',
        variant: 'success',
      });
      navigate('/', { replace: true });
    } catch (err) {
      setFormError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join or provision a unified workspace for your organization."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError ? <ErrorBanner title="Registration failed" message={formError} /> : null}

        <Input
          label="Full Name"
          required
          leftIcon={User}
          placeholder="Elena Vance"
          value={form.name}
          onChange={(e) => updateField('name', e.target.value)}
          error={fieldErrors.name}
        />

        <Input
          label="Work Email"
          type="email"
          required
          leftIcon={Mail}
          placeholder="elena@company.com"
          value={form.email}
          onChange={(e) => updateField('email', e.target.value)}
          error={fieldErrors.email}
        />

        <Input
          label="Job Title"
          leftIcon={Briefcase}
          placeholder="Engineering Manager (optional)"
          value={form.jobTitle}
          onChange={(e) => updateField('jobTitle', e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          required
          leftIcon={Lock}
          placeholder="Create a strong password"
          value={form.password}
          onChange={(e) => updateField('password', e.target.value)}
          error={fieldErrors.password}
        />

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs bg-subtle p-3 rounded-md border border-borderDefault">
          {PASSWORD_RULES.map((rule) => {
            const passed = rule.test(form.password);
            return (
              <li
                key={rule.label}
                className={[
                  'flex items-center gap-1.5',
                  passed ? 'text-[var(--status-success-text)]' : 'text-textMuted',
                ].join(' ')}
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{rule.label}</span>
              </li>
            );
          })}
        </ul>

        <Input
          label="Confirm Password"
          type="password"
          required
          leftIcon={Lock}
          placeholder="Re-enter password"
          value={form.confirmPassword}
          onChange={(e) => updateField('confirmPassword', e.target.value)}
          error={fieldErrors.confirmPassword}
        />

        <Button type="submit" variant="primary" loading={submitting} className="w-full">
          Create Account
        </Button>

        <p className="text-xs text-center text-textSecondary pt-2">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
