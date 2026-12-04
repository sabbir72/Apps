import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { Transaction } from '../types/finance';
import { formatCurrency, formatDateBn } from '../utils/formatters';

interface TransactionsSectionProps {
  transactions: Transaction[];
  totalIncome: number;
  totalExpense: number;
  onOpenAddTransaction: (type: 'income' | 'expense') => void;
  onDeleteTransaction: (id: string) => void;
  onOpenCalculator: () => void;
}

export const TransactionsSection: React.FC<TransactionsSectionProps> = ({
  transactions,
  totalIncome,
  totalExpense,
  onOpenAddTransaction,
  onDeleteTransaction,
  onOpenCalculator,
}) => {
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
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
  }, [transactions, filter, query]);

  const balance = totalIncome - totalExpense;

  return (
    <div className="space-y-5">
      {/* Top Action & Calculation Strip */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="grid grid-cols-3 gap-3 sm:gap-6">
          <div>
            <p className="text-xs font-medium text-emerald-700">মোট আয়</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-emerald-800">
              {formatCurrency(totalIncome)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-rose-700">মোট ব্যয়</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-rose-700">
              {formatCurrency(totalExpense)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-600">হাতে আছে</p>
            <p
              className={`text-lg sm:text-xl font-bold font-mono-num ${
                balance < 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatCurrency(balance)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenAddTransaction('income')}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            নতুন আয়
          </button>
          <button
            type="button"
            onClick={() => onOpenAddTransaction('expense')}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-rose-600 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 hover:bg-rose-700 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <TrendingDown className="w-4 h-4" />
            নতুন ব্যয়
          </button>
          <button
            type="button"
            onClick={onOpenCalculator}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold px-3.5 py-2.5 hover:bg-indigo-100 transition-colors whitespace-nowrap"
          >
            <Calculator className="w-4 h-4" />
            ক্যালকুলেটর
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-2xl self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সব হিসাব ({transactions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('income')}
            className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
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
            className={`min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
              filter === 'expense'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ব্যয়
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="বিবরণ বা ক্যাটাগরি খুঁজুন..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Transactions List */}
      <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-600">
              কোনো লেনদেন পাওয়া যায়নি। নতুন আয় বা ব্যয় যোগ করুন।
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const isIncome = tx.type === 'income';
              return (
                <div
                  key={tx.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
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
                        <p className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                          {tx.title}
                        </p>
                        {tx.isOverBudgetOverride && (
                          <span
                            title="আয়ের বেশি ব্যয়ের পারমিশন দিয়ে সংরক্ষিত"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            ওভাররাইড
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {tx.category} · {formatDateBn(tx.date)}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <p
                      className={`text-sm sm:text-base font-bold font-mono-num ${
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
