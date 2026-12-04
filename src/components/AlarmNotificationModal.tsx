import React from 'react';
import { AlarmClock, BellRing, CheckCircle2, Clock, X } from 'lucide-react';
import type { AlarmReminder } from '../types/finance';
import { formatDateTimeBn } from '../utils/formatters';

interface AlarmNotificationModalProps {
  alarm: AlarmReminder | null;
  onDismiss: () => void;
  onSnooze: (alarmId: string) => void;
  onComplete: (alarmId: string) => void;
}

export const AlarmNotificationModal: React.FC<AlarmNotificationModalProps> = ({
  alarm,
  onDismiss,
  onSnooze,
  onComplete,
}) => {
  if (!alarm) return null;

  const themeGradient =
    alarm.category === 'creditor'
      ? 'from-amber-500 via-orange-600 to-rose-600'
      : alarm.category === 'debtor'
      ? 'from-indigo-600 via-blue-600 to-cyan-600'
      : 'from-violet-600 via-purple-600 to-fuchsia-600';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-popup-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200">
        <div className={`bg-gradient-to-br ${themeGradient} p-6 text-white text-center relative`}>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] absolute top-3 right-3 flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-16 h-16 rounded-3xl bg-white/20 flex items-center justify-center mx-auto mb-3">
            <BellRing className="w-9 h-9" />
          </div>
          <p className="text-xs font-semibold text-white/85">নোটিফিকেশন অ্যালার্ম</p>
          <h3 id="alarm-popup-title" className="text-xl font-bold mt-1">
            {alarm.title}
          </h3>
          <p className="text-xs text-white/90 mt-1.5 font-mono-num">
            {formatDateTimeBn(alarm.datetime)}
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-center">
            <p className="text-sm text-slate-700 leading-relaxed">{alarm.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSnooze(alarm.id)}
              className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-amber-100 text-amber-900 text-sm font-semibold px-4 py-2.5 hover:bg-amber-200 transition-colors"
            >
              <Clock className="w-4 h-4" />
              ১০ মিনিট পর
            </button>
            <button
              type="button"
              onClick={() => onComplete(alarm.id)}
              className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold px-4 py-2.5 hover:bg-emerald-700 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              সম্পন্ন হয়েছে
            </button>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 text-slate-700 text-sm font-semibold px-4 py-2 hover:bg-slate-50 transition-colors"
          >
            <AlarmClock className="w-4 h-4" />
            আপাতত বন্ধ রাখুন
          </button>
        </div>
      </div>
    </div>
  );
};
