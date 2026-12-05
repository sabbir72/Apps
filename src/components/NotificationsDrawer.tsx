import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Info,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { AppNotificationItem } from '../types/finance';

interface NotificationsDrawerProps {
  isOpen: boolean;
  notifications: AppNotificationItem[];
  onClose: () => void;
  onNavigateTab: (tab: 'overview' | 'transactions' | 'parties' | 'alarms') => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  notifications,
  onClose,
  onNavigateTab,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="নোটিফিকেশন আপডেট"
    >
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 pb-safe">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-600 to-teal-600 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5" />
            <div>
              <h3 className="text-base font-bold">নোটিফিকেশন ও আপডেট</h3>
              <p className="text-xs text-emerald-50">
                সময়সীমা, অ্যালার্ম এবং বাজেট সতর্কতা
              </p>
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

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
          {notifications.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center mt-6">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-900">সব হিসাব ঠিক আছে</p>
              <p className="text-xs text-slate-500 mt-1">
                এই মুহূর্তে কোনো জরুরি সতর্কতা বা বকেয়া সময়সীমা নেই।
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const style =
                item.level === 'danger'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : item.level === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : item.level === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-950';

              const iconBadge =
                item.level === 'danger'
                  ? 'bg-rose-600 text-white'
                  : item.level === 'warning'
                  ? 'bg-amber-600 text-white'
                  : item.level === 'success'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 text-white';

              const Icon =
                item.category === 'blocker'
                  ? ShieldAlert
                  : item.category === 'deadline' || item.category === 'creditor' || item.category === 'debtor'
                  ? CalendarClock
                  : item.level === 'danger' || item.level === 'warning'
                  ? AlertTriangle
                  : Info;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-2 ${style}`}
                >
                  <div className="flex items-start gap-3">
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBadge}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{item.title}</p>
                      <p className="text-xs opacity-90 mt-0.5 leading-relaxed">{item.message}</p>
                      <p className="text-[11px] font-medium opacity-75 mt-1.5">{item.dateLabel}</p>
                    </div>
                  </div>
                  {item.actionTab && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateTab(item.actionTab!);
                        onClose();
                      }}
                      className="min-h-[44px] w-full flex items-center justify-between rounded-xl bg-white/80 hover:bg-white px-3.5 py-2 text-xs font-bold text-slate-900 transition-colors"
                    >
                      <span>বিস্তারিত দেখুন</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
