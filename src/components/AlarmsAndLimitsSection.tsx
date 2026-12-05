import React, { useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AlarmReminder, BudgetSettings } from '../types/finance';
import {
  addMinutesToLocalDateTime,
  formatDateBn,
  formatDateTimeBn,
  getDeadlineStatus,
  getTodayISO,
  toLocalDateTimeInput,
} from '../utils/formatters';
import { playAlarmSound, requestBrowserNotificationPermission, unlockAlarmAudio } from '../utils/audioAlarm';
import { calculateDailySpendingLimit } from '../utils/budget';

interface AlarmsAndLimitsSectionProps {
  alarms: AlarmReminder[];
  settings: BudgetSettings;
  totalIncome: number;
  totalExpense: number;
  onUpdateSettings: (partial: Partial<BudgetSettings>) => void;
  onAddAlarm: (alarm: Omit<AlarmReminder, 'id' | 'isCompleted'>) => void;
  onUpdateAlarm: (
    id: string,
    updates: Partial<Omit<AlarmReminder, 'id'>> & { resetSchedule?: boolean }
  ) => void;
  onToggleAlarmComplete: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onTriggerTestAlarm: (alarm?: AlarmReminder) => void;
}

export const AlarmsAndLimitsSection: React.FC<AlarmsAndLimitsSectionProps> = ({
  alarms,
  settings,
  totalIncome,
  totalExpense,
  onUpdateSettings,
  onAddAlarm,
  onUpdateAlarm,
  onToggleAlarmComplete,
  onDeleteAlarm,
  onTriggerTestAlarm,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [datetime, setDatetime] = useState(() => addMinutesToLocalDateTime(5));
  const [category, setCategory] = useState<AlarmReminder['category']>('custom');
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });

  // Inline Re-Alarm / Update state
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDatetime, setEditDatetime] = useState('');
  const [editCategory, setEditCategory] = useState<AlarmReminder['category']>('custom');
  const [editSoundEnabled, setEditSoundEnabled] = useState(true);

  const periodStatus = getDeadlineStatus(settings.periodEndDate);
  const remainingBudget = totalIncome - totalExpense;
  const daysSafe = Math.max(periodStatus.daysLeft, 1);
  const dailyAutoLimit = calculateDailySpendingLimit(
    remainingBudget,
    settings.savingsTargetAmount,
    daysSafe,
    null
  );
  const dailyLimit = calculateDailySpendingLimit(
    remainingBudget,
    settings.savingsTargetAmount,
    daysSafe,
    settings.dailySpendingLimitOverride
  );

  const handleCreateAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !datetime) return;
    unlockAlarmAudio();
    onAddAlarm({
      title: title.trim(),
      description: description.trim() || 'নির্ধারিত সময়ে নোটিফিকেশন অ্যালার্ম',
      datetime,
      category,
      soundEnabled: settings.soundEnabled,
    });
    setTitle('');
    setDescription('');
    setDatetime(addMinutesToLocalDateTime(5));
  };

  const handleOpenEditAlarm = (alarm: AlarmReminder) => {
    setEditingAlarmId(alarm.id);
    setEditTitle(alarm.title);
    setEditDescription(alarm.description);
    const targetMs = new Date(alarm.datetime).getTime();
    setEditDatetime(
      Number.isNaN(targetMs) || targetMs <= Date.now()
        ? addMinutesToLocalDateTime(10)
        : alarm.datetime.slice(0, 16)
    );
    setEditCategory(alarm.category);
    setEditSoundEnabled(alarm.soundEnabled);
  };

  const handleSaveEditAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlarmId || !editTitle.trim() || !editDatetime) return;
    unlockAlarmAudio();
    onUpdateAlarm(editingAlarmId, {
      title: editTitle.trim(),
      description: editDescription.trim() || 'আপডেটকৃত রি-অ্যালার্ম',
      datetime: editDatetime,
      category: editCategory,
      soundEnabled: editSoundEnabled,
      isCompleted: false,
      resetSchedule: true,
    });
    setEditingAlarmId(null);
  };

  const handleEnableBrowserNotifs = async () => {
    unlockAlarmAudio();
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
  };

  const handleTestSoundOnly = () => {
    unlockAlarmAudio();
    if (!settings.soundEnabled) {
      onUpdateSettings({ soundEnabled: true });
    }
    playAlarmSound();
  };

  const sortedAlarms = [...alarms].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return a.datetime.localeCompare(b.datetime);
  });

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Blocker & Date Limitation Controls */}
        <section className="lg:col-span-5 min-w-0 rounded-3xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">ব্যয় ব্লকার ও সময়সীমা</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                আয়ের চেয়ে ব্যয় বেশি হলে পপআপের মাধ্যমে পারমিশন চাইবে
              </p>
            </div>
            <span className="w-10 h-10 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
          </div>

          {/* Blocker Toggle */}
          <div className="rounded-2xl bg-violet-50/70 border border-violet-200 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold text-slate-900">কঠোর ব্যয় ব্লকার</p>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                {settings.blockerEnabled
                  ? 'চালু আছে — সীমা অতিক্রম করলে পপআপ ব্লকার আসবে'
                  : 'বন্ধ আছে — কোনো বাধা ছাড়া ব্যয় যোগ হবে'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.blockerEnabled}
              onClick={() => onUpdateSettings({ blockerEnabled: !settings.blockerEnabled })}
              className={`min-h-[48px] px-4 rounded-xl text-sm font-bold transition-colors shrink-0 ${
                settings.blockerEnabled
                  ? 'bg-violet-600 text-white hover:bg-violet-700'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {settings.blockerEnabled ? 'চালু' : 'বন্ধ'}
            </button>
          </div>

          {/* Blocker Limit Percentage */}
          <div>
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-700 mb-2">
              <span>ব্লকার সীমা (মোট আয়ের কত %):</span>
              <span className="font-mono-num text-violet-700">{settings.blockerThresholdPercent}%</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[80, 90, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onUpdateSettings({ blockerThresholdPercent: pct })}
                  className={`min-h-[48px] rounded-xl text-sm font-bold font-mono-num border transition-colors ${
                    settings.blockerThresholdPercent === pct
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pct}% আয়
                </button>
              ))}
            </div>
          </div>

          {/* Date Limitation Picker */}
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-3 min-w-0">
            <div className="flex items-center gap-2 text-amber-900">
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span className="text-sm sm:text-base font-bold">বাজেট কত তারিখ পর্যন্ত চলবে (লিমিটেশন)</span>
            </div>
            <input
              type="date"
              min={getTodayISO()}
              value={settings.periodEndDate}
              onChange={(e) => onUpdateSettings({ periodEndDate: e.target.value })}
              className="w-full min-w-0 min-h-[48px] rounded-xl bg-white border border-amber-300 px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
              টার্গেট তারিখ: <strong>{formatDateBn(settings.periodEndDate)}</strong> ·{' '}
              <strong>{periodStatus.label}</strong>
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-emerald-950">দৈনিক খরচ ও সঞ্চয়</p>
                <p className="mt-0.5 text-xs sm:text-sm leading-relaxed text-emerald-800">
                  সঞ্চয়ের লক্ষ্য বাদ দিয়ে বাকি দিনগুলোর জন্য দৈনিক বাজেট হিসাব হবে।
                </p>
              </div>
              <span className="shrink-0 rounded-xl bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-emerald-800">
                {daysSafe} দিন বাকি
              </span>
            </div>

            <label className="block text-xs sm:text-sm font-semibold text-slate-700" htmlFor="savings-target">
              এই বাজেট মেয়াদে সঞ্চয়ের লক্ষ্য (৳)
            </label>
            <input
              id="savings-target"
              type="number"
              min="0"
              step="100"
              value={settings.savingsTargetAmount}
              onChange={(event) =>
                onUpdateSettings({ savingsTargetAmount: Math.max(0, Number(event.target.value) || 0) })
              }
              className="min-h-[48px] w-full min-w-0 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            <div className="grid grid-cols-[1fr_auto] items-end gap-2 min-w-0">
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs sm:text-sm font-semibold text-slate-700" htmlFor="daily-spending-limit">
                  দৈনিক খরচের সীমা (৳)
                </label>
                <input
                  id="daily-spending-limit"
                  type="number"
                  min="0"
                  step="10"
                  value={settings.dailySpendingLimitOverride ?? dailyAutoLimit}
                  onChange={(event) =>
                    onUpdateSettings({
                      dailySpendingLimitOverride: Math.max(0, Number(event.target.value) || 0),
                    })
                  }
                  className="min-h-[48px] w-full min-w-0 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ dailySpendingLimitOverride: null })}
                disabled={settings.dailySpendingLimitOverride === null}
                className="min-h-[48px] rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-default disabled:opacity-50"
              >
                Auto
              </button>
            </div>

            <div className="rounded-xl bg-white px-3.5 py-3 text-sm sm:text-base text-emerald-950">
              <span className="text-xs sm:text-sm font-medium text-slate-600">
                {settings.dailySpendingLimitOverride === null ? 'স্বয়ংক্রিয় পরামর্শ' : 'আপনার নির্ধারিত সীমা'}
              </span>
              <strong className="ml-2 font-mono-num">৳ {dailyLimit.toLocaleString('en-IN')}</strong>
              {settings.dailySpendingLimitOverride !== null && (
                <span className="ml-2 text-xs sm:text-sm text-slate-500">
                  অটো হিসাব ৳ {dailyAutoLimit.toLocaleString('en-IN')}
                </span>
              )}
            </div>
          </div>

          {/* Sound & Fired Alert Controls */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  unlockAlarmAudio();
                  onUpdateSettings({ soundEnabled: !settings.soundEnabled });
                }}
                className={`min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl border text-sm font-semibold px-3 py-2.5 transition-colors ${
                  settings.soundEnabled
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {settings.soundEnabled ? <Volume2 className="w-4 h-4 shrink-0" /> : <VolumeX className="w-4 h-4 shrink-0" />}
                {settings.soundEnabled ? 'ফায়ার্ড সাউন্ড চালু' : 'সাউন্ড মিউট'}
              </button>

              <button
                type="button"
                onClick={handleTestSoundOnly}
                className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-amber-100 text-amber-900 text-sm font-semibold px-4 py-2.5 hover:bg-amber-200 transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                সাউন্ড টেস্ট
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                unlockAlarmAudio();
                onTriggerTestAlarm();
              }}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-violet-600 text-white text-sm font-bold px-4 py-2.5 hover:bg-violet-700 transition-colors text-center leading-snug"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              <span>টেস্ট অ্যালার্ম পপআপ ও রি-অ্যালার্ম দেখুন</span>
            </button>
          </div>

          {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={handleEnableBrowserNotifs}
              className="w-full min-h-[48px] rounded-2xl bg-slate-900 text-white text-sm font-bold px-4 py-2.5 hover:bg-slate-800 transition-colors"
            >
              ব্রাউজার নোটিফিকেশন পারমিশন চালু করুন
            </button>
          )}
        </section>

        {/* Alarm Scheduler & List */}
        <section className="lg:col-span-7 min-w-0 rounded-3xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">নোটিফিকেশন অ্যালার্ম ও রি-অ্যালার্ম</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                সময় হলে ফায়ার্ড অ্যালার্ট সাউন্ড বাজবে এবং পপআপ থেকে রি-অ্যালার্ম আপডেট করা যাবে
              </p>
            </div>
            <span className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlarmClock className="w-5 h-5" />
            </span>
          </div>

          {/* Add Alarm Form */}
          <form onSubmit={handleCreateAlarm} className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 sm:p-4 space-y-3 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="অ্যালার্মের শিরোনাম (যেমন: ঘর ভাড়া দেওয়া)"
                className="w-full min-w-0 min-h-[48px] rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <input
                type="datetime-local"
                required
                value={datetime}
                onChange={(e) => setDatetime(e.target.value)}
                className="w-full min-w-0 min-h-[48px] rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="বিস্তারিত নোট (ঐচ্ছিক)"
                className="sm:col-span-6 w-full min-w-0 min-h-[48px] rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AlarmReminder['category'])}
                className="sm:col-span-3 w-full min-w-0 min-h-[48px] rounded-xl bg-white border border-slate-200 px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              >
                <option value="custom">সাধারণ</option>
                <option value="creditor">পাওনাদার</option>
                <option value="debtor">দেনাদার</option>
                <option value="budget">বাজেট সীমা</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-3 min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-white text-sm font-bold px-4 py-2 hover:bg-violet-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                সেট করুন
              </button>
            </div>
          </form>

          {/* Alarm List */}
          <div className="space-y-3">
            {sortedAlarms.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center">
                <Bell className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                <p className="text-sm sm:text-base font-medium text-slate-600">
                  কোনো অ্যালার্ম সেট করা নেই। উপরের ফর্ম থেকে নতুন অ্যালার্ম যোগ করুন।
                </p>
              </div>
            ) : (
              sortedAlarms.map((alarm) => {
                const catLabel =
                  alarm.category === 'creditor'
                    ? 'পাওনাদার'
                    : alarm.category === 'debtor'
                    ? 'দেনাদার'
                    : alarm.category === 'budget'
                    ? 'বাজেট'
                    : 'রিমাইন্ডার';

                const isSnoozedActive =
                  !alarm.isCompleted &&
                  alarm.snoozedUntil &&
                  new Date(alarm.snoozedUntil).getTime() > Date.now();
                const effectiveDisplayTime = isSnoozedActive && alarm.snoozedUntil
                  ? toLocalDateTimeInput(new Date(alarm.snoozedUntil))
                  : alarm.datetime;
                const isEditing = editingAlarmId === alarm.id;

                return (
                  <div
                    key={alarm.id}
                    className={`min-w-0 rounded-2xl border p-4 transition-colors ${
                      alarm.isCompleted
                        ? 'bg-slate-50 border-slate-200 opacity-80'
                        : 'bg-white border-slate-200 hover:border-violet-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleAlarmComplete(alarm.id)}
                          aria-label="অ্যালার্ম সম্পন্ন চিহ্নিত করুন"
                          className={`min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                            alarm.isCompleted
                              ? 'bg-emerald-600 text-white'
                              : isSnoozedActive
                              ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                              : 'bg-violet-100 text-violet-700 hover:bg-violet-200'
                          }`}
                        >
                          {alarm.isCompleted ? <Check className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-base font-bold truncate ${
                              alarm.isCompleted ? 'line-through text-slate-500' : 'text-slate-900'
                            }`}
                          >
                            {alarm.title}
                          </p>
                          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                            {catLabel} · {formatDateTimeBn(effectiveDisplayTime)}
                          </p>
                          {isSnoozedActive && (
                            <p className="text-xs sm:text-sm font-semibold text-amber-700 mt-0.5">
                              স্নুজ / রি-অ্যালার্ম সক্রিয়
                            </p>
                          )}
                          {!alarm.isCompleted && !isSnoozedActive && alarm.lastTriggeredAt && (
                            <p className="text-xs sm:text-sm font-semibold text-rose-600 mt-0.5">
                              ফায়ার্ড হয়েছে — চাইলে রি-অ্যালার্ম আপডেট করুন
                            </p>
                          )}
                          {alarm.description && (
                            <p className="text-xs sm:text-sm text-slate-600 mt-1 line-clamp-2">{alarm.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            unlockAlarmAudio();
                            onTriggerTestAlarm(alarm);
                          }}
                          title="অ্যালার্ম ফায়ার করুন"
                          aria-label="অ্যালার্ম ফায়ার করুন"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-amber-600 hover:bg-amber-50 transition-colors"
                        >
                          <BellRing className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingAlarmId(null) : handleOpenEditAlarm(alarm)
                          }
                          title="রি-অ্যালার্ম / আপডেট"
                          aria-label="রি-অ্যালার্ম আপডেট"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-violet-600 hover:bg-violet-50 transition-colors"
                        >
                          {isEditing ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAlarm(alarm.id)}
                          aria-label="অ্যালার্ম মুছুন"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Re-Alarm / Update Form */}
                    {isEditing && (
                      <form
                        onSubmit={handleSaveEditAlarm}
                        className="mt-3 pt-3 border-t border-slate-200 space-y-2.5 min-w-0"
                      >
                        <p className="text-xs sm:text-sm font-bold text-violet-800 flex items-center gap-1.5">
                          <RefreshCw className="w-3.5 h-3.5" />
                          রি-অ্যালার্ম ও সময় আপডেট করুন
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="শিরোনাম"
                            className="w-full min-w-0 min-h-[48px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                          />
                          <input
                            type="datetime-local"
                            required
                            value={editDatetime}
                            onChange={(e) => setEditDatetime(e.target.value)}
                            className="w-full min-w-0 min-h-[48px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <input
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            placeholder="নোট"
                            className="sm:col-span-6 w-full min-w-0 min-h-[48px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                          />
                          <select
                            value={editCategory}
                            onChange={(e) =>
                              setEditCategory(e.target.value as AlarmReminder['category'])
                            }
                            className="sm:col-span-3 w-full min-w-0 min-h-[48px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                          >
                            <option value="custom">সাধারণ</option>
                            <option value="creditor">পাওনাদার</option>
                            <option value="debtor">দেনাদার</option>
                            <option value="budget">বাজেট সীমা</option>
                          </select>
                          <button
                            type="submit"
                            className="sm:col-span-3 min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-white text-sm font-bold px-3 py-2 hover:bg-violet-700 transition-colors whitespace-nowrap"
                          >
                            <RefreshCw className="w-4 h-4" />
                            আপডেট সেভ
                          </button>
                        </div>
                        <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editSoundEnabled}
                            onChange={(e) => setEditSoundEnabled(e.target.checked)}
                            className="w-4 h-4 rounded text-violet-600"
                          />
                          অ্যালার্ম ফায়ার হলে সাউন্ড বাজবে
                        </label>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
