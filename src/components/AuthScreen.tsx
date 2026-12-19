import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  User,
  WalletCards,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  username?: string;
  phone?: string;
}

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  googleLoginEnabled: boolean;
  emailRecoveryEnabled: boolean;
  needsFirstRunSetup?: boolean;
  dbConfigured?: boolean;
  onEnterDemoPreview?: () => void;
  onGoogleSignIn: () => void;
  googleError?: string | null;
  resetToken?: string | null;
  onResetComplete: () => void;
}

interface AuthResponse {
  user?: AuthUser;
  recoveryCode?: string;
  error?: string;
  message?: string;
}

type AuthMode = 'login' | 'register' | 'setup' | 'forgot' | 'reset';
type RecoveryMethod = 'otp' | 'backup';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  googleLoginEnabled,
  emailRecoveryEnabled,
  needsFirstRunSetup = false,
  dbConfigured = true,
  onEnterDemoPreview,
  onGoogleSignIn,
  googleError,
  resetToken,
  onResetComplete,
}) => {
  const [mode, setMode] = useState<AuthMode>(
    resetToken ? 'reset' : needsFirstRunSetup ? 'setup' : 'login'
  );
  const [recoveryMethod, setRecoveryMethod] = useState<RecoveryMethod>(
    emailRecoveryEnabled ? 'otp' : 'backup'
  );
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [backupCode, setBackupCode] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  const [pendingUser, setPendingUser] = useState<AuthUser | null>(null);
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!resetToken && needsFirstRunSetup && mode === 'login' && !email && !password) {
      setMode('setup');
    }
  }, [needsFirstRunSetup, resetToken, mode, email, password]);

  useEffect(() => {
    if (!emailRecoveryEnabled && recoveryMethod === 'otp' && !otpSent) {
      setRecoveryMethod('backup');
    }
  }, [emailRecoveryEnabled, recoveryMethod, otpSent]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const clearFeedback = () => {
    setError('');
    setNotice('');
  };

  const handleCopyIssuedCode = async () => {
    if (!issuedRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(issuedRecoveryCode);
      setCopiedRecovery(true);
      setTimeout(() => setCopiedRecovery(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSendOtp = async () => {
    clearFeedback();
    if (!email.trim().toLowerCase().endsWith('@gmail.com')) {
      setError('সঠিক @gmail.com address লিখুন।');
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const result = (await response.json()) as AuthResponse;
      if (!response.ok) {
        setError(result.error || 'কোড পাঠানো যায়নি। ব্যাকআপ রিকভারি কোড বা Google দিয়ে চেষ্টা করুন।');
        return;
      }
      setOtpSent(true);
      setResendCooldown(60);
      setNotice(result.message || 'আপনার Gmail-এ ৬ সংখ্যার কোড পাঠানো হয়েছে।');
    } catch {
      setError('সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearFeedback();

    if (mode === 'register' || mode === 'setup') {
      if (name.trim().length < 2) {
        setError('আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
        return;
      }
      const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();
      if (mode === 'setup' && !cleanUsername) {
        setError('একটি ডিফল্ট ইউজার আইডি লিখুন (যেমন: sabbir_01)।');
        return;
      }
      if (
        cleanUsername &&
        (cleanUsername.length < 3 ||
          cleanUsername.length > 30 ||
          !/^[a-z0-9._-]+$/.test(cleanUsername) ||
          !/[a-z0-9]/.test(cleanUsername))
      ) {
        setError('ইউজার আইডি ৩-৩০ অক্ষরের হতে হবে (ইংরেজি ছোট অক্ষর, সংখ্যা, ., _ বা -)।');
        return;
      }
      if (mode === 'register' && phone.replace(/\D/g, '').length < 6) {
        setError('সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
        return;
      }
      if (mode === 'setup' && phone.trim() && phone.replace(/\D/g, '').length < 6) {
        setError('সঠিক মোবাইল নম্বর লিখুন অথবা ঘরটি খালি রাখুন।');
        return;
      }
    }

    if (mode === 'login') {
      const idText = email.trim();
      if (!idText) {
        setError('আপনার ইউজার আইডি অথবা @gmail.com address লিখুন।');
        return;
      }
      if (idText.includes('@') && !idText.startsWith('@') && !idText.toLowerCase().endsWith('@gmail.com')) {
        setError('শুধু @gmail.com address অথবা আপনার ইউজার আইডি দিয়ে লগইন করুন।');
        return;
      }
    } else if (mode !== 'reset' && !email.trim().toLowerCase().endsWith('@gmail.com')) {
      setError('শুধু @gmail.com address দিয়ে account খুলুন বা পাসওয়ার্ড উদ্ধার করুন।');
      return;
    }

    if (mode === 'forgot' && recoveryMethod === 'otp' && !otpSent) {
      await handleSendOtp();
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();
      let action: string = mode;
      let payload: Record<string, unknown>;

      if (mode === 'setup') {
        action = 'bootstrap';
        payload = {
          name: name.trim(),
          username: cleanUsername,
          phone: phone.trim(),
          email,
          password,
        };
      } else if (mode === 'register') {
        payload = {
          name: name.trim(),
          ...(cleanUsername ? { username: cleanUsername } : {}),
          phone: phone.trim(),
          email,
          password,
        };
      } else if (mode === 'reset') {
        action = 'reset-password';
        payload = { token: resetToken, password };
      } else if (mode === 'forgot') {
        action = 'reset-password';
        if (recoveryMethod === 'otp') {
          payload = { email, otp: otp.trim(), password };
        } else {
          payload = { email, recoveryCode: backupCode.trim(), password };
        }
      } else {
        payload = { identifier: email.trim(), password };
      }

      const response = await fetch(`/api/auth/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as AuthResponse;

      if (!response.ok) {
        setError(result.error || 'এখন কাজটি সম্পন্ন করা যাচ্ছে না। আবার চেষ্টা করুন।');
        return;
      }

      if (!result.user) {
        if (mode === 'reset') {
          setNotice(result.message || 'পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।');
          setPassword('');
          setMode('login');
          onResetComplete();
          return;
        }
        setError('এখন লগইন করা যাচ্ছে না। আবার চেষ্টা করুন।');
        return;
      }

      if (mode === 'reset') {
        onResetComplete();
      }

      if (result.recoveryCode) {
        setPendingUser(result.user);
        setIssuedRecoveryCode(result.recoveryCode);
        setCopiedRecovery(false);
        return;
      }

      onAuthenticated(result.user);
    } catch {
      setError('সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (pendingUser && issuedRecoveryCode) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-4 py-10 sm:px-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-emerald-600 via-teal-500 to-amber-400" />
        <section className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-emerald-950/10">
          <div className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 px-6 py-7 text-white sm:px-8">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">আপনার রিকভারি কোড সংরক্ষণ করুন</h1>
            <p className="mt-1.5 text-sm text-emerald-50 leading-relaxed">
              ভবিষ্যতে পাসওয়ার্ড ভুলে গেলে এই কোড দিয়েই ১ ক্লিকে পাসওয়ার্ড রিসেট করতে পারবেন।
            </p>
          </div>
          <div className="p-6 sm:p-8 space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
              <p className="text-xs font-bold text-emerald-900">ব্যক্তিগত ব্যাকআপ রিকভারি কোড:</p>
              <div className="rounded-xl border border-emerald-200 bg-white px-3 py-3 text-center font-mono-num text-base sm:text-lg font-bold tracking-wider text-emerald-950 select-all">
                {issuedRecoveryCode}
              </div>
              <button
                type="button"
                onClick={handleCopyIssuedCode}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                {copiedRecovery ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedRecovery ? 'কপি হয়েছে' : 'কোড কপি করুন'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onAuthenticated(pendingUser)}
              className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-900/15 hover:bg-emerald-800 transition"
            >
              <ArrowRight className="h-4 w-4" />
              কপি করেছি, হিসাব খাতায় প্রবেশ করুন
            </button>
          </div>
        </section>
      </main>
    );
  }

  const isSetup = mode === 'setup';
  const isRegistering = mode === 'register';
  const isResetting = mode === 'reset';
  const isForgot = mode === 'forgot';
  const needsPassword =
    mode === 'login' ||
    isRegistering ||
    isSetup ||
    isResetting ||
    (isForgot && (recoveryMethod === 'backup' || otpSent));

  const passwordCharsCount = password.length;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-emerald-600 via-teal-500 to-amber-400" />
      <section className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-emerald-950/10">
        <div className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 px-6 py-7 text-white sm:px-8">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <WalletCards className="h-7 w-7" />
            </div>
            <PWAInstallButton variant="auth" />
          </div>
          <p className="text-sm font-bold text-emerald-100">TakaLog</p>
          <h1 className="mt-1 text-2xl font-bold">
            {isSetup
              ? 'ডিফল্ট ইউজার আইডি সেট করুন'
              : isRegistering
              ? 'নতুন অ্যাকাউন্ট খুলুন'
              : isForgot
              ? 'সহজে পাসওয়ার্ড উদ্ধার করুন'
              : isResetting
              ? 'নতুন পাসওয়ার্ড দিন'
              : 'আপনার হিসাবে লগইন করুন'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-emerald-50">
            {isSetup
              ? 'প্রথমবার চালুর জন্য নিজের পছন্দের ইউজার আইডি, ইমেইল ও শক্তিশালী পাসওয়ার্ড ঠিক করুন।'
              : isForgot
              ? 'ইমেইল কোড, ব্যাকআপ রিকভারি কোড অথবা Google দিয়ে সাথে সাথেই ফিরে আসুন।'
              : 'আপনার হিসাব শুধু আপনার account-এই থাকবে।'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-8">
          {!dbConfigured && onEnterDemoPreview && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-amber-950">ডেটাবেস এখনো সংযুক্ত নয়</p>
                <p className="text-xs leading-relaxed text-amber-900">
                  এই প্রিভিউতে <code>MONGODB_URI</code> সেট করা নেই। সব ফিচার এখনই ঘুরে দেখতে নিচের ডেমো প্রিভিউ বাটনে চাপ দিন।
                </p>
              </div>
              <button
                type="button"
                onClick={onEnterDemoPreview}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"
              >
                <ArrowRight className="h-4 w-4" />
                ডেমো প্রিভিউতে সব ফিচার দেখুন
              </button>
            </div>
          )}

          {googleError && googleError !== 'google_not_configured' && (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
              {googleError === 'google_gmail_required'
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

          {googleLoginEnabled && (mode === 'login' || mode === 'register' || isForgot) && (
            <>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 hover:shadow focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100"
              >
                <span aria-hidden="true" className="bg-gradient-to-br from-blue-600 via-red-500 to-amber-500 bg-clip-text text-lg font-black text-transparent">G</span>
                {isForgot ? 'পাসওয়ার্ড ছাড়াই Google দিয়ে ঢুকুন' : 'Google দিয়ে চালিয়ে যান'}
              </button>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                {isForgot ? 'অথবা পাসওয়ার্ড রিসেট করুন' : 'অথবা password দিয়ে'}
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          {isForgot && (
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setRecoveryMethod('otp');
                }}
                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition-all ${
                  recoveryMethod === 'otp'
                    ? 'bg-white text-emerald-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                ইমেইল কোড
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setRecoveryMethod('backup');
                }}
                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition-all ${
                  recoveryMethod === 'backup'
                    ? 'bg-white text-emerald-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                রিকভারি কোড
              </button>
            </div>
          )}

          {isForgot && recoveryMethod === 'otp' && !emailRecoveryEnabled && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
              সার্ভারে ইমেইল OTP এখনো চালু নেই — দ্রুত পাসওয়ার্ড রিসেট করতে{' '}
              <strong>রিকভারি কোড</strong> ট্যাব{googleLoginEnabled ? ' বা Google লগইন' : ''} ব্যবহার করুন।
            </div>
          )}

          {(isRegistering || isSetup) && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="auth-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    আপনার নাম
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={80}
                      placeholder="যেমন: সাব্বির আহমেদ"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-phone" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    মোবাইল নম্বর {isSetup && <span className="text-xs font-normal text-slate-400">(ঐচ্ছিক)</span>}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required={isRegistering}
                      maxLength={20}
                      placeholder="যেমন: 017XXXXXXXX"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-base font-mono-num text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="auth-username" className="block text-sm font-semibold text-slate-700">
                    ইউজার আইডি (User ID)
                  </label>
                  <span className="text-xs text-slate-400">
                    {isSetup ? 'আবশ্যিক · লগইনে ব্যবহার করবেন' : 'ঐচ্ছিক · ছোট হাতের ইংরেজি'}
                  </span>
                </div>
                <div className="relative">
                  <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-username"
                    type="text"
                    autoComplete="username"
                    required={isSetup}
                    maxLength={30}
                    placeholder="যেমন: sabbir_admin"
                    value={username}
                    onChange={(event) =>
                      setUsername(event.target.value.replace(/^@+/, '').toLowerCase())
                    }
                    className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-base font-mono-num text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
              </div>
            </div>
          )}

          {!isResetting && (
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                {mode === 'login' ? 'ইউজার আইডি অথবা ইমেইল' : 'ইমেইল'}
              </label>
              <input
                id="auth-email"
                type={mode === 'login' ? 'text' : 'email'}
                autoComplete={mode === 'login' ? 'username' : 'email'}
                required
                maxLength={254}
                placeholder={mode === 'login' ? 'sabbir_admin অথবা name@gmail.com' : 'name@gmail.com'}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                readOnly={isForgot && recoveryMethod === 'otp' && otpSent}
                className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100 read-only:opacity-80"
              />
              {isForgot && recoveryMethod === 'otp' && otpSent ? (
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setOtpSent(false);
                    setOtp('');
                  }}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  অন্য ইমেইল ব্যবহার করুন
                </button>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  {mode === 'login'
                    ? 'আপনার ইউজার আইডি বা @gmail.com address দিয়ে লগইন করুন।'
                    : 'শুধু @gmail.com address গ্রহণ করা হবে।'}
                </p>
              )}
            </div>
          )}

          {isForgot && recoveryMethod === 'otp' && otpSent && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="auth-otp" className="text-sm font-semibold text-slate-700">
                  ৬ সংখ্যার ভেরিফিকেশন কোড
                </label>
                <button
                  type="button"
                  onClick={() => void handleSendOtp()}
                  disabled={resendCooldown > 0 || isSubmitting}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-900 disabled:text-slate-400"
                >
                  {resendCooldown > 0 ? `${resendCooldown} সে. পর পাঠান` : 'পুনরায় কোড পাঠান'}
                </button>
              </div>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                pattern="\d{6}"
                placeholder="যেমন: 482910"
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-center font-mono-num text-xl font-bold tracking-[0.35em] text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
            </div>
          )}

          {isForgot && recoveryMethod === 'backup' && (
            <div>
              <label htmlFor="auth-backup-code" className="mb-1.5 block text-sm font-semibold text-slate-700">
                ব্যাকআপ রিকভারি কোড
              </label>
              <input
                id="auth-backup-code"
                type="text"
                required
                maxLength={32}
                placeholder="TL-XXXX-XXXX-XXXX-XXXX"
                value={backupCode}
                onChange={(event) => setBackupCode(event.target.value.toUpperCase())}
                className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono-num text-base sm:text-sm font-bold tracking-wider text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                অ্যাকাউন্ট খোলার সময় বা প্রোফাইল থেকে পাওয়া কোডটি লিখুন।
              </p>
            </div>
          )}

          {needsPassword && (
            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                {isResetting || isForgot ? 'নতুন পাসওয়ার্ড' : 'পাসওয়ার্ড'}
              </label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  type={isPasswordVisible ? 'text' : 'password'}
                  autoComplete={isRegistering || isSetup || isResetting || isForgot ? 'new-password' : 'current-password'}
                  required
                  minLength={isRegistering || isSetup || isResetting || isForgot ? 12 : undefined}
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
              {(isRegistering || isSetup || isResetting || isForgot) && (
                <p
                  className={`mt-1.5 text-xs font-medium ${
                    passwordCharsCount >= 12 ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  কমপক্ষে ১২ অক্ষর ({Math.min(passwordCharsCount, 12)}/12)
                </p>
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
              : isSetup
              ? 'ডিফল্ট আইডি তৈরি ও লগইন করুন'
              : isRegistering
              ? 'অ্যাকাউন্ট তৈরি করুন'
              : isForgot
              ? recoveryMethod === 'otp' && !otpSent
                ? '৬ সংখ্যার কোড পাঠান'
                : 'পাসওয়ার্ড বদলে লগইন করুন'
              : isResetting
              ? 'নতুন পাসওয়ার্ড সংরক্ষণ'
              : 'লগইন করুন'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              onClick={() => {
                clearFeedback();
                setOtp('');
                setOtpSent(false);
                setMode('forgot');
              }}
              className="block w-full text-center text-sm font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
            >
              পাসওয়ার্ড ভুলে গেছেন? সহজে উদ্ধার করুন
            </button>
          )}

          {mode !== 'reset' && (
            <p className="pt-1 text-center text-sm text-slate-600">
              {isRegistering || isSetup ? 'আগে থেকেই account আছে?' : isForgot ? 'মনে পড়েছে?' : 'নতুন এখানে?'}{' '}
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setOtp('');
                  setOtpSent(false);
                  setMode('login');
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
                      clearFeedback();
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
                clearFeedback();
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