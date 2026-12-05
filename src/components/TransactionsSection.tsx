import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Calculator,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { PartyRecord, Transaction } from '../types/finance';
import { formatCurrency, formatDateBn, getDeadlineStatus } from '../utils/formatters';
import {
  computePeriodSummary,
  getPartyEffectiveDate,
  getPeriodRange,
  isDateInRange,
  type TimePeriod,
} from '../utils/periodFilter';
import { TimeframeBar } from './TimeframeBar';

interface TransactionsSectionProps {
  transactions: Transaction[];
  parties: PartyRecord[];
  period: TimePeriod;
  anchorDate: string;
  onChangePeriod: (period: TimePeriod) => void;
  onChangeAnchorDate: (dateISO: string) => void;
  onOpenAddTransaction: (type: 'income' | 'expense') => void;
  onDeleteTransaction: (id: string) => void;
  onOpenPersonLedger: (party: PartyRecord) => void;
  onOpenCalculator: () => void;
}

export const TransactionsSection: React.FC<TransactionsSectionProps> = ({
  transactions,
  parties,
  period,
  anchorDate,
  onChangePeriod,
  onChangeAnchorDate,
  onOpenAddTransaction,
  onDeleteTransaction,
  onOpenPersonLedger,
  onOpenCalculator,
}) => {
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [query, setQuery] = useState('');

  const range = useMemo(() => getPeriodRange(period, anchorDate), [period, anchorDate]);
  const summary = useMemo(
    () => computePeriodSummary(transactions, parties, period, anchorDate),
    [transactions, parties, period, anchorDate]
  );

  const activeCreditors = useMemo(() => {
    if (filter === 'income') return [];
    const q = query.trim().toLowerCase();
    return parties
      .filter((p) => p.partyType === 'creditor' && !p.isSettled && p.totalAmount > p.paidAmount)
      .filter((p) =>
        period === 'all' ? true : isDateInRange(getPartyEffectiveDate(p), range.startDate, range.endDate)
      )
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.note && p.note.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [parties, filter, query, period, range]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
      .filter((tx) =>
        period === 'all' ? true : isDateInRange(tx.date, range.startDate, range.endDate)
      )
      .filter((tx) => {
        if (filter !== 'all' && tx.type !== filter) return false;
        if (!q) return true;
        return (
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          (tx.note && tx.note.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, filter, query, period, range]);

  return (
    <div className="space-y-5">
      {/* Period Selector */}
      <TimeframeBar
        period={period}
        anchorDate={anchorDate}
        onChangePeriod={onChangePeriod}
        onChangeAnchorDate={onChangeAnchorDate}
      />

      {/* Top Action & Calculation Strip */}
      <div className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-6 min-w-0">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-emerald-700">আয় ({summary.label})</p>
            <p className="text-xl font-bold font-mono-num text-emerald-800 mt-0.5 truncate">
              {formatCurrency(summary.income)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-rose-700">ব্যয় (পাওনাদারসহ)</p>
            <p className="text-xl font-bold font-mono-num text-rose-700 mt-0.5 truncate">
              {formatCurrency(summary.totalExpense)}
            </p>
            <p className="text-xs text-slate-600 mt-1 truncate">
              নগদ {formatCurrency(summary.cashExpense)} + পাওনাদার {formatCurrency(summary.payable)}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 pt-2.5 border-t border-slate-100 sm:pt-0 sm:border-t-0 flex items-center justify-between sm:block min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-slate-600">নিট ব্যালেন্স</p>
            <p
              className={`text-xl font-bold font-mono-num ${
                summary.balance < 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatCurrency(summary.balance)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenAddTransaction('income')}
            className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 text-white text-sm font-bold px-4 py-2.5 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            নতুন আয়
          </button>
          <button
            type="button"
            onClick={() => onOpenAddTransaction('expense')}
            className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-rose-600 text-white text-sm font-bold px-4 py-2.5 hover:bg-rose-700 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <TrendingDown className="w-4 h-4 shrink-0" />
            নতুন ব্যয়
          </button>
          <button
            type="button"
            onClick={onOpenCalculator}
            className="col-span-2 sm:col-span-1 min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-sm font-bold px-4 py-2.5 hover:bg-indigo-100 transition-colors whitespace-nowrap"
          >
            <Calculator className="w-4 h-4 shrink-0" />
            ক্যালকুলেটর
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-2xl w-full sm:w-auto overflow-x-auto no-scrollbar min-w-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সব হিসাব ({filtered.length + activeCreditors.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('income')}
            className={`min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              filter === 'income'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            আয়
          </button>
          <button
            type="button"
            onClick={() => setFilter('expense')}
            className={`min-h-[44px] flex-1 sm:flex-initial px-3.5 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              filter === 'expense'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ব্যয় ও পাওনাদার
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-xs min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="বিবরণ বা ক্যাটাগরি খুঁজুন..."
            className="w-full min-h-[48px] pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Creditors Included in Expense Section */}
      {activeCreditors.length > 0 && (
        <div className="rounded-3xl bg-amber-50/70 border border-amber-200 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-amber-200/80 flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-amber-950">
              পাওনাদার (ব্যয় সেকশনে অন্তর্ভুক্ত · {activeCreditors.length} জন)
            </p>
            <span className="text-sm font-bold font-mono-num text-rose-700 shrink-0">
              - {formatCurrency(summary.payable)}
            </span>
          </div>
          <div className="divide-y divide-amber-200/60">
            {activeCreditors.map((party) => {
              const remaining = Math.max(0, party.totalAmount - party.paidAmount);
              const status = getDeadlineStatus(party.dueDate);
              return (
                <div
                  key={`exp-cred-${party.id}`}
                  className="p-4 flex items-center justify-between gap-3 min-h-[68px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[15px] sm:text-base font-bold text-slate-900 truncate">
                        {party.name}
                      </p>
                      <p className="text-xs sm:text-sm text-amber-900/85 truncate mt-0.5">
                        পাওনাদার ব্যয় · শেষ তারিখ {formatDateBn(party.dueDate)} · {status.shortLabel}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-base font-bold font-mono-num text-rose-700">
                      - {formatCurrency(remaining)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenPersonLedger(party)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 px-3.5 py-2 text-sm font-semibold text-slate-900 hover:bg-amber-100 transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      খাতা
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Transactions List */}
      <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm sm:text-base font-medium text-slate-600">
              {activeCreditors.length > 0
                ? 'এই সময়ে নগদ আয়-ব্যয়ের কোনো এন্ট্রি নেই (উপরে পাওনাদার ব্যয় দেখানো হয়েছে)।'
                : 'এই সময়ে কোনো লেনদেন পাওয়া যায়নি। নতুন আয় বা ব্যয় যোগ করুন।'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const isIncome = tx.type === 'income';
              return (
                <div
                  key={tx.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors min-h-[68px]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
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
                      <div className="flex items-center gap-1.5">
                        <p className="text-[15px] sm:text-base font-semibold text-slate-900 truncate">
                          {tx.title}
                        </p>
                        {tx.isOverBudgetOverride && (
                          <span
                            title="আয়ের বেশি ব্যয়ের পারমিশন দিয়ে সংরক্ষিত"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            ওভাররাইড
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-500 truncate mt-0.5">
                        {tx.category} · {formatDateBn(tx.date)}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <p
                      className={`text-base font-bold font-mono-num ${
                        isIncome ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      aria-label="হিসাব মুছুন"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
