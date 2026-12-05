import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, WalletCards } from 'lucide-react';

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  onGoogleSignIn: () => void;
  googleError?: string | null;
  resetToken?: string | null;
  onResetComplete: () => void;
}

interface AuthResponse {
  user?: AuthUser;
  error?: string;
  message?: string;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  onGoogleSignIn,
  googleError,
  resetToken,
  onResetComplete,
}) => {
  const [mode, setMode] = useState<AuthMode>(resetToken ? 'reset' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (mode !== 'reset' && !email.trim().toLowerCase().endsWith('@gmail.com')) {
      setError('শুধু @gmail.com address দিয়ে account খুলুন বা লগইন করুন।');
      return;
    }
    setIsSubmitting(true);

    try {
      const action = mode === 'forgot' ? 'forgot-password' : mode === 'reset' ? 'reset-password' : mode;
      const payload = mode === 'reset' ? { token: resetToken, password } : { email, password };
      const response = await fetch(`/api/auth/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as AuthResponse;
      if (!response.ok) {
        setError(result.error || 'এখন লগইন করা যাচ্ছে না। আবার চেষ্টা করুন।');
        return;
      }
      if (mode === 'forgot') {
        setNotice(result.message || 'এই email-এ account থাকলে reset link পাঠানো হবে।');
        return;
      }
      if (mode === 'reset') {
        setNotice(result.message || 'Password বদলানো হয়েছে। নতুন password দিয়ে লগইন করুন।');
        setPassword('');
        setMode('login');
        onResetComplete();
        return;
      }
      if (!result.user) {
        setError('এখন লগইন করা যাচ্ছে না। আবার চেষ্টা করুন।');
        return;
      }
      onAuthenticated(result.user);
    } catch {
      setError('সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isRegistering = mode === 'register';
  const isResetting = mode === 'reset';
  const needsPassword = mode === 'login' || isRegistering || isResetting;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-emerald-600 via-teal-500 to-amber-400" />
      <section className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-emerald-950/10">
        <div className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 px-6 py-7 text-white sm:px-8">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <WalletCards className="h-7 w-7" />
          </div>
          <p className="text-sm font-bold text-emerald-100">TakaLog</p>
          <h1 className="mt-1 text-2xl font-bold">
            {isRegistering
              ? 'নতুন অ্যাকাউন্ট খুলুন'
              : mode === 'forgot'
              ? 'পাসওয়ার্ড ফিরে পান'
              : isResetting
              ? 'নতুন পাসওয়ার্ড দিন'
              : 'আপনার হিসাবে লগইন করুন'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-emerald-50">
            আপনার হিসাব শুধু আপনার account-এই থাকবে।
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-8">
          {googleError && (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
              {googleError === 'google_not_configured'
                ? 'Google login এখনো setup হয়নি। পরে আবার চেষ্টা করুন।'
                : googleError === 'google_gmail_required'
                ? 'একটি verified @gmail.com account দিয়ে চেষ্টা করুন।'
                : 'Google login সম্পন্ন হয়নি। আবার চেষ্টা করুন।'}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
              {notice}
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 hover:shadow focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100"
              >
                <span aria-hidden="true" className="bg-gradient-to-br from-blue-600 via-red-500 to-amber-500 bg-clip-text text-lg font-black text-transparent">G</span>
                Google দিয়ে চালিয়ে যান
              </button>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                অথবা password দিয়ে
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          {!isResetting && (
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                ইমেইল
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
              <p className="mt-1.5 text-xs text-slate-500">শুধু @gmail.com address গ্রহণ করা হবে।</p>
            </div>
          )}

          {needsPassword && (
            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                {isResetting ? 'নতুন পাসওয়ার্ড' : 'পাসওয়ার্ড'}
              </label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  type={isPasswordVisible ? 'text' : 'password'}
                  autoComplete={isRegistering || isResetting ? 'new-password' : 'current-password'}
                  required
                  minLength={isRegistering || isResetting ? 12 : undefined}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-12 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setIsPasswordVisible((visible) => !visible)}
                  aria-label={isPasswordVisible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান'}
                  title={isPasswordVisible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান'}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {isPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {(isRegistering || isResetting) && (
                <p className="mt-1.5 text-xs text-slate-500">কমপক্ষে ১২ অক্ষর ব্যবহার করুন।</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-900/15 transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-65"
          >
            {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {isSubmitting
              ? 'অপেক্ষা করুন...'
              : isRegistering
              ? 'অ্যাকাউন্ট তৈরি করুন'
              : mode === 'forgot'
              ? 'Reset link পাঠান'
              : isResetting
              ? 'নতুন পাসওয়ার্ড সংরক্ষণ'
              : 'লগইন করুন'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
                setMode('forgot');
              }}
              className="block w-full text-center text-sm font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
            >
              পাসওয়ার্ড ভুলে গেছেন?
            </button>
          )}

          {mode !== 'reset' && (
            <p className="pt-1 text-center text-sm text-slate-600">
              {isRegistering ? 'আগে থেকেই account আছে?' : mode === 'forgot' ? 'মনে পড়েছে?' : 'নতুন এখানে?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode(mode === 'register' ? 'login' : 'login');
                }}
                className="font-bold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
              >
                লগইন করুন
              </button>
              {mode === 'login' && (
                <>
                  {' '}বা{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setMode('register');
                    }}
                    className="font-bold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
                  >
                    অ্যাকাউন্ট খুলুন
                  </button>
                </>
              )}
            </p>
          )}

          {isResetting && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setPassword('');
                setMode('login');
                onResetComplete();
              }}
              className="block w-full text-center text-sm font-bold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
            >
              লগইনে ফিরে যান
            </button>
          )}
        </form>
      </section>
    </main>
  );
};