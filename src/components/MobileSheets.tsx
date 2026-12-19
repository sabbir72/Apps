import React from 'react';
import {
  Calculator,
  Cloud,
  KeyRound,
  ListChecks,
  LogOut,
  Plus,
  RefreshCw,
  TrendingDown,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { PartyType, TransactionType } from '../types/finance';

interface QuickAddSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTransaction: (type: TransactionType) => void;
  onSelectParty: (partyType: PartyType) => void;
  onOpenCalculator: () => void;
}

export const QuickAddSheet: React.FC<QuickAddSheetProps> = ({
  isOpen,
  onClose,
  onSelectTransaction,
  onSelectParty,
  onOpenCalculator,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="md:hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="দ্রুত নতুন হিসাব যোগ"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full rounded-t-3xl bg-white border-t border-slate-200 shadow-2xl pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5" />

        <div className="px-5 pb-3 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">দ্রুত হিসাব যোগ করুন</h3>
            <p className="text-xs text-slate-500">যে হিসাবটি লিখতে চান সেটি নির্বাচন করুন</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectTransaction('income');
            }}
            className="min-h-[76px] rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-left flex flex-col justify-between active:scale-[0.98] transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </span>
            <span className="mt-2 text-sm font-bold text-emerald-950">নতুন আয় (+)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectTransaction('expense');
            }}
            className="min-h-[76px] rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-left flex flex-col justify-between active:scale-[0.98] transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <TrendingDown className="w-5 h-5" />
            </span>
            <span className="mt-2 text-sm font-bold text-rose-950">নতুন ব্যয় (-)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectParty('creditor');
            }}
            className="min-h-[76px] rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-left flex flex-col justify-between active:scale-[0.98] transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <span className="mt-2 text-sm font-bold text-amber-950">পাওনাদার (দিতে হবে)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSelectParty('debtor');
            }}
            className="min-h-[76px] rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5 text-left flex flex-col justify-between active:scale-[0.98] transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <span className="mt-2 text-sm font-bold text-indigo-950">দেনাদার (পাবো)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCalculator();
            }}
            className="col-span-2 min-h-[52px] rounded-2xl bg-slate-900 text-white px-4 py-3 flex items-center justify-center gap-2 text-sm font-bold active:scale-[0.98] transition-transform"
          >
            <Calculator className="w-5 h-5" />
            ক্যালকুলেটর দিয়ে হিসাব করুন
          </button>
        </div>
      </div>
    </div>
  );
};

interface MobileMenuSheetProps {
  isOpen: boolean;
  userName?: string;
  username?: string;
  email: string;
  userPhone?: string;
  isSyncing: boolean;
  isLoggingOut: boolean;
  onClose: () => void;
  onManualSync: () => Promise<void>;
  onOpenProfile: () => void;
  onOpenBudgetPlan: () => void;
  onOpenCalculator: () => void;
  onOpenRecovery: () => void;
  onLogout: () => Promise<void>;
}

export const MobileMenuSheet: React.FC<MobileMenuSheetProps> = ({
  isOpen,
  userName,
  username,
  email,
  userPhone,
  isSyncing,
  isLoggingOut,
  onClose,
  onManualSync,
  onOpenProfile,
  onOpenBudgetPlan,
  onOpenCalculator,
  onOpenRecovery,
  onLogout,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="md:hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="অ্যাকাউন্ট ও টুলস মেনু"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full rounded-t-3xl bg-white border-t border-slate-200 shadow-2xl pb-safe max-h-[88dvh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 shrink-0" />

        <div className="px-5 pb-3.5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
            className="flex items-center gap-3 min-w-0 text-left"
          >
            <span className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-extrabold text-lg shrink-0">
              {(userName?.trim() || username?.trim() || email).charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-base font-bold text-slate-900 truncate">
                  {userName || 'নাম যোগ করুন'}
                </p>
                {username && (
                  <span className="text-[11px] font-mono-num font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                    @{username}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 truncate">{email}</p>
              <p className="text-xs font-mono-num text-emerald-700 font-semibold truncate mt-0.5">
                {userPhone ? `নম্বর: ${userPhone}` : 'প্রোফাইল খুলতে ট্যাপ করুন'}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              প্রোফাইল ও নিরাপত্তা
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile();
              }}
              className="w-full min-h-[54px] rounded-2xl bg-slate-900 text-white px-4 py-3 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <span className="w-9 h-9 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">ইউজার প্রোফাইল ও নাম</p>
                <p className="text-xs text-slate-300 truncate">নাম, ইউজারনেম, ইমেইল ও নম্বর আপডেট করুন</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRecovery();
              }}
              className="w-full min-h-[52px] rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">পাসওয়ার্ড রিকভারি কোড</p>
                <p className="text-xs text-slate-600">ব্যাকআপ কোড তৈরি ও কপি করুন</p>
              </div>
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              হিসাব ও সিঙ্ক টুলস
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBudgetPlan();
              }}
              className="w-full min-h-[52px] rounded-2xl bg-teal-50 border border-teal-200 px-4 py-3 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <span className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                <ListChecks className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-teal-950">খরচের বিবরণ ও মাসিক বাজেট</p>
                <p className="text-xs text-teal-800">১০টি খাত ও ৳৪৫,০০০ বাজেট তালিকা দেখুন</p>
              </div>
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={async () => {
                await onManualSync();
                onClose();
              }}
              className="w-full min-h-[52px] rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between text-left active:scale-[0.99] transition-transform disabled:opacity-60"
            >
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                </span>
                <div>
                  <p className="text-sm font-bold text-emerald-950">ডেটাবেস সিঙ্ক করুন</p>
                  <p className="text-xs text-emerald-700">সর্বশেষ হিসাব আপডেট আনুন</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCalculator();
              }}
              className="w-full min-h-[52px] rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
            >
              <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-indigo-950">হিসাব ক্যালকুলেটর</p>
                <p className="text-xs text-indigo-700">যোগ-বিয়োগ করে সরাসরি খাতায় পাঠান</p>
              </div>
            </button>
          </div>

          <button
            type="button"
            disabled={isLoggingOut}
            onClick={async () => {
              onClose();
              await onLogout();
            }}
            className="w-full min-h-[52px] rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-3 text-left active:scale-[0.99] transition-transform disabled:opacity-60"
          >
            <span className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <LogOut className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-rose-950">
                {isLoggingOut ? 'লগআউট হচ্ছে...' : 'লগআউট করুন'}
              </p>
              <p className="text-xs text-rose-700">নিরাপদভাবে অ্যাকাউন্ট থেকে বের হন</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
