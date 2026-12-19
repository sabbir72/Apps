import React, { useEffect, useState } from 'react';
import {
  AtSign,
  CheckCircle2,
  ChevronRight,
  Cloud,
  KeyRound,
  LoaderCircle,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AuthUser } from './AuthScreen';

interface UserProfileModalProps {
  isOpen: boolean;
  user: AuthUser;
  isSyncing: boolean;
  isLoggingOut: boolean;
  isDemoMode?: boolean;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onOpenRecovery: () => void;
  onManualSync: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  user,
  isSyncing,
  isLoggingOut,
  isDemoMode = false,
  onClose,
  onUserUpdated,
  onOpenRecovery,
  onManualSync,
  onLogout,
}) => {
  const [name, setName] = useState(user.name || '');
  const [username, setUsername] = useState(user.username || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName(user.name || '');
    setUsername(user.username || '');
    setPhone(user.phone || '');
    setError('');
    setSuccessMessage('');
  }, [isOpen, user.name, user.username, user.phone]);

  if (!isOpen) return null;

  const avatarInitial = (user.name?.trim() || user.username?.trim() || user.email)
    .charAt(0)
    .toUpperCase();

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanName = name.trim().replace(/\s+/g, ' ');
    const cleanUsername = username.trim().replace(/^@+/, '').toLowerCase();
    const cleanPhone = phone.trim().replace(/\s+/g, ' ');

    if (cleanName.length < 2) {
      setError('সঠিক ইউজার নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }

    if (
      cleanUsername &&
      (cleanUsername.length < 3 ||
        cleanUsername.length > 30 ||
        !/^[a-z0-9._-]+$/.test(cleanUsername) ||
        !/[a-z0-9]/.test(cleanUsername))
    ) {
      setError('ইউজারনেম ৩-৩০ অক্ষরের হতে হবে (শুধু ইংরেজি ছোট অক্ষর, সংখ্যা, ., _ বা -)।');
      return;
    }

    if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 6) {
      setError('সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX) অথবা ঘরটি খালি রাখুন।');
      return;
    }

    if (isDemoMode) {
      const updatedUser: AuthUser = {
        ...user,
        name: cleanName,
        ...(cleanUsername ? { username: cleanUsername } : { username: undefined }),
        ...(cleanPhone ? { phone: cleanPhone } : { phone: undefined }),
      };
      onUserUpdated(updatedUser);
      setSuccessMessage('ডেমো প্রিভিউতে প্রোফাইল তথ্য অস্থায়ীভাবে আপডেট হয়েছে।');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          username: cleanUsername,
          phone: cleanPhone,
        }),
      });
      const result = (await response.json()) as {
        user?: AuthUser;
        error?: string;
        message?: string;
      };
      if (!response.ok || !result.user) {
        setError(result.error || 'প্রোফাইল আপডেট করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      onUserUpdated(result.user);
      setSuccessMessage(result.message || 'প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।');
    } catch {
      setError('সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[92dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        {/* Profile Header */}
        <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 p-5 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-12 h-12 rounded-2xl bg-white/20 ring-1 ring-white/30 flex items-center justify-center text-xl font-extrabold shrink-0">
              {avatarInitial}
            </span>
            <div className="min-w-0">
              <h3 id="user-profile-title" className="text-lg font-bold truncate">
                {user.name || 'ইউজার প্রোফাইল'}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-emerald-100">
                {user.username && (
                  <span className="font-mono-num font-bold text-white bg-white/15 px-2 py-0.5 rounded-md">
                    @{user.username}
                  </span>
                )}
                <span className="truncate">{user.email}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25 shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {!user.name && !successMessage && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900 flex items-center gap-2">
              <User className="w-4 h-4 text-amber-700 shrink-0" />
              <span>নিচে আপনার ইউজার নাম ও ইউজারনেম লিখে সংরক্ষণ করুন।</span>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Section 1: Personal Info & User Name */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                ব্যক্তিগত তথ্য ও ইউজার নাম
              </h4>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                যাচাইকৃত
              </span>
            </div>

            <div>
              <label htmlFor="profile-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                ইউজার নাম
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="আপনার নাম লিখুন (যেমন: সাব্বির আহমেদ)"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="profile-username" className="text-sm font-semibold text-slate-700">
                  ইউজারনেম (User ID)
                </label>
                <span className="text-[11px] text-slate-400">ঐচ্ছিক · ছোট হাতের ইংরেজি</span>
              </div>
              <div className="relative">
                <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="profile-username"
                  type="text"
                  maxLength={30}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/^@+/, '').toLowerCase())}
                  placeholder="যেমন: sabbir_01"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="profile-phone" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  মোবাইল নম্বর
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-phone"
                    type="tel"
                    inputMode="tel"
                    maxLength={20}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  ইমেইল
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-email"
                    type="email"
                    readOnly
                    value={user.email}
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-100 pl-10 pr-3.5 text-base sm:text-sm text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-white text-sm font-bold px-4 py-3 hover:bg-emerald-800 disabled:opacity-60 transition-colors"
            >
              {isSaving ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isSaving ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
            </button>
          </form>

          {/* Section 2: Account & Security Actions (Moved neatly into Profile) */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              নিরাপত্তা ও অ্যাকাউন্ট নিয়ন্ত্রণ
            </h4>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRecovery();
              }}
              className="w-full min-h-[52px] rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">পাসওয়ার্ড রিকভারি কোড</p>
                  <p className="text-xs text-slate-500 truncate">ব্যাকআপ কোড তৈরি বা কপি করুন</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              disabled={isSyncing}
              onClick={async () => {
                await onManualSync();
                setSuccessMessage('সর্বশেষ হিসাব ডেটাবেস থেকে সিঙ্ক হয়েছে।');
              }}
              className="w-full min-h-[52px] rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {isSyncing ? 'ডেটা সিঙ্ক হচ্ছে...' : 'ডেটাবেস সিঙ্ক করুন'}
                  </p>
                  <p className="text-xs text-slate-500 truncate">ক্লাউড থেকে সর্বশেষ হিসাব আপডেট আনুন</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              disabled={isLoggingOut}
              onClick={async () => {
                onClose();
                await onLogout();
              }}
              className="w-full min-h-[52px] rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-rose-950 truncate">
                    {isLoggingOut ? 'লগআউট হচ্ছে...' : 'লগআউট করুন'}
                  </p>
                  <p className="text-xs text-rose-700 truncate">নিরাপদভাবে অ্যাকাউন্ট থেকে বের হন</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-rose-400 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
