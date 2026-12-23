import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import authShowcaseImg from '../assets/images/auth-showcase.jpg';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/Button';
import { InputField, PasswordField } from '../components/ui/FormField';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractErrorMessage, extractFieldErrors } from '../services/api';

export function LoginPage() {
  const { login, isAuthenticated, isAdmin } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTarget = location.state?.from?.pathname;

  useEffect(() => {
    if (isAuthenticated) {
      const destination = redirectTarget || (isAdmin ? '/admin' : '/dashboard');
      navigate(destination, { replace: true });
    }
  }, [isAuthenticated, isAdmin, navigate, redirectTarget]);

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
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
    if (!form.password) errors.password = 'Password is required.';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    try {
      setSubmitting(true);
      const data = await login({
        email: form.email.trim(),
        password: form.password,
      });
      notify({
        type: 'success',
        title: `Welcome back, ${data?.user?.name || 'Member'}`,
        message: 'Signed in securely.',
      });
      const destination =
        redirectTarget || (data?.user?.role === 'admin' ? '/admin' : '/dashboard');
      navigate(destination, { replace: true });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Invalid email or password.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Member Access"
      title={
        <>
          Sign in to <span className="italic">EstateDesk</span>
        </>
      }
      subtitle="Enter your credentials to open your personal workspace or portfolio portal."
      imageSrc={authShowcaseImg}
      imageAlt="Sunlit travertine courtyard and oak lounge"
      footer={
        <p className="text-center text-sm text-[#57595D]">
          New to EstateDesk?{' '}
          <Link to="/register" className="font-semibold text-[#936F2B] hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {serverError && (
          <AlertBanner type="error" message={serverError} onDismiss={() => setServerError('')} />
        )}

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
          autoComplete="current-password"
          required
          value={form.password}
          onChange={handleChange}
          placeholder="Enter your password"
          error={fieldErrors.password}
        />

        <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
          {submitting ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>
    </AuthShell>
  );
}
