import React, { useEffect, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AlarmReminder } from '../types/finance';
import { addMinutesToLocalDateTime, formatDateTimeBn } from '../utils/formatters';
import { startFiredAlarmLoop, stopFiredAlarmLoop } from '../utils/audioAlarm';

interface ReAlarmUpdatePayload {
  title: string;
  description: string;
  datetime: string;
  soundEnabled: boolean;
}

interface AlarmNotificationModalProps {
  alarm: AlarmReminder | null;
  soundEnabled: boolean;
  onDismiss: () => void;
  onSnooze: (alarmId: string, minutes: number) => void;
  onReAlarmUpdate: (alarmId: string, updates: ReAlarmUpdatePayload) => void;
  onComplete: (alarmId: string) => void;
}

export const AlarmNotificationModal: React.FC<AlarmNotificationModalProps> = ({
  alarm,
  soundEnabled,
  onDismiss,
  onSnooze,
  onReAlarmUpdate,
  onComplete,
}) => {
  const [isMuted, setIsMuted] = useState(false);
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDatetime, setEditDatetime] = useState('');
  const [editSoundEnabled, setEditSoundEnabled] = useState(true);

  useEffect(() => {
    if (!alarm) {
      stopFiredAlarmLoop();
      return;
    }

    setIsMuted(false);
    setShowUpdateForm(false);
    setEditTitle(alarm.title);
    setEditDescription(alarm.description);
    setEditSoundEnabled(alarm.soundEnabled);

    const parsed = new Date(alarm.datetime).getTime();
    const defaultNext =
      Number.isNaN(parsed) || parsed <= Date.now()
        ? addMinutesToLocalDateTime(15)
        : alarm.datetime.slice(0, 16);
    setEditDatetime(defaultNext);
  }, [alarm]);

  useEffect(() => {
    if (!alarm) {
      stopFiredAlarmLoop();
      return;
    }

    const shouldRing = soundEnabled && alarm.soundEnabled && !isMuted;
    if (shouldRing) {
      const stopLoop = startFiredAlarmLoop();
      return () => {
        stopLoop();
      };
    } else {
      stopFiredAlarmLoop();
    }
  }, [alarm, soundEnabled, isMuted]);

  if (!alarm) return null;

  const themeGradient =
    alarm.category === 'creditor'
      ? 'from-amber-500 via-orange-600 to-rose-600'
      : alarm.category === 'debtor'
      ? 'from-indigo-600 via-blue-600 to-cyan-600'
      : 'from-violet-600 via-purple-600 to-fuchsia-600';

  const isCurrentlyRinging = soundEnabled && alarm.soundEnabled && !isMuted;

  const handleStopAndDismiss = () => {
    stopFiredAlarmLoop();
    onDismiss();
  };

  const handleQuickSnooze = (minutes: number) => {
    stopFiredAlarmLoop();
    onSnooze(alarm.id, minutes);
  };

  const handleSubmitUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim() || !editDatetime) return;
    stopFiredAlarmLoop();
    onReAlarmUpdate(alarm.id, {
      title: editTitle.trim(),
      description: editDescription.trim() || 'আপডেটকৃত রি-অ্যালার্ম',
      datetime: editDatetime,
      soundEnabled: editSoundEnabled,
    });
  };

  const handleCompleteClick = () => {
    stopFiredAlarmLoop();
    onComplete(alarm.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-popup-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 my-auto">
        {/* Header Banner */}
        <div className={`bg-gradient-to-br ${themeGradient} p-5 sm:p-6 text-white text-center relative`}>
          <button
            type="button"
            onClick={handleStopAndDismiss}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] absolute top-3 right-3 flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            aria-label={isCurrentlyRinging ? 'অ্যালার্ম সাউন্ড বন্ধ করুন' : 'অ্যালার্ম সাউন্ড চালু করুন'}
            className="min-h-[44px] px-3 absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-2xl bg-white/20 hover:bg-white/30 text-xs font-semibold transition-colors"
          >
            {isCurrentlyRinging ? (
              <>
                <Volume2 className="w-4 h-4" />
                <span>রিং হচ্ছে</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4" />
                <span>সাউন্ড বন্ধ</span>
              </>
            )}
          </button>

          <div className="w-16 h-16 rounded-3xl bg-white/20 flex items-center justify-center mx-auto mb-3 mt-4 sm:mt-2">
            <BellRing className="w-9 h-9" />
          </div>
          <p className="text-xs font-semibold text-white/90">ফায়ার্ড নোটিফিকেশন অ্যালার্ম</p>
          <h3 id="alarm-popup-title" className="text-xl font-bold mt-1 leading-snug">
            {alarm.title}
          </h3>
          <p className="text-xs text-white/90 mt-1.5 font-mono-num">
            {formatDateTimeBn(alarm.datetime)}
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center">
            <p className="text-sm text-slate-700 leading-relaxed">{alarm.description}</p>
          </div>

          {/* Quick Re-Alarm / Snooze Options */}
          <div>
            <p className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              দ্রুত রি-অ্যালার্ম (স্নুজ)
            </p>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: '+৫ মি.', minutes: 5 },
                { label: '+১৫ মি.', minutes: 15 },
                { label: '+১ ঘন্টা', minutes: 60 },
                { label: 'আগামীকাল', minutes: 1440 },
              ].map((opt) => (
                <button
                  key={opt.minutes}
                  type="button"
                  onClick={() => handleQuickSnooze(opt.minutes)}
                  className="min-h-[44px] rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-colors px-1.5"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Re-Alarm & Update Custom Time Panel */}
          <div className="rounded-2xl border border-violet-200 bg-violet-50/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowUpdateForm((prev) => !prev)}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-xs font-bold text-violet-900 hover:bg-violet-100/70 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-violet-700" />
                সময় ও তথ্য পরিবর্তন করে রি-অ্যালার্ম আপডেট
              </span>
              <span>{showUpdateForm ? 'বন্ধ' : 'খুলুন'}</span>
            </button>

            {showUpdateForm && (
              <form onSubmit={handleSubmitUpdate} className="p-4 pt-2 space-y-3 border-t border-violet-200/80 bg-white">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    নতুন তারিখ ও সময়
                  </label>
                  <div className="relative">
                    <input
                      type="datetime-local"
                      required
                      value={editDatetime}
                      onChange={(e) => setEditDatetime(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    শিরোনাম আপডেট
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    বিস্তারিত নোট
                  </label>
                  <input
                    type="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="নোট লিখুন"
                    className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={editSoundEnabled}
                    onChange={(e) => setEditSoundEnabled(e.target.checked)}
                    className="w-4 h-4 rounded text-violet-600 focus:ring-violet-500"
                  />
                  রি-অ্যালার্মে ফায়ার্ড সাউন্ড বাজবে
                </label>

                <button
                  type="submit"
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 text-white text-sm font-semibold px-4 py-2 hover:bg-violet-700 transition-colors"
                >
                  <CalendarClock className="w-4 h-4" />
                  রি-অ্যালার্ম আপডেট সেভ করুন
                </button>
              </form>
            )}
          </div>

          {/* Primary Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCompleteClick}
              className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold px-4 py-2.5 hover:bg-emerald-700 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              সম্পন্ন হয়েছে
            </button>
            <button
              type="button"
              onClick={handleStopAndDismiss}
              className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 text-slate-700 text-sm font-semibold px-4 py-2.5 hover:bg-slate-50 transition-colors"
            >
              <AlarmClock className="w-4 h-4" />
              সাউন্ড থামিয়ে বন্ধ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
