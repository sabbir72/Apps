import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ListChecks,
  PiggyBank,
  Plus,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { BudgetPlanItem, BudgetSettings, PartyRecord, Transaction } from '../types/finance';
import { formatCurrency, formatDateBn, getDeadlineStatus } from '../utils/formatters';
import { calculateDailySpendingLimit } from '../utils/budget';
import {
  computePeriodSummary,
  getPeriodRange,
  isDateInRange,
  type TimePeriod,
} from '../utils/periodFilter';
import { TimeframeBar } from './TimeframeBar';

interface OverviewSectionProps {
  transactions: Transaction[];
  parties: PartyRecord[];
  settings: BudgetSettings;
  budgetPlan: BudgetPlanItem[];
  period: TimePeriod;
  anchorDate: string;
  onChangePeriod: (period: TimePeriod) => void;
  onChangeAnchorDate: (dateISO: string) => void;
  onOpenAddTransaction: (type: 'income' | 'expense') => void;
  onOpenCalculator: () => void;
  onNavigateTab: (tab: 'overview' | 'budget' | 'transactions' | 'parties' | 'alarms') => void;
  onTriggerTestAlarm: () => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  transactions,
  parties,
  settings,
  budgetPlan,
  period,
  anchorDate,
  onChangePeriod,
  onChangeAnchorDate,
  onOpenAddTransaction,
  onOpenCalculator,
  onNavigateTab,
  onTriggerTestAlarm,
}) => {
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
  const [isCategoryExpanded, setIsCategoryExpanded] = useState(false);

  const activeSummary = useMemo(
    () => computePeriodSummary(transactions, parties, period, anchorDate),
    [transactions, parties, period, anchorDate]
  );

  const daySummary = useMemo(
    () => computePeriodSummary(transactions, parties, 'day', anchorDate),
    [transactions, parties, anchorDate]
  );
  const weekSummary = useMemo(
    () => computePeriodSummary(transactions, parties, 'week', anchorDate),
    [transactions, parties, anchorDate]
  );
  const monthSummary = useMemo(
    () => computePeriodSummary(transactions, parties, 'month', anchorDate),
    [transactions, parties, anchorDate]
  );
  const yearSummary = useMemo(
    () => computePeriodSummary(transactions, parties, 'year', anchorDate),
    [transactions, parties, anchorDate]
  );
  const allTimeSummary = useMemo(
    () => computePeriodSummary(transactions, parties, 'all', anchorDate),
    [transactions, parties, anchorDate]
  );

  const range = useMemo(() => getPeriodRange(period, anchorDate), [period, anchorDate]);

  const categoryBreakdown = useMemo(() => {
    const periodTxs =
      period === 'all'
        ? transactions
        : transactions.filter((t) => isDateInRange(t.date, range.startDate, range.endDate));

    const expenseMap = new Map<string, number>();
    const incomeMap = new Map<string, number>();

    periodTxs.forEach((tx) => {
      if (tx.type === 'expense') {
        expenseMap.set(tx.category, (expenseMap.get(tx.category) || 0) + tx.amount);
      } else {
        incomeMap.set(tx.category, (incomeMap.get(tx.category) || 0) + tx.amount);
      }
    });

    if (activeSummary.payable > 0) {
      expenseMap.set('পাওনাদার (বকেয়া)', (expenseMap.get('পাওনাদার (বকেয়া)') || 0) + activeSummary.payable);
    }

    const expenses = Array.from(expenseMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    const incomes = Array.from(incomeMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return { expenses, incomes };
  }, [transactions, period, range, activeSummary.payable]);

  const balance = activeSummary.balance;
  const isOverBudget =
    activeSummary.totalExpense > activeSummary.income &&
    (activeSummary.income > 0 || activeSummary.totalExpense > 0);
  const spendPercent =
    activeSummary.income > 0
      ? Math.round((activeSummary.totalExpense / activeSummary.income) * 100)
      : activeSummary.totalExpense > 0
      ? 100
      : 0;
  const clampedBarPercent = Math.min(spendPercent, 100);

  const periodStatus = getDeadlineStatus(settings.periodEndDate);
  const effectiveDaysLeft = Math.max(periodStatus.daysLeft, 1);
  const dailySafeBudget = calculateDailySpendingLimit(
    allTimeSummary.balance,
    settings.savingsTargetAmount,
    effectiveDaysLeft,
    settings.dailySpendingLimitOverride
  );

  const activeParties = parties
    .filter((p) => !p.isSettled && p.totalAmount > p.paidAmount)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const recentTransactions = useMemo(() => {
    const base =
      period === 'all'
        ? transactions
        : transactions.filter((t) => isDateInRange(t.date, range.startDate, range.endDate));
    return [...base]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);
  }, [transactions, period, range]);

  const isCompletelyEmpty = transactions.length === 0 && parties.length === 0;

  const summaryTiles: {
    id: TimePeriod;
    title: string;
    subtitle: string;
    summary: typeof daySummary;
    accentClass: string;
  }[] = [
    {
      id: 'day',
      title: 'দৈনিক হিসাব',
      subtitle: 'নির্বাচিত দিন',
      summary: daySummary,
      accentClass: 'bg-sky-50 border-sky-200 text-sky-950',
    },
    {
      id: 'week',
      title: 'সাপ্তাহিক হিসাব',
      subtitle: 'চলতি সপ্তাহ',
      summary: weekSummary,
      accentClass: 'bg-teal-50 border-teal-200 text-teal-950',
    },
    {
      id: 'month',
      title: 'মাসিক হিসাব',
      subtitle: 'চলতি মাস',
      summary: monthSummary,
      accentClass: 'bg-indigo-50 border-indigo-200 text-indigo-950',
    },
    {
      id: 'year',
      title: 'বাৎসরিক হিসাব',
      subtitle: 'চলতি বছর',
      summary: yearSummary,
      accentClass: 'bg-violet-50 border-violet-200 text-violet-950',
    },
    {
      id: 'all',
      title: 'সর্বমোট সামারি',
      subtitle: 'সব সময়ের হিসাব',
      summary: allTimeSummary,
      accentClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Period Selector Bar */}
      <TimeframeBar
        period={period}
        anchorDate={anchorDate}
        onChangePeriod={onChangePeriod}
        onChangeAnchorDate={onChangeAnchorDate}
      />

      {/* Main Hero Balance & 4 Metric Cards for Selected Timeframe */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div
          className={`lg:col-span-7 min-w-0 rounded-3xl p-5 sm:p-6 text-white shadow-lg transition-colors ${
            isOverBudget
              ? 'bg-gradient-to-br from-rose-600 via-red-600 to-orange-600 shadow-rose-900/15'
              : 'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 shadow-emerald-900/15'
          }`}
        >
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 sm:gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white/90">
                {activeSummary.label} · ব্যালেন্স (আয় - ব্যয় ও পাওনাদার)
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold font-mono-num tracking-tight break-words">
                {formatCurrency(balance)}
              </h2>
              <p className="mt-2 text-sm text-white/90 leading-relaxed">
                আয়ের {spendPercent}% ব্যয় ও পাওনাদারে যুক্ত
                {period !== 'all' && ` · সর্বমোট ব্যালেন্স: ${formatCurrency(allTimeSummary.balance)}`}
              </p>
            </div>
            <div className="shrink-0 flex flex-col items-end gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs sm:text-sm font-semibold backdrop-blur-sm">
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
            <div className="flex items-center justify-between text-xs sm:text-sm font-medium text-white/90 mb-2">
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
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-white/90 leading-relaxed">
              <span>
                {periodStatus.urgency === 'overdue'
                  ? 'বাজেট মেয়াদ শেষ হয়েছে'
                  : `মেয়াদ ${formatDateBn(settings.periodEndDate)} পর্যন্ত · দৈনিক সীমা ${formatCurrency(dailySafeBudget)}`}
              </span>
              {isOverBudget && (
                <span className="font-semibold text-amber-200">
                  আয়ের চেয়ে {formatCurrency(Math.abs(balance))} বেশি ব্যয় হয়েছে
                </span>
              )}
            </div>
          </div>

          {/* Quick Actions in Thumb Reach (2-col + full-width calc on mobile, 3-col on desktop) */}
          <div className="mt-5 sm:mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenAddTransaction('income')}
              className="min-h-[48px] flex items-center justify-center gap-1.5 rounded-2xl bg-white text-emerald-800 font-bold text-sm px-3 py-2.5 shadow-sm hover:bg-emerald-50 active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4 shrink-0" />
              আয় যোগ
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction('expense')}
              className="min-h-[48px] flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900/90 text-white font-bold text-sm px-3 py-2.5 shadow-sm hover:bg-slate-900 active:scale-[0.98] transition-all"
            >
              <TrendingDown className="w-4 h-4 shrink-0" />
              ব্যয় যোগ
            </button>
            <button
              type="button"
              onClick={onOpenCalculator}
              className="col-span-2 sm:col-span-1 min-h-[48px] flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 text-white font-bold text-sm px-3 py-2.5 hover:bg-white/25 active:scale-[0.98] transition-all"
            >
              <Calculator className="w-4 h-4 shrink-0" />
              ক্যালকুলেটর
            </button>
          </div>
        </div>

        {/* 4 Colorful Summary Cards for Selected Timeframe */}
        <div className="lg:col-span-5 min-w-0 grid grid-cols-2 gap-3 sm:gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="min-w-0 text-left rounded-3xl bg-emerald-50 border border-emerald-200/80 p-4 flex flex-col justify-between hover:bg-emerald-100/70 active:scale-[0.99] transition-all min-h-[124px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <TrendingUp className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-emerald-800">আয় খাতা</span>
            </div>
            <div className="mt-3 min-w-0">
              <p className="text-sm font-semibold text-emerald-900">মোট আয়</p>
              <p className="text-xl sm:text-2xl font-bold text-emerald-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(activeSummary.income)}
              </p>
              {period !== 'all' && (
                <p className="text-xs text-emerald-800 mt-1 truncate">
                  সর্বমোট {formatCurrency(allTimeSummary.income)}
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="min-w-0 text-left rounded-3xl bg-rose-50 border border-rose-200/80 p-4 flex flex-col justify-between hover:bg-rose-100/70 active:scale-[0.99] transition-all min-h-[124px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Wallet className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-rose-800">ব্যয় খাতা</span>
            </div>
            <div className="mt-3 min-w-0">
              <p className="text-sm font-semibold text-rose-900">ব্যয় (পাওনাদারসহ)</p>
              <p className="text-xl sm:text-2xl font-bold text-rose-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(activeSummary.totalExpense)}
              </p>
              <p className="text-xs text-rose-800 mt-1 truncate">
                নগদ {formatCurrency(activeSummary.cashExpense)} · পাওনাদার {formatCurrency(activeSummary.payable)}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('parties')}
            className="min-w-0 text-left rounded-3xl bg-amber-50 border border-amber-200/80 p-4 flex flex-col justify-between hover:bg-amber-100/70 active:scale-[0.99] transition-all min-h-[124px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-2xl bg-amber-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-amber-900">ব্যয়ে যুক্ত</span>
            </div>
            <div className="mt-3 min-w-0">
              <p className="text-sm font-semibold text-amber-950">পাওনাদার</p>
              <p className="text-xl sm:text-2xl font-bold text-amber-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(activeSummary.payable)}
              </p>
              {period !== 'all' && (
                <p className="text-xs text-amber-900 mt-1 truncate">
                  সর্বমোট {formatCurrency(allTimeSummary.payable)}
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('parties')}
            className="min-w-0 text-left rounded-3xl bg-indigo-50 border border-indigo-200/80 p-4 flex flex-col justify-between hover:bg-indigo-100/70 active:scale-[0.99] transition-all min-h-[124px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <ArrowDownLeft className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-indigo-800">পাবো</span>
            </div>
            <div className="mt-3 min-w-0">
              <p className="text-sm font-semibold text-indigo-950">দেনাদার</p>
              <p className="text-xl sm:text-2xl font-bold text-indigo-950 font-mono-num mt-0.5 truncate">
                {formatCurrency(activeSummary.receivable)}
              </p>
              {period !== 'all' && (
                <p className="text-xs text-indigo-800 mt-1 truncate">
                  সর্বমোট {formatCurrency(allTimeSummary.receivable)}
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('alarms')}
            className="col-span-2 grid min-h-[92px] grid-cols-[auto_1fr_auto] items-center gap-3.5 rounded-3xl border border-emerald-200 bg-emerald-50 p-4 text-left transition-all hover:bg-emerald-100/70 active:scale-[0.99] min-w-0"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm shrink-0">
              <PiggyBank className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs sm:text-sm font-semibold text-emerald-900">সঞ্চয়ের লক্ষ্য</span>
              <span className="mt-0.5 block truncate text-lg sm:text-xl font-bold text-emerald-950 font-mono-num">
                {formatCurrency(settings.savingsTargetAmount)}
              </span>
            </span>
            <span className="text-right shrink-0">
              <span className="block text-xs sm:text-sm font-semibold text-emerald-900">দৈনিক খরচ</span>
              <span className="mt-0.5 block text-lg sm:text-xl font-bold text-emerald-950 font-mono-num">
                {formatCurrency(dailySafeBudget)}
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* Empty State Onboarding Banner */}
      {isCompletelyEmpty && (
        <div className="rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-600 p-5 sm:p-6 text-white shadow-md">
          <div>
            <h3 className="text-lg font-bold">আপনার অনলাইন হিসাব খাতা প্রস্তুত</h3>
            <p className="text-sm text-emerald-50 mt-1 leading-relaxed">
              উপরের বাটন বা নিচের (+) বাটন থেকে নতুন আয়-ব্যয় যোগ করুন।
            </p>
          </div>
        </div>
      )}

      {/* Compact Shortcut Card to the Separate Expenses Breakdown Tab */}
      <button
        type="button"
        onClick={() => onNavigateTab('budget')}
        className="w-full min-h-[72px] rounded-3xl bg-white border border-slate-200 p-4 sm:px-6 flex items-center justify-between gap-3 text-left hover:border-emerald-300 hover:bg-emerald-50/40 active:scale-[0.99] transition-all"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-2xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <ListChecks className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              খরচের বিবরণ ও মাসিক বাজেট
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5 tabular-nums truncate">
              মোট {budgetPlan.length}টি খাত · পরিকল্পিত বাজেট{' '}
              <span className="font-mono-num font-bold text-slate-900">
                {formatCurrency(budgetPlan.reduce((sum, item) => sum + item.amount, 0))}
              </span>
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-xl bg-teal-50 border border-teal-200 px-3 py-2 text-xs sm:text-sm font-bold text-teal-800 whitespace-nowrap shrink-0">
          <span className="hidden sm:inline">ট্যাবে দেখুন</span>
          <span className="sm:hidden">খুলুন</span>
          <ChevronRight className="w-4 h-4" />
        </span>
      </button>

      {/* Collapsible Dashboard Total Summary Matrix: Day / Week / Month / Year / All-Time */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-6">
        <button
          type="button"
          onClick={() => setIsSummaryExpanded((prev) => !prev)}
          aria-expanded={isSummaryExpanded}
          className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left group"
        >
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              দৈনিক, সাপ্তাহিক, মাসিক, বাৎসরিক ও সর্বমোট সামারি
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              নিট অবস্থান (হাতে আছে + দেনাদার):{' '}
              <span className="font-mono-num font-bold text-emerald-700">
                {formatCurrency(allTimeSummary.balance + allTimeSummary.receivable)}
              </span>
              {!isSummaryExpanded && (
                <span className="ml-2 text-slate-400">· বিস্তারিত দেখতে চাপ দিন</span>
              )}
            </p>
          </div>

          <span className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-2xl bg-slate-100 group-hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold px-3.5 py-2 transition-colors whitespace-nowrap">
            <span className="hidden sm:inline">{isSummaryExpanded ? 'সংকুচিত করুন' : 'দেখুন'}</span>
            <span className="sm:hidden">{isSummaryExpanded ? 'লুকান' : 'দেখুন'}</span>
            {isSummaryExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {isSummaryExpanded && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            <p className="text-xs sm:text-sm text-slate-600">
              যেকোনো সময়ের কার্ডে চাপ দিলে উপরের হিসাব সেই অনুযায়ী ফিল্টার হবে
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {summaryTiles.map((tile) => {
                const isSelected = period === tile.id;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => onChangePeriod(tile.id)}
                    className={`text-left rounded-2xl border p-4 transition-all ${tile.accentClass} ${
                      isSelected ? 'ring-2 ring-slate-900 shadow-sm' : 'hover:brightness-95'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold">{tile.title}</span>
                      <span className="text-xs font-semibold opacity-80">{tile.summary.txCount}টি</span>
                    </div>
                    <p className="text-xs opacity-80 truncate mt-0.5">{tile.subtitle}</p>

                    <div className="mt-3 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="opacity-80">আয়:</span>
                        <span className="font-bold font-mono-num text-emerald-700">
                          + {formatCurrency(tile.summary.income)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="opacity-80">ব্যয়:</span>
                        <span className="font-bold font-mono-num text-rose-700">
                          - {formatCurrency(tile.summary.totalExpense)}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-black/10 flex items-center justify-between">
                        <span className="font-semibold">নিট:</span>
                        <span
                          className={`font-bold font-mono-num ${
                            tile.summary.balance < 0 ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {formatCurrency(tile.summary.balance)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Collapsible Category Breakdown for Selected Period */}
      {(categoryBreakdown.incomes.length > 0 || categoryBreakdown.expenses.length > 0) && (
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-6">
          <button
            type="button"
            onClick={() => setIsCategoryExpanded((prev) => !prev)}
            aria-expanded={isCategoryExpanded}
            className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left group"
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <BarChart3 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  ক্যাটাগরি অনুযায়ী সামারি ({activeSummary.label})
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  আয়ের খাত {categoryBreakdown.incomes.length}টি · ব্যয় ও পাওনাদার খাত{' '}
                  {categoryBreakdown.expenses.length}টি
                  {!isCategoryExpanded && (
                    <span className="ml-2 text-slate-400">· বিস্তারিত দেখতে চাপ দিন</span>
                  )}
                </p>
              </div>
            </div>

            <span className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-2xl bg-slate-100 group-hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold px-3.5 py-2 transition-colors whitespace-nowrap">
              <span className="hidden sm:inline">{isCategoryExpanded ? 'সংকুচিত করুন' : 'দেখুন'}</span>
              <span className="sm:hidden">{isCategoryExpanded ? 'লুকান' : 'দেখুন'}</span>
              {isCategoryExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {isCategoryExpanded && (
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Income Categories */}
              <div className="space-y-3">
                <p className="text-sm font-bold text-emerald-800">আয়ের উৎস</p>
                {categoryBreakdown.incomes.length === 0 ? (
                  <p className="text-sm text-slate-500">এই সময়ে কোনো আয় নেই</p>
                ) : (
                  categoryBreakdown.incomes.map((cat) => {
                    const pct =
                      activeSummary.income > 0
                        ? Math.round((cat.amount / activeSummary.income) * 100)
                        : 0;
                    return (
                      <div key={cat.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm font-medium gap-2">
                          <span className="text-slate-800 truncate">{cat.name}</span>
                          <span className="font-mono-num font-bold text-emerald-700 shrink-0">
                            {formatCurrency(cat.amount)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-emerald-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Expense Categories */}
              <div className="space-y-3">
                <p className="text-sm font-bold text-rose-800">ব্যয় ও পাওনাদার খাত</p>
                {categoryBreakdown.expenses.length === 0 ? (
                  <p className="text-sm text-slate-500">এই সময়ে কোনো ব্যয় নেই</p>
                ) : (
                  categoryBreakdown.expenses.map((cat) => {
                    const pct =
                      activeSummary.totalExpense > 0
                        ? Math.round((cat.amount / activeSummary.totalExpense) * 100)
                        : 0;
                    return (
                      <div key={cat.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm font-medium gap-2">
                          <span className="text-slate-800 truncate">{cat.name}</span>
                          <span className="font-mono-num font-bold text-rose-700 shrink-0">
                            {formatCurrency(cat.amount)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-rose-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-rose-600"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Split Content: Date Limitations & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* Date Limitations & Deadlines Panel */}
        <section className="lg:col-span-6 min-w-0 rounded-3xl bg-white border border-slate-200 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900">তারিখ লিমিটেশন ও অ্যালার্ম</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                কত তারিখ পর্যন্ত সময় বাকি আছে তা এখানে দেখুন
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerTestAlarm}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 px-3.5 py-2 text-xs sm:text-sm font-semibold hover:bg-violet-100 transition-colors shrink-0"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              অ্যালার্ম টেস্ট
            </button>
          </div>

          <div className="space-y-3">
            {/* Budget Period Limitation Row */}
            <div className="rounded-2xl bg-violet-50/70 border border-violet-200/80 p-4">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                    <CalendarClock className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] sm:text-base font-bold text-slate-900 truncate">
                      চলতি বাজেটের শেষ তারিখ
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {formatDateBn(settings.periodEndDate)} পর্যন্ত · {periodStatus.label}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('alarms')}
                  className="min-h-[44px] px-3 text-sm font-semibold text-violet-700 hover:underline whitespace-nowrap shrink-0"
                >
                  পরিবর্তন
                </button>
              </div>
            </div>

            {activeParties.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5 text-center">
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
                    className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-3 transition-colors hover:brightness-95 min-h-[68px] ${urgencyColor}`}
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] sm:text-base font-bold text-slate-900 truncate">
                        {party.name}
                      </p>
                      <p className="text-xs sm:text-sm mt-0.5 text-slate-600 truncate">
                        {isCreditor ? 'পাওনাদার (ব্যয়ে যুক্ত)' : 'দেনাদার (পাবো)'} · {formatDateBn(party.dueDate)} ·{' '}
                        <span className="font-semibold">{status.shortLabel}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-bold font-mono-num text-slate-900">
                        {formatCurrency(remaining)}
                      </p>
                      <p className="text-xs font-medium mt-0.5">
                        {party.alarmEnabled ? 'অ্যালার্ম চালু' : 'অ্যালার্ম বন্ধ'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Recent Transactions Panel for Active Period */}
        <section className="lg:col-span-6 min-w-0 rounded-3xl bg-white border border-slate-200 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900">সাম্প্রতিক আয় ও ব্যয়</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {activeSummary.label}-এর সর্বশেষ লেনদেন
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="min-h-[44px] px-3 text-sm font-semibold text-emerald-700 hover:underline whitespace-nowrap shrink-0"
            >
              সব দেখুন
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-6 text-center">
              <p className="text-sm font-medium text-slate-600">
                এই সময়ে কোনো আয় বা ব্যয় যোগ করা হয়নি
              </p>
              <button
                type="button"
                onClick={() => onOpenAddTransaction('income')}
                className="mt-3 min-h-[48px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white text-sm font-bold px-4 py-2.5 hover:bg-emerald-700"
              >
                <Plus className="w-4 h-4" />
                নতুন আয় যোগ করুন
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <div
                    key={tx.id}
                    className="py-3.5 flex items-center justify-between gap-3 min-h-[64px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {isIncome ? (
                          <TrendingUp className="w-5 h-5" />
                        ) : (
                          <TrendingDown className="w-5 h-5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[15px] sm:text-base font-semibold text-slate-900 truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-500 truncate mt-0.5">
                          {tx.category} · {formatDateBn(tx.date)}
                          {tx.isOverBudgetOverride ? ' · ব্লকার পারমিশনসহ' : ''}
                        </p>
                      </div>
                    </div>
                    <p
                      className={`text-base font-bold font-mono-num shrink-0 ${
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
