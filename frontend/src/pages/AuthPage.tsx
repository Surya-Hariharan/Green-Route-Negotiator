import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '@/api/client';
import { useAuth } from '@/auth/useAuth';

function Field({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80">
      {label}
      <input required {...input} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base font-normal normal-case tracking-normal text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-[#8EE074]/50" />
    </label>
  );
}

function AuthPage({ signingUp }: { signingUp: boolean }) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', identifier: '', password: '' });
  const [reveal, setReveal] = useState(false);
  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const submit = useMutation({
    mutationFn: async () => {
      const result = signingUp ? await api.signup(form) : await api.login(form);
      await signIn(result.access_token);
    },
    onSuccess: () => navigate('/profile'),
  });

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-white/20 bg-black/40 p-8 shadow-2xl backdrop-blur-xl">
        <h1 className="text-center text-3xl font-extrabold text-white">{signingUp ? 'Create Account' : 'Welcome Back'}</h1>
        <p className="mb-8 mt-2 text-center text-sm text-white/70">
          {signingUp ? 'Start your green journey.' : 'Sign in to continue your green journey.'}
        </p>
        {submit.error && (
          <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/20 p-3 text-center text-sm text-red-200">{submit.error.message}</p>
        )}
        <form
          className="flex flex-col gap-5"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            submit.mutate();
          }}
        >
          {signingUp && <Field label="Full Name" placeholder="Your name" autoComplete="name" {...bind('name')} />}
          <Field label="Email or Phone Number" placeholder="Enter your email or phone number" autoComplete="username" minLength={3} {...bind('identifier')} />
          <div className="relative">
            <Field label="Password" type={reveal ? 'text' : 'password'} placeholder="••••••••" autoComplete={signingUp ? 'new-password' : 'current-password'} minLength={signingUp ? 8 : undefined} {...bind('password')} />
            <button type="button" aria-label={reveal ? 'Hide password' : 'Show password'} onClick={() => setReveal(!reveal)} className="absolute bottom-3.5 right-3 text-white/50 hover:text-white">
              {reveal ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          <button type="submit" disabled={submit.isPending} className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#8EE074] to-emerald-400 px-4 py-3 text-lg font-bold text-slate-900 disabled:cursor-not-allowed disabled:opacity-50">
            {submit.isPending ? 'Please wait…' : signingUp ? 'Sign Up' : 'Sign In'}
          </button>
        </form>
        <p className="mt-8 text-center text-sm text-white/60">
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
