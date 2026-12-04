import React, { useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Plus,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AlarmReminder, BudgetSettings } from '../types/finance';
import { formatDateBn, formatDateTimeBn, getDeadlineStatus, getTodayISO } from '../utils/formatters';
import { requestBrowserNotificationPermission } from '../utils/audioAlarm';

interface AlarmsAndLimitsSectionProps {
  alarms: AlarmReminder[];
  settings: BudgetSettings;
  totalIncome: number;
  totalExpense: number;
  onUpdateSettings: (partial: Partial<BudgetSettings>) => void;
  onAddAlarm: (alarm: Omit<AlarmReminder, 'id' | 'isCompleted'>) => void;
  onToggleAlarmComplete: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onTriggerTestAlarm: () => void;
}

export const AlarmsAndLimitsSection: React.FC<AlarmsAndLimitsSectionProps> = ({
  alarms,
  settings,
  totalIncome,
  totalExpense,
  onUpdateSettings,
  onAddAlarm,
  onToggleAlarmComplete,
  onDeleteAlarm,
  onTriggerTestAlarm,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [datetime, setDatetime] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 5);
    const localIso = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    return localIso;
  });
  const [category, setCategory] = useState<AlarmReminder['category']>('custom');
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });

  const periodStatus = getDeadlineStatus(settings.periodEndDate);
  const remainingBudget = totalIncome - totalExpense;
  const daysSafe = Math.max(periodStatus.daysLeft, 1);
  const dailyLimit = remainingBudget > 0 ? Math.floor(remainingBudget / daysSafe) : 0;

  const handleCreateAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !datetime) return;
    onAddAlarm({
      title: title.trim(),
      description: description.trim() || 'নির্ধারিত সময়ে নোটিফিকেশন অ্যালার্ম',
      datetime,
      category,
      soundEnabled: settings.soundEnabled,
    });
    setTitle('');
    setDescription('');
  };

  const handleEnableBrowserNotifs = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
  };

  const sortedAlarms = [...alarms].sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return a.datetime.localeCompare(b.datetime);
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Blocker & Date Limitation Controls */}
        <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">ব্যয় ব্লকার ও সময়সীমা</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                আয়ের চেয়ে ব্যয় বেশি হলে পপআপের মাধ্যমে পারমিশন চাইবে
              </p>
            </div>
            <span className="w-10 h-10 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
          </div>

          {/* Blocker Toggle */}
          <div className="rounded-2xl bg-violet-50/70 border border-violet-200 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">কঠোর ব্যয় ব্লকার</p>
              <p className="text-xs text-slate-600 mt-0.5">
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
              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors shrink-0 ${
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
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2">
              <span>ব্লকার সীমা (মোট আয়ের কত %):</span>
              <span className="font-mono-num text-violet-700">{settings.blockerThresholdPercent}%</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[80, 90, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onUpdateSettings({ blockerThresholdPercent: pct })}
                  className={`min-h-[44px] rounded-xl text-xs font-bold font-mono-num border transition-colors ${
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
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-900">
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span className="text-sm font-bold">বাজেট কত তারিখ পর্যন্ত চলবে (লিমিটেশন)</span>
            </div>
            <input
              type="date"
              min={getTodayISO()}
              value={settings.periodEndDate}
              onChange={(e) => onUpdateSettings({ periodEndDate: e.target.value })}
              className="w-full min-h-[44px] rounded-xl bg-white border border-amber-300 px-3.5 py-2 text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-xs text-amber-900 leading-relaxed">
              টার্গেট তারিখ: <strong>{formatDateBn(settings.periodEndDate)}</strong> ·{' '}
              <strong>{periodStatus.label}</strong>
              <br />
              হাতে থাকা টাকা অনুযায়ী প্রতিদিন সর্বোচ্চ ব্যয় করা যাবে:{' '}
              <strong className="font-mono-num">৳ {dailyLimit.toLocaleString('en-IN')}</strong>
            </p>
          </div>

          {/* Sound & Browser Notification Controls */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl border text-xs font-semibold px-3 py-2 transition-colors ${
                settings.soundEnabled
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {settings.soundEnabled ? 'অ্যালার্ম সাউন্ড চালু' : 'সাউন্ড মিউট'}
            </button>

            <button
              type="button"
              onClick={onTriggerTestAlarm}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-violet-600 text-white text-xs font-semibold px-3 py-2 hover:bg-violet-700 transition-colors whitespace-nowrap"
            >
              <BellRing className="w-4 h-4" />
              টেস্ট অ্যালার্ম পপআপ
            </button>
          </div>

          {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={handleEnableBrowserNotifs}
              className="w-full min-h-[44px] rounded-2xl bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 hover:bg-slate-800 transition-colors"
            >
              ব্রাউজার নোটিফিকেশন পারমিশন চালু করুন
            </button>
          )}
        </section>

        {/* Alarm Scheduler & List */}
        <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">নোটিফিকেশন অ্যালার্ম সেটআপ</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                সময় হলে পপআপ নোটিফিকেশন ও অ্যালার্ম সাউন্ড বেজে উঠবে
              </p>
            </div>
            <span className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlarmClock className="w-5 h-5" />
            </span>
          </div>

          {/* Add Alarm Form */}
          <form onSubmit={handleCreateAlarm} className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="অ্যালার্মের শিরোনাম (যেমন: ঘর ভাড়া দেওয়া)"
                className="min-h-[44px] rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <input
                type="datetime-local"
                required
                value={datetime}
                onChange={(e) => setDatetime(e.target.value)}
                className="min-h-[44px] rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="বিস্তারিত নোট (ঐচ্ছিক)"
                className="sm:col-span-6 min-h-[44px] rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AlarmReminder['category'])}
                className="sm:col-span-3 min-h-[44px] rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              >
                <option value="custom">সাধারণ</option>
                <option value="creditor">পাওনাদার</option>
                <option value="debtor">দেনাদার</option>
                <option value="budget">বাজেট সীমা</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-3 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-white text-sm font-semibold px-4 py-2 hover:bg-violet-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                সেট করুন
              </button>
            </div>
          </form>

          {/* Alarm List */}
          <div className="space-y-2.5">
            {sortedAlarms.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center">
                <Bell className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                <p className="text-sm font-medium text-slate-600">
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
                return (
                  <div
                    key={alarm.id}
                    className={`rounded-2xl border p-4 flex items-center justify-between gap-3 transition-colors ${
                      alarm.isCompleted
                        ? 'bg-slate-50 border-slate-200 opacity-70'
                        : 'bg-white border-slate-200 hover:border-violet-300'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleAlarmComplete(alarm.id)}
                        aria-label="অ্যালার্ম সম্পন্ন চিহ্নিত করুন"
                        className={`min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                          alarm.isCompleted
                            ? 'bg-emerald-600 text-white'
                            : 'bg-violet-100 text-violet-700 hover:bg-violet-200'
                        }`}
                      >
                        {alarm.isCompleted ? <Check className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-bold truncate ${
                            alarm.isCompleted ? 'line-through text-slate-500' : 'text-slate-900'
                          }`}
                        >
                          {alarm.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {catLabel} · {formatDateTimeBn(alarm.datetime)}
                        </p>
                        {alarm.description && (
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">{alarm.description}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteAlarm(alarm.id)}
                      aria-label="অ্যালার্ম মুছুন"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
