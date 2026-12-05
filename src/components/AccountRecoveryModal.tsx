import React, { useState } from 'react';
import { Check, Copy, KeyRound, LoaderCircle, RefreshCw, ShieldCheck, X } from 'lucide-react';

interface AccountRecoveryModalProps {
  isOpen: boolean;
  email: string;
  onClose: () => void;
}

export const AccountRecoveryModal: React.FC<AccountRecoveryModalProps> = ({
  isOpen,
  email,
  onClose,
}) => {
  const [recoveryCode, setRecoveryCode] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleGenerateCode = async () => {
    setIsGenerating(true);
    setError('');
    setCopied(false);
    try {
      const response = await fetch('/api/auth/recovery-code', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const result = (await response.json()) as { recoveryCode?: string; error?: string };
      if (!response.ok || !result.recoveryCode) {
        setError(result.error || 'রিকভারি কোড তৈরি করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      setRecoveryCode(result.recoveryCode);
    } catch {
      setError('সার্ভারের সাথে সংযোগ হচ্ছে না। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-recovery-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[92dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 p-5 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </span>
            <div>
              <h3 id="account-recovery-title" className="text-base sm:text-lg font-bold">
                পাসওয়ার্ড রিকভারি ব্যাকআপ
              </h3>
              <p className="text-xs text-emerald-100 mt-0.5 break-all">{email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            ভবিষ্যতে কখনো পাসওয়ার্ড ভুলে গেলে ইমেইল ছাড়াই দ্রুত নতুন পাসওয়ার্ড সেট করতে নিচের{' '}
            <strong>ব্যাকআপ রিকভারি কোড</strong> তৈরি করে নিরাপদ জায়গায় সেভ করে রাখুন।
          </p>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800">
              {error}
            </div>
          )}

          {recoveryCode ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
              <p className="text-xs font-bold text-emerald-900">
                আপনার নতুন রিকভারি কোড (একবারই দেখা যাবে):
              </p>
              <div className="rounded-xl bg-white border border-emerald-200 px-3 py-3 text-center font-mono-num text-base sm:text-lg font-bold tracking-wider text-emerald-950 select-all">
                {recoveryCode}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'কোড কপি হয়েছে' : 'রিকভারি কোড কপি করুন'}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
              নতুন কোড তৈরি করলে আগের অব্যবহৃত রিকভারি কোডটি বাতিল হয়ে যাবে।
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerateCode}
            disabled={isGenerating}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 text-white text-sm font-semibold px-4 py-2.5 hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            {isGenerating ? (
              <LoaderCircle className="w-4 h-4 animate-spin" />
            ) : recoveryCode ? (
              <RefreshCw className="w-4 h-4" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            {isGenerating
              ? 'তৈরি হচ্ছে...'
              : recoveryCode
              ? 'আরেকটি নতুন কোড তৈরি করুন'
              : 'নতুন রিকভারি কোড তৈরি করুন'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-2xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
};
