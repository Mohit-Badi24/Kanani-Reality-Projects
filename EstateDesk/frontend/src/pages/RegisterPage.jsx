import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import registerShowcaseImg from '../assets/images/register-showcase.jpg';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/Button';
import { InputField, PasswordField } from '../components/ui/FormField';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractErrorMessage, extractFieldErrors } from '../services/api';

export function RegisterPage() {
  const { register, isAuthenticated, isAdmin } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, isAdmin, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    const errors = {};
    if (form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
    if (form.password.length < 6) errors.password = 'Password must be at least 6 characters.';
    if (form.password !== form.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    try {
      setSubmitting(true);
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      notify({
        type: 'success',
        title: 'Account created',
        message: 'Welcome to EstateDesk. Your workspace is ready.',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Registration failed.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Create Account"
      title={
        <>
          Join <span className="italic">EstateDesk</span>
        </>
      }
      subtitle="Establish your member account to explore residences, save shortlists, and track portfolio listings."
      imageSrc={registerShowcaseImg}
      imageAlt="Twilight architectural penthouse living room"
      footer={
        <p className="text-center text-sm text-[#57595D]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#936F2B] hover:underline">
            Sign in instead
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError && (
          <AlertBanner type="error" message={serverError} onDismiss={() => setServerError('')} />
        )}

        <InputField
          id="name"
          name="name"
          type="text"
          label="Full Name"
          autoComplete="name"
          required
          value={form.name}
          onChange={handleChange}
          placeholder="Alex Morgan"
          error={fieldErrors.name}
        />

        <InputField
          id="email"
          name="email"
          type="email"
          label="Email Address"
          autoComplete="email"
          required
          value={form.email}
          onChange={handleChange}
          placeholder="you@example.com"
          error={fieldErrors.email}
        />

        <PasswordField
          id="password"
          name="password"
          label="Password"
          autoComplete="new-password"
          required
          hint="Minimum 6 characters."
          value={form.password}
          onChange={handleChange}
          placeholder="Create a secure password"
          error={fieldErrors.password}
        />

        <PasswordField
          id="confirmPassword"
          name="confirmPassword"
          label="Confirm Password"
          autoComplete="new-password"
          required
          value={form.confirmPassword}
          onChange={handleChange}
          placeholder="Re-enter your password"
          error={fieldErrors.confirmPassword}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="mt-2 w-full"
        >
          {submitting ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>
    </AuthShell>
  );
}
