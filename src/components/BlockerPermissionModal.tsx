import React, { useState } from 'react';
import { AlertTriangle, PlusCircle, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { BlockerPromptState } from '../types/finance';
import { formatCurrency } from '../utils/formatters';

interface BlockerPermissionModalProps {
  blocker: BlockerPromptState | null;
  onCancel: () => void;
  onGrantPermission: () => void;
  onSwitchToAddIncome: () => void;
}

export const BlockerPermissionModal: React.FC<BlockerPermissionModalProps> = ({
  blocker,
  onCancel,
  onGrantPermission,
  onSwitchToAddIncome,
}) => {
  const [confirmedPermission, setConfirmedPermission] = useState(false);

  if (!blocker) return null;

  const actionLabel =
    blocker.pendingAction.kind === 'transaction'
      ? blocker.pendingAction.payload.title
      : blocker.pendingAction.kind === 'pay_creditor'
      ? `${blocker.pendingAction.partyName}-কে পরিশোধ`
      : blocker.pendingAction.kind === 'person_gave'
      ? `${blocker.pendingAction.partyName}-কে প্রদান`
      : blocker.pendingAction.kind === 'add_creditor'
      ? `${blocker.pendingAction.partyInput.name} (পাওনাদার)`
      : `${blocker.pendingAction.partyName} (পাওনাদার বৃদ্ধি)`;

  const barWidth = Math.min(100, Math.max(15, blocker.projectedPercent));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="blocker-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-rose-200 max-h-[92dvh] flex flex-col pb-safe">
        {/* Vivid Colorful Blocker Header */}
        <div className="bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 p-5 text-white shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-7 h-7" />
              </span>
              <div>
                <p className="text-xs font-semibold text-amber-100">
                  ব্যয়-ব্লকার সিস্টেম সতর্কতা
                </p>
                <h3 id="blocker-title" className="text-lg sm:text-xl font-bold mt-0.5">
                  আয়ের চেয়ে ব্যয় বেশি হয়ে যাচ্ছে!
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmedPermission(false);
                onCancel();
              }}
              aria-label="বন্ধ করুন"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <p className="text-sm text-slate-700 leading-relaxed">
            আপনি <strong className="text-slate-900">“{actionLabel}”</strong> বাবদ{' '}
            <strong className="font-mono-num text-rose-700">
              {formatCurrency(blocker.attemptedAmount)}
            </strong>{' '}
            যুক্ত করতে চাচ্ছেন, যা আপনার মোট আয়ের সীমা অতিক্রম করছে (পাওনাদারসহ)।
          </p>

          {/* Financial Breakdown Box */}
          <div className="rounded-2xl bg-rose-50/80 border border-rose-200 p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">মোট আয়:</span>
              <span className="font-bold font-mono-num text-emerald-700">
                {formatCurrency(blocker.totalIncome)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">আগের মোট ব্যয় (নগদ + পাওনাদার):</span>
              <span className="font-bold font-mono-num text-slate-900">
                {formatCurrency(blocker.totalExpense)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">নতুন ব্যয় / পাওনাদার:</span>
              <span className="font-bold font-mono-num text-rose-700">
                + {formatCurrency(blocker.attemptedAmount)}
              </span>
            </div>
            <div className="pt-2 border-t border-rose-200 flex items-center justify-between">
              <span className="font-bold text-rose-900">সীমার চেয়ে অতিরিক্ত (ঘাটতি):</span>
              <span className="text-base font-bold font-mono-num text-rose-700">
                {formatCurrency(blocker.excessAmount)}
              </span>
            </div>
          </div>

          {/* Visual Bar */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
              <span>আয়ের তুলনায় ব্যয় হবে:</span>
              <span className="font-mono-num text-rose-700">{blocker.projectedPercent}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-600"
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </div>

          {/* Explicit Permission Checkbox */}
          <label className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-3.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmedPermission}
              onChange={(e) => setConfirmedPermission(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-amber-400 text-rose-600 focus:ring-rose-500 shrink-0"
            />
            <span className="text-xs sm:text-sm font-medium text-amber-950 leading-snug">
              আমি জেনে-বুঝে পারমিশন দিচ্ছি যে, আমার আয়ের তুলনায় অতিরিক্ত এই ব্যয়টি খাতায় যোগ করা হোক।
            </span>
          </label>

          {/* Decision Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setConfirmedPermission(false);
                onCancel();
              }}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 text-white text-sm font-semibold px-4 py-2.5 hover:bg-slate-800 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              বাতিল করুন (নিরাপদ)
            </button>

            <button
              type="button"
              disabled={!confirmedPermission}
              onClick={() => {
                setConfirmedPermission(false);
                onGrantPermission();
              }}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold px-4 py-2.5 hover:bg-rose-700 transition-colors"
            >
              <AlertTriangle className="w-4 h-4" />
              পারমিশন দিয়ে সেভ করুন
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setConfirmedPermission(false);
              onSwitchToAddIncome();
            }}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs sm:text-sm font-semibold px-4 py-2 hover:bg-emerald-100 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            আগে নতুন আয় যোগ করে ব্যালেন্স বাড়ান
          </button>
        </div>
      </div>
    </div>
  );
};
