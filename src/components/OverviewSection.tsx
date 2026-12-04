import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Database,
  Plus,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { BudgetSettings, PartyRecord, Transaction } from '../types/finance';
import { formatCurrency, formatDateBn, getDeadlineStatus } from '../utils/formatters';

interface OverviewSectionProps {
  transactions: Transaction[];
  parties: PartyRecord[];
  settings: BudgetSettings;
  totalIncome: number;
  totalExpense: number;
  totalPayable: number;
  totalReceivable: number;
  onOpenAddTransaction: (type: 'income' | 'expense') => void;
  onOpenCalculator: () => void;
  onNavigateTab: (tab: 'overview' | 'transactions' | 'parties' | 'alarms') => void;
  onLoadSampleData: () => void;
  onTriggerTestAlarm: () => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  transactions,
  parties,
  settings,
  totalIncome,
  totalExpense,
  totalPayable,
  totalReceivable,
  onOpenAddTransaction,
  onOpenCalculator,
  onNavigateTab,
  onLoadSampleData,
  onTriggerTestAlarm,
}) => {
  const balance = totalIncome - totalExpense;
  const isOverBudget = totalExpense > totalIncome && (totalIncome > 0 || totalExpense > 0);
  const spendPercent = totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 100) : totalExpense > 0 ? 100 : 0;
  const clampedBarPercent = Math.min(spendPercent, 100);

  const periodStatus = getDeadlineStatus(settings.periodEndDate);
  const effectiveDaysLeft = Math.max(periodStatus.daysLeft, 1);
  const dailySafeBudget = balance > 0 ? Math.floor(balance / effectiveDaysLeft) : 0;

  const activeParties = parties
    .filter((p) => !p.isSettled && p.totalAmount > p.paidAmount)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const recentTransactions = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const isCompletelyEmpty = transactions.length === 0 && parties.length === 0;

  return (
    <div className="space-y-6">
      {/* Main Hero Balance & Budget Limitation Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          className={`lg:col-span-7 rounded-3xl p-6 text-white shadow-lg transition-colors ${
            isOverBudget
              ? 'bg-gradient-to-br from-rose-600 via-red-600 to-orange-600 shadow-rose-900/15'
              : 'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 shadow-emerald-900/15'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white/85">
                অবশিষ্ট ব্যালেন্স (মোট আয় - মোট ব্যয়)
              </p>
              <h2 className="mt-1.5 text-3xl sm:text-4xl font-bold font-mono-num tracking-tight">
                {formatCurrency(balance)}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-white/90">
                আয়ের {spendPercent}% ব্যয় হয়েছে · সময়সীমা {formatDateBn(settings.periodEndDate)} পর্যন্ত
              </p>
            </div>
            <div className="shrink-0 flex flex-col items-end gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur-sm">
                {settings.blockerEnabled ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    ব্লকার সক্রিয়
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    ব্লকার বন্ধ
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Income vs Expense Progress Bar */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs font-medium text-white/90 mb-2">
              <span>ব্যয়ের অগ্রগতি ({spendPercent}%)</span>
              <span>ব্লকার সীমা: {settings.blockerThresholdPercent}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-black/20 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverBudget ? 'bg-amber-300' : spendPercent >= 85 ? 'bg-amber-300' : 'bg-white'
                }`}
                style={{ width: `${clampedBarPercent}%` }}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
              <span>
                {periodStatus.urgency === 'overdue'
                  ? 'বাজেট মেয়াদ শেষ হয়েছে'
                  : `${periodStatus.label} · দৈনিক সীমা ${formatCurrency(dailySafeBudget)}`}
              </span>
              {isOverBudget && (
                <span className="font-semibold text-amber-200">
                  আয়ের চেয়ে {formatCurrency(Math.abs(balance))} বেশি ব্যয় হয়েছে
                </span>
              )}
            </div>
          </div>

          {/* Quick Actions in Thumb Reach */}
          <div className="mt-6 grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenAddTransaction('income')}
              className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-white text-emerald-800 font-semibold text-xs sm:text-sm px-3 py-2.5 shadow-sm hover:bg-emerald-50 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              আয় যোগ
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction('expense')}
              className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900/90 text-white font-semibold text-xs sm:text-sm px-3 py-2.5 shadow-sm hover:bg-slate-900 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <TrendingDown className="w-4 h-4 shrink-0" />
              ব্যয় যোগ
            </button>
            <button
              type="button"
              onClick={onOpenCalculator}
              className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 text-white font-semibold text-xs sm:text-sm px-3 py-2.5 hover:bg-white/25 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Calculator className="w-4 h-4 shrink-0" />
              ক্যালকুলেটর
            </button>
          </div>
        </div>

        {/* 4 Colorful Summary Cards */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="text-left rounded-3xl bg-emerald-50 border border-emerald-200/80 p-4 flex flex-col justify-between hover:bg-emerald-100/70 transition-colors min-h-[120px]"
          >
            <div className="flex items-center justify-between">
              <span className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <TrendingUp className="w-5 h-5" />
              </span>
              <span className="text-xs font-medium text-emerald-700">আয় খাতা</span>
            </div>
            <div className="mt-3">
              <p className="text-xs font-medium text-emerald-800">মোট আয়</p>
              <p className="text-xl sm:text-2xl font-bold text-emerald-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(totalIncome)}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="text-left rounded-3xl bg-rose-50 border border-rose-200/80 p-4 flex flex-col justify-between hover:bg-rose-100/70 transition-colors min-h-[120px]"
          >
            <div className="flex items-center justify-between">
              <span className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-sm">
                <Wallet className="w-5 h-5" />
              </span>
              <span className="text-xs font-medium text-rose-700">ব্যয় খাতা</span>
            </div>
            <div className="mt-3">
              <p className="text-xs font-medium text-rose-800">মোট ব্যয়</p>
              <p className="text-xl sm:text-2xl font-bold text-rose-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(totalExpense)}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('parties')}
            className="text-left rounded-3xl bg-amber-50 border border-amber-200/80 p-4 flex flex-col justify-between hover:bg-amber-100/70 transition-colors min-h-[120px]"
          >
            <div className="flex items-center justify-between">
              <span className="w-10 h-10 rounded-2xl bg-amber-600 text-white flex items-center justify-center shadow-sm">
                <ArrowUpRight className="w-5 h-5" />
              </span>
              <span className="text-xs font-medium text-amber-800">দিতে হবে</span>
            </div>
            <div className="mt-3">
              <p className="text-xs font-medium text-amber-900">মোট পাওনাদার</p>
              <p className="text-xl sm:text-2xl font-bold text-amber-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(totalPayable)}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('parties')}
            className="text-left rounded-3xl bg-indigo-50 border border-indigo-200/80 p-4 flex flex-col justify-between hover:bg-indigo-100/70 transition-colors min-h-[120px]"
          >
            <div className="flex items-center justify-between">
              <span className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                <ArrowDownLeft className="w-5 h-5" />
              </span>
              <span className="text-xs font-medium text-indigo-700">পাবো</span>
            </div>
            <div className="mt-3">
              <p className="text-xs font-medium text-indigo-900">মোট দেনাদার</p>
              <p className="text-xl sm:text-2xl font-bold text-indigo-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(totalReceivable)}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Empty State Onboarding Banner (only when no entries exist) */}
      {isCompletelyEmpty && (
        <div className="rounded-3xl bg-gradient-to-r from-violet-600 to-indigo-600 p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
          <div>
            <h3 className="text-lg font-bold">আপনার অনলাইন হিসাব খাতা প্রস্তুত</h3>
            <p className="text-sm text-violet-100 mt-1">
              উপরের বাটন থেকে নতুন আয়-ব্যয় যোগ করুন, অথবা দ্রুত পরীক্ষা করতে নমুনা হিসাব লোড করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSampleData}
            className="min-h-[44px] shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-white text-indigo-700 font-semibold text-sm px-5 py-2.5 hover:bg-indigo-50 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            নমুনা হিসাব লোড করুন
          </button>
        </div>
      )}

      {/* Split Content: Date Limitations & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Date Limitations & Deadlines Panel */}
        <section className="lg:col-span-6 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">তারিখ লিমিটেশন ও অ্যালার্ম</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                কত তারিখ পর্যন্ত সময় বাকি আছে তা এখানে দেখুন
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerTestAlarm}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 px-3.5 py-2 text-xs font-semibold hover:bg-violet-100 transition-colors whitespace-nowrap shrink-0"
            >
              <BellRing className="w-4 h-4" />
              অ্যালার্ম টেস্ট
            </button>
          </div>

          <div className="space-y-3">
            {/* Budget Period Limitation Row */}
            <div className="rounded-2xl bg-violet-50/70 border border-violet-200/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                    <CalendarClock className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      চলতি বাজেটের শেষ তারিখ
                    </p>
                    <p className="text-xs text-slate-600">
                      {formatDateBn(settings.periodEndDate)} পর্যন্ত · {periodStatus.label}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('alarms')}
                  className="min-h-[44px] px-3 text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap shrink-0"
                >
                  পরিবর্তন
                </button>
              </div>
            </div>

            {activeParties.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                <p className="text-sm font-medium text-slate-700">
                  কোনো বকেয়া পাওনাদার বা দেনাদারের তারিখ বাকি নেই
                </p>
              </div>
            ) : (
              activeParties.slice(0, 4).map((party) => {
                const remaining = party.totalAmount - party.paidAmount;
                const status = getDeadlineStatus(party.dueDate);
                const isCreditor = party.partyType === 'creditor';
                const urgencyColor =
                  status.urgency === 'overdue'
                    ? 'text-rose-700 bg-rose-50 border-rose-200'
                    : status.urgency === 'today'
                    ? 'text-orange-800 bg-orange-50 border-orange-200'
                    : status.urgency === 'soon'
                    ? 'text-amber-800 bg-amber-50 border-amber-200'
                    : 'text-slate-700 bg-slate-50 border-slate-200';

                return (
                  <button
                    key={party.id}
                    type="button"
                    onClick={() => onNavigateTab('parties')}
                    className={`w-full text-left rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-colors hover:brightness-95 min-h-[60px] ${urgencyColor}`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {party.name}
                      </p>
                      <p className="text-xs mt-0.5 text-slate-600 truncate">
                        {isCreditor ? 'পাওনাদার (দিতে হবে)' : 'দেনাদার (পাবো)'} · {formatDateBn(party.dueDate)} ·{' '}
                        <span className="font-semibold">{status.shortLabel}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono-num text-slate-900">
                        {formatCurrency(remaining)}
                      </p>
                      <p className="text-[11px] font-medium">
                        {party.alarmEnabled ? 'অ্যালার্ম চালু' : 'অ্যালার্ম বন্ধ'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Recent Transactions Panel */}
        <section className="lg:col-span-6 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">সাম্প্রতিক আয় ও ব্যয়</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                সর্বশেষ হিসাবের তালিকা ও ক্যালকুলেশন
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="min-h-[44px] px-3 text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap shrink-0"
            >
              সব দেখুন
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center">
              <p className="text-sm font-medium text-slate-600">
                এখনো কোনো আয় বা ব্যয় যোগ করা হয়নি
              </p>
              <button
                type="button"
                onClick={() => onOpenAddTransaction('income')}
                className="mt-3 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold px-4 py-2 hover:bg-emerald-700"
              >
                <Plus className="w-4 h-4" />
                প্রথম আয় যোগ করুন
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-3 min-h-[58px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {isIncome ? (
                          <TrendingUp className="w-4 h-4" />
                        ) : (
                          <TrendingDown className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {tx.category} · {formatDateBn(tx.date)}
                          {tx.isOverBudgetOverride ? ' · ব্লকার পারমিশনসহ' : ''}
                        </p>
                      </div>
                    </div>
                    <p
                      className={`text-sm font-bold font-mono-num shrink-0 ${
                        isIncome ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
