import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  Mail,
  Phone,
  Save,
  User,
  X,
} from 'lucide-react';
import type { AuthUser } from './AuthScreen';

interface UserProfileModalProps {
  isOpen: boolean;
  user: AuthUser;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onOpenRecovery: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  user,
  onClose,
  onUserUpdated,
  onOpenRecovery,
}) => {
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setError('');
    setSuccessMessage('');
  }, [isOpen, user.name, user.phone]);

  if (!isOpen) return null;

  const avatarInitial = (user.name?.trim() || user.email).charAt(0).toUpperCase();

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanName = name.trim().replace(/\s+/g, ' ');
    const cleanPhone = phone.trim().replace(/\s+/g, ' ');

    if (cleanName.length < 2) {
      setError('সঠিক নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setError('সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, phone: cleanPhone }),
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

        <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 p-5 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-12 h-12 rounded-2xl bg-white/20 ring-1 ring-white/30 flex items-center justify-center text-xl font-extrabold shrink-0">
              {avatarInitial}
            </span>
            <div className="min-w-0">
              <h3 id="user-profile-title" className="text-lg font-bold truncate">
                {user.name || 'ইউজার প্রোফাইল'}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100 truncate mt-0.5">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Current Profile Summary Card */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium inline-flex items-center gap-1.5 shrink-0">
                <User className="w-4 h-4 text-emerald-600" />
                নাম
              </span>
              <span className="font-bold text-slate-900 truncate text-right">
                {user.name || 'সেট করা হয়নি'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium inline-flex items-center gap-1.5 shrink-0">
                <Mail className="w-4 h-4 text-emerald-600" />
                ইমেইল
              </span>
              <span className="font-semibold text-slate-800 truncate text-right">{user.email}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium inline-flex items-center gap-1.5 shrink-0">
                <Phone className="w-4 h-4 text-emerald-600" />
                নম্বর
              </span>
              <span className="font-bold font-mono-num text-slate-900 truncate text-right">
                {user.phone || 'সেট করা হয়নি'}
              </span>
            </div>
          </div>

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

          {/* Profile Update Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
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
                  placeholder="আপনার পূর্ণ নাম লিখুন"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                ইমেইল (যাচাইকৃত)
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
                  required
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="যেমন: 017XXXXXXXX"
                  className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-white text-sm font-bold px-4 py-3 hover:bg-emerald-800 disabled:opacity-60 transition-colors"
            >
              {isSaving ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isSaving ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সেভ করুন'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRecovery();
            }}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 text-slate-800 text-sm font-semibold px-4 py-2.5 hover:bg-slate-200 transition-colors"
          >
            <KeyRound className="w-4 h-4 text-emerald-700" />
            পাসওয়ার্ড রিকভারি কোড দেখুন
          </button>
        </div>
      </div>
    </div>
  );
};
