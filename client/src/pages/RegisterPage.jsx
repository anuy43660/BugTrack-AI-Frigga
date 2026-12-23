import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';
import { AuthShell } from '../components/layout/AuthShell';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['TESTER', 'DEVELOPER']),
});

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingAccount, setPendingAccount] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: 'TESTER' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const result = await registerUser(values);
      if (result.pendingApproval) {
        setPendingAccount(result.user);
      } else {
        navigate('/');
      }
    } catch (err) {
      setServerError(getErrorMessage(err, 'Registration failed'));
    }
  };

  if (pendingAccount) {
    return (
      <AuthShell topActionTo="/login" topActionLabel="Sign in">
        <div className="py-2 text-center animate-fade-in-up">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/30">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Your request has been forwarded to admin, please wait for approval.
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Account request for{' '}
            <span className="font-medium text-slate-900 dark:text-slate-200">
              {pendingAccount.email}
            </span>{' '}
            has been sent to the Admin Requests panel.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            You cannot access the workspace yet. Once an administrator approves your request, sign
            in with the same email and password.
          </p>

          <Link
            to="/login"
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-sm font-medium text-white shadow-lg shadow-blue-600/25 transition-all duration-200 hover:from-blue-500 hover:to-indigo-500"
          >
            <span>Go to Sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell topActionTo="/login" topActionLabel="Sign in">
      <div className="text-center">
        <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-1 text-[11px] font-medium text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>Join Engineering Workspace</span>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Create your account
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          New registrations are verified by an administrator
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 animate-fade-in dark:border-red-900/80 dark:bg-red-950/60 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-3.5" noValidate>
        <div>
          <label
            htmlFor="register-name"
            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Full Name
          </label>
          <div className="group relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400"
              aria-hidden="true"
            />
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="Rohan Verma"
              aria-invalid={Boolean(errors.name)}
              className="input-field h-10 rounded-xl border-slate-200/90 bg-slate-50/70 pl-10 transition-all duration-150 focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 dark:border-slate-800 dark:bg-slate-950/70 dark:focus:border-blue-500 dark:focus:bg-slate-950 dark:focus:ring-blue-500/20"
              {...register('name')}
            />
          </div>
          {errors.name && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.name.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="register-email"
            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Work Email
          </label>
          <div className="group relative">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400"
              aria-hidden="true"
            />
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="rohan@bugtrack.dev"
              aria-invalid={Boolean(errors.email)}
              className="input-field h-10 rounded-xl border-slate-200/90 bg-slate-50/70 pl-10 transition-all duration-150 focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 dark:border-slate-800 dark:bg-slate-950/70 dark:focus:border-blue-500 dark:focus:bg-slate-950 dark:focus:ring-blue-500/20"
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Password
          </label>
          <div className="group relative">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400"
              aria-hidden="true"
            />
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              aria-invalid={Boolean(errors.password)}
              className="input-field h-10 rounded-xl border-slate-200/90 bg-slate-50/70 pl-10 pr-11 transition-all duration-150 focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 dark:border-slate-800 dark:bg-slate-950/70 dark:focus:border-blue-500 dark:focus:bg-slate-950 dark:focus:ring-blue-500/20"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              {errors.password.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="register-role"
            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Role
          </label>
          <div className="group relative">
            <Shield
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400"
              aria-hidden="true"
            />
            <select
              id="register-role"
              className="input-field h-10 rounded-xl border-slate-200/90 bg-slate-50/70 pl-10 transition-all duration-150 focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 dark:border-slate-800 dark:bg-slate-950/70 dark:focus:border-blue-500 dark:focus:bg-slate-950 dark:focus:ring-blue-500/20"
              {...register('role')}
            >
              <option value="TESTER">QA Tester (Report bugs & verify fixes)</option>
              <option value="DEVELOPER">Developer (Investigate & resolve bugs)</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="group mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-sm font-medium text-white shadow-lg shadow-blue-600/25 transition-all duration-200 hover:from-blue-500 hover:to-indigo-500 hover:shadow-blue-600/35 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-offset-slate-900"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Submitting request...</span>
            </>
          ) : (
            <>
              <span>Request account access</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </>
          )}
        </button>
      </form>

      <div className="mt-5 border-t border-slate-200/80 pt-4 text-center dark:border-slate-800/80">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Already approved?{' '}
          <Link
            to="/login"
            className="font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
