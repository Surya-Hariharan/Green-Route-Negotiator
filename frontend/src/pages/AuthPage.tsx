import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '@/api/client';
import { useAuth } from '@/auth/useAuth';
import { SelectDropdown } from '@/components/SelectDropdown';
import { PHONE_CODES } from '@/lib/phone';

function Field({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-white/75">
      {label}
      <input
        {...input}
        className="surface-input h-9.5 w-full rounded-[10px] px-3 text-sm font-normal normal-case tracking-normal text-white placeholder-white/35 focus:outline-none"
      />
    </label>
  );
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-.9 2.3-2 3l3.2 2.5c1.9-1.7 3-4.3 3-7.3 0-.7-.1-1.4-.2-2.1H12z" />
    <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H3v2.6C4.7 19.8 8.1 22 12 22z" />
    <path fill="#4A90E2" d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H3C2.4 8.9 2 10.4 2 12s.4 3.1 1 4.5l3.3-2.6z" />
    <path fill="#FBBC05" d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8.1 2 4.7 4.2 3 7.5l3.3 2.6c.8-2.4 3-4.2 5.7-4.2z" />
  </svg>
);

const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
    <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.36 1.12 2.94.85.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.81 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
  </svg>
);

const AppleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
    <path d="M16.37 12.7c-.02-2.12 1.73-3.14 1.81-3.19-.99-1.45-2.53-1.65-3.07-1.67-1.3-.13-2.55.77-3.21.77-.66 0-1.68-.75-2.76-.73-1.42.02-2.73.83-3.46 2.1-1.48 2.56-.38 6.35 1.06 8.43.7 1.02 1.54 2.16 2.64 2.12 1.06-.04 1.46-.69 2.74-.69 1.28 0 1.64.69 2.76.67 1.14-.02 1.86-1.03 2.56-2.06.81-1.18 1.14-2.33 1.16-2.39-.03-.01-2.21-.85-2.23-3.36zM14.25 6.45c.58-.71.97-1.7.87-2.69-.84.03-1.85.56-2.45 1.27-.54.62-1.01 1.63-.88 2.59.93.07 1.88-.47 2.46-1.17z" />
  </svg>
);

const PROVIDERS = [
  { id: 'google', label: 'Google', Icon: GoogleIcon },
  { id: 'github', label: 'GitHub', Icon: GitHubIcon },
  { id: 'apple', label: 'Apple', Icon: AppleIcon },
] as const;

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '');

function AuthPage({ signingUp }: { signingUp: boolean }) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    identifier: '',
    phoneCode: '+91',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
  });
  const [reveal, setReveal] = useState(false);
  const [revealConfirm, setRevealConfirm] = useState(false);
  const [validationError, setValidationError] = useState<string>();
  const [socialNote, setSocialNote] = useState<string>();

  useEffect(() => {
    const callbackToken = searchParams.get('token');
    if (!callbackToken) return;
    void signIn(callbackToken)
      .then(() => navigate('/profile', { replace: true }))
      .catch((err: Error) => setSocialNote(err.message));
  }, [searchParams, signIn, navigate]);

  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => {
      setValidationError(undefined);
      setForm({ ...form, [key]: e.target.value });
    },
  });

  const submit = useMutation({
    mutationFn: async () => {
      const result = signingUp
        ? await api.signup({
            identifier: form.identifier,
            password: form.password,
            first_name: form.firstName,
            last_name: form.lastName,
            name: `${form.firstName} ${form.lastName}`.trim(),
            phone_code: form.phoneCode,
            phone_number: form.phoneNumber,
          })
        : await api.login({ identifier: form.identifier, password: form.password });
      await signIn(result.access_token);
    },
    onSuccess: () => navigate('/profile'),
  });

  const handleSocialLogin = async (providerId: string, providerLabel: string) => {
    setSocialNote(undefined);
    const url = `${API_BASE}/auth/oauth/${providerId}`;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (res.ok || res.status === 302 || res.status === 307) {
        window.location.href = url;
        return;
      }
    } catch {
      // fall through to clear configuration notice
    }
    setSocialNote(
      `${providerLabel} sign-in requires backend OAuth configuration (/api/v1/auth/oauth/${providerId} is not configured on this server yet).`,
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (signingUp && form.password !== form.confirmPassword) {
      setValidationError('Passwords do not match. Please re-enter the same password.');
      return;
    }
    setValidationError(undefined);
    submit.mutate();
  };

  const alertMessage = validationError ?? submit.error?.message ?? socialNote;

  return (
    <div className="flex h-dvh w-full items-center justify-center overflow-hidden p-4">
      <div className="dark-glass-pane w-full max-w-lg rounded-[20px] p-5 sm:p-6">
        <div className="mb-3.5 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            {signingUp ? 'Create Account' : 'Welcome Back'}
          </h1>
          <p className="mt-0.5 text-xs text-white/70 sm:text-sm">
            {signingUp ? 'Start your green journey.' : 'Sign in to continue your green journey.'}
          </p>
        </div>

        {/* Social Sign-In */}
        <div className="grid grid-cols-3 gap-2">
          {PROVIDERS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => void handleSocialLogin(id, label)}
              className="surface-input flex h-9.5 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-3 text-xs font-semibold text-white transition-colors hover:border-[#8EE074]/50 hover:bg-white/12"
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="my-3.5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          <span className="h-px flex-1 bg-white/12" />
          <span>or continue with</span>
          <span className="h-px flex-1 bg-white/12" />
        </div>

        {alertMessage && (
          <p role="alert" className="mb-3 rounded-[10px] border border-amber-500/30 bg-amber-500/15 p-2.5 text-center text-xs text-amber-200">
            {alertMessage}
          </p>
        )}

        <form className="flex flex-col gap-2.5" onSubmit={handleSubmit}>
          {signingUp && (
            <div className="grid grid-cols-2 gap-2.5">
              <Field required label="First Name" placeholder="First name" autoComplete="given-name" maxLength={60} {...bind('firstName')} />
              <Field required label="Last Name" placeholder="Last name" autoComplete="family-name" maxLength={60} {...bind('lastName')} />
            </div>
          )}

          <Field
            required
            label={signingUp ? 'Email Address' : 'Email or Phone Number'}
            type={signingUp ? 'email' : 'text'}
            placeholder={signingUp ? 'you@example.com' : 'Enter your email or phone number'}
            autoComplete={signingUp ? 'email' : 'username'}
            minLength={3}
            {...bind('identifier')}
          />

          {signingUp && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/75">Phone Number</span>
              <div className="grid grid-cols-[112px_1fr] gap-2">
                <div className="surface-input flex h-9.5 items-center rounded-[10px] px-2.5">
                  <SelectDropdown
                    ariaLabel="Country phone code"
                    value={form.phoneCode}
                    onChange={(phoneCode) => setForm({ ...form, phoneCode })}
                    options={PHONE_CODES}
                  />
                </div>
                <input
                  type="tel"
                  aria-label="Phone Number"
                  placeholder="98765 43210"
                  autoComplete="tel-national"
                  maxLength={24}
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  className="surface-input h-9.5 w-full rounded-[10px] px-3 text-sm text-white placeholder-white/35 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className={signingUp ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2' : ''}>
            <div className="relative">
              <Field
                required
                label="Password"
                type={reveal ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete={signingUp ? 'new-password' : 'current-password'}
                minLength={signingUp ? 8 : undefined}
                {...bind('password')}
              />
              <button
                type="button"
                aria-label={reveal ? 'Hide password' : 'Show password'}
                onClick={() => setReveal(!reveal)}
                className="absolute bottom-2.5 right-3 text-white/50 hover:text-white"
              >
                {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {signingUp && (
              <div className="relative">
                <Field
                  required
                  label="Re-enter Password"
                  type={revealConfirm ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  minLength={8}
                  {...bind('confirmPassword')}
                />
                <button
                  type="button"
                  aria-label={revealConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setRevealConfirm(!revealConfirm)}
                  className="absolute bottom-2.5 right-3 text-white/50 hover:text-white"
                >
                  {revealConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submit.isPending}
            className="mt-1.5 h-10 w-full cursor-pointer rounded-[10px] bg-[#8EE074] px-4 text-sm font-bold text-[#0F1F0C] transition-colors hover:bg-[#7ED064] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submit.isPending ? 'Please wait…' : signingUp ? 'Sign Up' : 'Sign In'}
          </button>
        </form>

        <p className="mt-3.5 text-center text-xs text-white/65 sm:text-sm">
          {signingUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <Link to={signingUp ? '/login' : '/signup'} className="font-semibold text-[#8EE074] hover:underline">
            {signingUp ? 'Sign In' : 'Sign Up'}
          </Link>
        </p>
      </div>
    </div>
  );
}

export const LoginPage = () => <AuthPage key="login" signingUp={false} />;
export const SignUpPage = () => <AuthPage key="signup" signingUp />;
