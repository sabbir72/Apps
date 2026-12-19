import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  List,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { BudgetPlanGroup, BudgetPlanItem, Transaction } from '../types/finance';
import { formatCurrency } from '../utils/formatters';
import { getPeriodRange, isDateInRange } from '../utils/periodFilter';
import { BUDGET_GROUP_META, DEFAULT_BUDGET_PLAN } from '../utils/budgetPlan';

interface BudgetPlanSectionProps {
  items: BudgetPlanItem[];
  transactions: Transaction[];
  anchorDate: string;
  onUpdateItems: (items: BudgetPlanItem[]) => void;
  onRecordExpense: (item: BudgetPlanItem) => void;
  onRequestDeleteItem: (item: BudgetPlanItem) => void;
  onRequestResetDefaults: () => void;
  onOpenDedicatedTab?: () => void;
  defaultViewMode?: 'table' | 'detail';
}

type PlanFilter = 'all' | 'fixed' | 'daily' | 'savings';
type TrackingScope = 'month' | 'all';

const GROUP_ORDER: BudgetPlanGroup[] = ['essential', 'debt', 'daily', 'savings', 'lifestyle'];

function normalizeMatchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchExpenseToBudgetItem(
  tx: Transaction,
  items: BudgetPlanItem[]
): string | null {
  const txCategory = normalizeMatchText(tx.category);
  const txTitle = normalizeMatchText(tx.title);

  // Pass 1: exact category match
  for (const item of items) {
    if (txCategory && txCategory === normalizeMatchText(item.title)) {
      return item.id;
    }
  }
  // Pass 2: exact title match
  for (const item of items) {
    if (txTitle && txTitle === normalizeMatchText(item.title)) {
      return item.id;
    }
  }
  // Pass 3: substring match on title (longest title first to reduce ambiguity)
  const byLength = [...items].sort((a, b) => b.title.length - a.title.length);
  for (const item of byLength) {
    const key = normalizeMatchText(item.title);
    if (key.length >= 3 && (txTitle.includes(key) || txCategory.includes(key))) {
      return item.id;
    }
  }
  return null;
}

export const BudgetPlanSection: React.FC<BudgetPlanSectionProps> = ({
  items,
  transactions,
  anchorDate,
  onUpdateItems,
  onRecordExpense,
  onRequestDeleteItem,
  onRequestResetDefaults,
  onOpenDedicatedTab,
  defaultViewMode = 'table',
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'detail'>(defaultViewMode);
  const [filter, setFilter] = useState<PlanFilter>('all');
  const [trackingScope, setTrackingScope] = useState<TrackingScope>('month');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newGroup, setNewGroup] = useState<BudgetPlanGroup>('daily');
  const [formError, setFormError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editGroup, setEditGroup] = useState<BudgetPlanGroup>('daily');

  const monthRange = useMemo(() => getPeriodRange('month', anchorDate), [anchorDate]);

  const spentByItemId = useMemo(() => {
    const map = new Map<string, number>();
    const expenses = transactions.filter((tx) => {
      if (tx.type !== 'expense') return false;
      if (trackingScope === 'all') return true;
      return isDateInRange(tx.date, monthRange.startDate, monthRange.endDate);
    });

    for (const tx of expenses) {
      const matchedId = matchExpenseToBudgetItem(tx, items);
      if (matchedId) {
        map.set(matchedId, (map.get(matchedId) || 0) + tx.amount);
      }
    }
    return map;
  }, [transactions, items, trackingScope, monthRange]);

  const totals = useMemo(() => {
    let totalPlanned = 0;
    let totalSpent = 0;
    let savingsPlanned = 0;
    const byGroup: Record<BudgetPlanGroup, number> = {
      essential: 0,
      debt: 0,
      daily: 0,
      savings: 0,
      lifestyle: 0,
    };

    for (const item of items) {
      totalPlanned += item.amount;
      totalSpent += spentByItemId.get(item.id) || 0;
      byGroup[item.group] = (byGroup[item.group] || 0) + item.amount;
      if (item.group === 'savings') savingsPlanned += item.amount;
    }

    const expenseAndDebtPlanned = totalPlanned - savingsPlanned;
    const remaining = totalPlanned - totalSpent;
    const spentPercent =
      totalPlanned > 0 ? Math.round((totalSpent / totalPlanned) * 100) : totalSpent > 0 ? 100 : 0;

    return {
      totalPlanned,
      totalSpent,
      remaining,
      spentPercent,
      savingsPlanned,
      expenseAndDebtPlanned,
      byGroup,
    };
  }, [items, spentByItemId]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'fixed') {
      return items.filter((item) => item.group === 'essential' || item.group === 'debt');
    }
    if (filter === 'daily') {
      return items.filter((item) => item.group === 'daily' || item.group === 'lifestyle');
    }
    return items.filter((item) => item.group === 'savings');
  }, [items, filter]);

  const filteredPlannedTotal = useMemo(
    () => filteredItems.reduce((sum, item) => sum + item.amount, 0),
    [filteredItems]
  );

  const filteredSpentTotal = useMemo(
    () => filteredItems.reduce((sum, item) => sum + (spentByItemId.get(item.id) || 0), 0),
    [filteredItems, spentByItemId]
  );

  const isModifiedFromDefault = useMemo(() => {
    if (items.length !== DEFAULT_BUDGET_PLAN.length) return true;
    return items.some((item, idx) => {
      const def = DEFAULT_BUDGET_PLAN[idx];
      return !def || item.title !== def.title || item.amount !== def.amount || item.group !== def.group;
    });
  }, [items]);

  const startEditing = (item: BudgetPlanItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditAmount(String(item.amount));
    setEditGroup(item.group);
    setFormError('');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setFormError('');
  };

  const commitEdit = (id: string) => {
    const cleanTitle = editTitle.trim();
    const parsedAmount = Number(editAmount);
    if (!cleanTitle) {
      setFormError('খরচের বিবরণ লিখুন।');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setFormError('সঠিক টাকার পরিমাণ দিন।');
      return;
    }
    onUpdateItems(
      items.map((item) =>
        item.id === id
          ? { ...item, title: cleanTitle, amount: Math.round(parsedAmount), group: editGroup }
          : item
      )
    );
    setEditingId(null);
    setFormError('');
  };

  const handleAddItem = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = newTitle.trim();
    const parsedAmount = Number(newAmount);
    if (!cleanTitle) {
      setFormError('নতুন খরচের বিবরণ লিখুন।');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('সঠিক টাকার পরিমাণ দিন (০ এর বেশি)।');
      return;
    }
    const nextItem: BudgetPlanItem = {
      id: `bp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      amount: Math.round(parsedAmount),
      group: newGroup,
    };
    onUpdateItems([...items, nextItem]);
    setNewTitle('');
    setNewAmount('');
    setNewGroup('daily');
    setIsAddOpen(false);
    setFormError('');
  };

  const activeGroups = GROUP_ORDER.filter((group) => totals.byGroup[group] > 0);

  return (
    <section
      aria-labelledby="budget-plan-heading"
      className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-6"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex-1 min-w-[200px] min-h-[44px] text-left group"
        >
          <h3
            id="budget-plan-heading"
            className="text-base sm:text-lg font-bold text-slate-900 leading-snug"
          >
            খরচের বিবরণ ও মাসিক বাজেট
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 tabular-nums">
            মোট {items.length}টি খাত
            <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
            পরিকল্পিত বাজেট{' '}
            <span className="font-mono-num font-bold text-slate-900">
              {formatCurrency(totals.totalPlanned)}
            </span>
          </p>
        </button>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onOpenDedicatedTab && (
            <button
              type="button"
              onClick={onOpenDedicatedTab}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-semibold px-3 py-2 hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">আলাদা পেজ</span>
              <span className="sm:hidden">পেজ</span>
            </button>
          )}
          {isExpanded && (
            <button
              type="button"
              onClick={() => {
                setIsAddOpen((prev) => !prev);
                setFormError('');
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-semibold px-3.5 py-2 hover:bg-emerald-800 transition-colors whitespace-nowrap"
            >
              {isAddOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {isAddOpen ? 'বাতিল' : 'নতুন খাত'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'বাজেট তালিকা সংকুচিত করুন' : 'বাজেট তালিকা দেখুন'}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold px-3.5 py-2 transition-colors whitespace-nowrap"
          >
            <span>{isExpanded ? 'লুকান' : 'দেখুন'}</span>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="mt-5 pt-5 border-t border-slate-100 space-y-5">
          {/* Summary Strip (Hairline-divided metrics, zero nested bordered boxes) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 rounded-2xl bg-slate-50">
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">মোট পরিকল্পিত টাকা</p>
              <p className="mt-1 text-2xl font-bold font-mono-num text-slate-900">
                {formatCurrency(totals.totalPlanned)}
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                খরচ ও ঋণ {formatCurrency(totals.expenseAndDebtPlanned)}
                <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                সঞ্চয় {formatCurrency(totals.savingsPlanned)}
              </p>
            </div>

            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                {trackingScope === 'month' ? 'চলতি মাসে খরচ হয়েছে' : 'মোট খরচ হয়েছে'}
              </p>
              <p className="mt-1 text-2xl font-bold font-mono-num text-rose-700">
                {formatCurrency(totals.totalSpent)}
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                বাজেটের {totals.spentPercent}% ব্যবহার হয়েছে
              </p>
            </div>

            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                {totals.remaining >= 0 ? 'বাজেটের বাকি আছে' : 'বাজেট অতিক্রম করেছে'}
              </p>
              <p
                className={`mt-1 text-2xl font-bold font-mono-num ${
                  totals.remaining >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrency(Math.abs(totals.remaining))}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {totals.remaining >= 0
                  ? 'পরিকল্পনার ভেতরে আছেন'
                  : 'নির্ধারিত সীমার চেয়ে বেশি খরচ হয়েছে'}
              </p>
            </div>
          </div>

          {/* Stacked Proportion Bar */}
          {totals.totalPlanned > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">বাজেট বিভাজন</span>
                <span className="font-mono-num">মোট ১০০% ({formatCurrency(totals.totalPlanned)})</span>
              </div>
              <div
                className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 gap-0.5"
                role="img"
                aria-label="খাত অনুযায়ী বাজেট বিভাজন"
              >
                {activeGroups.map((group) => {
                  const amount = totals.byGroup[group];
                  const pct = (amount / totals.totalPlanned) * 100;
                  return (
                    <div
                      key={group}
                      className={`h-full transition-opacity ${BUDGET_GROUP_META[group].barColor}`}
                      style={{ width: `${pct}%` }}
                      title={`${BUDGET_GROUP_META[group].label}: ${formatCurrency(amount)} (${Math.round(pct)}%)`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                {activeGroups.map((group) => {
                  const amount = totals.byGroup[group];
                  const pct = Math.round((amount / totals.totalPlanned) * 100);
                  const meta = BUDGET_GROUP_META[group];
                  return (
                    <span key={group} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        aria-hidden="true"
                        className={`w-2.5 h-2.5 rounded-sm ${meta.dotColor}`}
                      />
                      <span>{meta.shortLabel}</span>
                      <span className="font-mono-num font-semibold text-slate-800">
                        {formatCurrency(amount)} ({pct}%)
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error Feedback */}
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              {formError}
            </div>
          )}

          {/* Inline Add New Budget Item Form */}
          {isAddOpen && (
            <form
              onSubmit={handleAddItem}
              className="rounded-2xl bg-emerald-50/60 border border-emerald-200 p-4 space-y-3"
            >
              <p className="text-sm font-bold text-emerald-950">নতুন খরচের খাত যোগ করুন</p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label htmlFor="bp-new-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    খরচের বিবরণ
                  </label>
                  <input
                    id="bp-new-title"
                    type="text"
                    required
                    maxLength={120}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="যেমন: বাসা ভাড়া"
                    className="w-full min-h-[44px] rounded-xl bg-white border border-slate-200 px-3 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="bp-new-amount" className="block text-xs font-semibold text-slate-700 mb-1">
                    টাকা (৳)
                  </label>
                  <input
                    id="bp-new-amount"
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    placeholder="2000"
                    className="w-full min-h-[44px] rounded-xl bg-white border border-slate-200 px-3 text-base sm:text-sm font-mono-num font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor="bp-new-group" className="block text-xs font-semibold text-slate-700 mb-1">
                    ধরন
                  </label>
                  <select
                    id="bp-new-group"
                    value={newGroup}
                    onChange={(e) => setNewGroup(e.target.value as BudgetPlanGroup)}
                    className="w-full min-h-[44px] rounded-xl bg-white border border-slate-200 px-3 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {GROUP_ORDER.map((group) => (
                      <option key={group} value={group}>
                        {BUDGET_GROUP_META[group].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddOpen(false);
                    setFormError('');
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-emerald-700 px-4 text-xs sm:text-sm font-bold text-white hover:bg-emerald-800"
                >
                  খাত যোগ করুন
                </button>
              </div>
            </form>
          )}

          {/* Toolbar: Filter Segments & Tracking Scope */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full"
              role="tablist"
              aria-label="খরচের খাত ফিল্টার"
            >
              {(
                [
                  { id: 'all', label: 'সব খাত' },
                  { id: 'fixed', label: 'প্রয়োজনীয় ও ঋণ' },
                  { id: 'daily', label: 'দৈনন্দিন' },
                  { id: 'savings', label: 'সঞ্চয় ও ফান্ড' },
                ] as const
              ).map((tab) => {
                const isActive = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl" role="group" aria-label="তালিকা ভিউ">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                    viewMode === 'table'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  তালিকা
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('detail')}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                    viewMode === 'detail'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  বিস্তারিত
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTrackingScope('month')}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                    trackingScope === 'month'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  চলতি মাস
                </button>
                <button
                  type="button"
                  onClick={() => setTrackingScope('all')}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                    trackingScope === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  সব সময়
                </button>
              </div>

              {isModifiedFromDefault && (
                <button
                  type="button"
                  onClick={onRequestResetDefaults}
                  title="ডিফল্ট তালিকায় ফিরুন"
                  className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ডিফল্ট</span>
                </button>
              )}
            </div>
          </div>

          {/* Empty Filtered State */}
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              এই বিভাগে কোনো খরচের খাত নেই। উপরের <strong>নতুন খাত</strong> বাটন থেকে যোগ করুন।
            </div>
          ) : viewMode === 'table' ? (
            /* Clean 2-Column Expenses Breakdown Table (works cleanly on mobile & desktop) */
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs sm:text-sm font-bold text-slate-700">
                    <th className="py-3 pl-4 pr-3">খরচের বিবরণ</th>
                    <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">টাকা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const spent = spentByItemId.get(item.id) || 0;
                    const groupMeta = BUDGET_GROUP_META[item.group];
                    const isOver = spent > item.amount;
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/90 transition-colors"
                      >
                        <td className="py-3 pl-4 pr-3 align-middle">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full shrink-0 ${groupMeta.dotColor}`}
                            />
                            <div className="min-w-0">
                              <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
                                {item.title}
                              </p>
                              {spent > 0 && (
                                <p
                                  className={`text-[11px] sm:text-xs tabular-nums mt-0.5 ${
                                    isOver ? 'font-semibold text-rose-700' : 'text-slate-500'
                                  }`}
                                >
                                  খরচ হয়েছে {formatCurrency(spent)}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right align-middle whitespace-nowrap">
                          <span className="text-sm sm:text-base font-bold font-mono-num text-slate-900">
                            {formatCurrency(item.amount)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-emerald-50/70">
                    <td className="py-3.5 pl-4 pr-3 text-sm sm:text-base font-bold text-slate-900">
                      {filter === 'all' ? 'মোট' : 'ফিল্টারকৃত মোট'} ({filteredItems.length}টি খাত)
                    </td>
                    <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap text-base sm:text-lg font-extrabold font-mono-num text-emerald-900">
                      {formatCurrency(filteredPlannedTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <>
              {/* Desktop Clean Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-4">খরচের বিবরণ</th>
                      <th className="py-3 px-4 text-right">টাকা</th>
                      <th className="py-3 px-4 w-56">ব্যয় ও অগ্রগতি</th>
                      <th className="py-3 pl-4 text-right">কাজ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredItems.map((item) => {
                      const spent = spentByItemId.get(item.id) || 0;
                      const sharePct =
                        totals.totalPlanned > 0
                          ? Math.round((item.amount / totals.totalPlanned) * 100)
                          : 0;
                      const usagePct =
                        item.amount > 0 ? Math.round((spent / item.amount) * 100) : spent > 0 ? 100 : 0;
                      const isOver = spent > item.amount;
                      const groupMeta = BUDGET_GROUP_META[item.group];
                      const isEditing = editingId === item.id;

                      if (isEditing) {
                        return (
                          <tr key={item.id} className="bg-emerald-50/40">
                            <td className="py-3 pr-3">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  aria-label="খরচের বিবরণ"
                                  className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                                <select
                                  value={editGroup}
                                  onChange={(e) => setEditGroup(e.target.value as BudgetPlanGroup)}
                                  aria-label="খরচের ধরন"
                                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                  {GROUP_ORDER.map((group) => (
                                    <option key={group} value={group}>
                                      {BUDGET_GROUP_META[group].shortLabel}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={editAmount}
                                onChange={(e) => setEditAmount(e.target.value)}
                                aria-label="টাকার পরিমাণ"
                                className="min-h-[40px] w-28 rounded-xl border border-slate-300 bg-white px-3 text-right text-sm font-mono-num font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500">পরিবর্তন সেভ করুন</td>
                            <td className="py-3 pl-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => commitEdit(item.id)}
                                  aria-label="সংরক্ষণ করুন"
                                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl bg-emerald-700 text-white hover:bg-emerald-800"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelEditing}
                                  aria-label="বাতিল করুন"
                                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 pr-4">
                            <p className="text-[15px] font-semibold text-slate-900">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                              <span className={groupMeta.textColor}>{groupMeta.label}</span>
                              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                              <span>মোট বাজেটের {sharePct}%</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <span className="text-base font-bold font-mono-num text-slate-900">
                              {formatCurrency(item.amount)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                                <span className={isOver ? 'font-semibold text-rose-700' : 'text-slate-600'}>
                                  হয়েছে {formatCurrency(spent)}
                                </span>
                                <span className={isOver ? 'font-semibold text-rose-700' : 'text-slate-500'}>
                                  {isOver
                                    ? `+${formatCurrency(spent - item.amount)} বেশি`
                                    : `বাকি ${formatCurrency(item.amount - spent)}`}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    isOver ? 'bg-rose-600' : spent > 0 ? groupMeta.barColor : 'bg-transparent'
                                  }`}
                                  style={{ width: `${Math.min(usagePct, 100)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onRecordExpense(item)}
                                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-slate-900 text-white px-3 text-xs font-semibold hover:bg-slate-800 transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                খরচ
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditing(item)}
                                aria-label={`${item.title} সম্পাদনা করুন`}
                                title="সম্পাদনা করুন"
                                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestDeleteItem(item)}
                                aria-label={`${item.title} মুছুন`}
                                title="মুছুন"
                                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50/70">
                      <td className="py-3.5 pr-4 pl-2 text-sm font-bold text-slate-900 rounded-bl-xl">
                        {filter === 'all' ? 'সর্বমোট পরিকল্পিত খরচ ও সঞ্চয়' : 'ফিল্টারকৃত মোট'} ({filteredItems.length}টি খাত)
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap text-base font-bold font-mono-num text-slate-900">
                        {formatCurrency(filteredPlannedTotal)}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold tabular-nums">
                        <span className="text-rose-700">হয়েছে {formatCurrency(filteredSpentTotal)}</span>
                        <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                        <span className={filteredPlannedTotal - filteredSpentTotal >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {filteredPlannedTotal - filteredSpentTotal >= 0
                            ? `বাকি ${formatCurrency(filteredPlannedTotal - filteredSpentTotal)}`
                            : `বেশি ${formatCurrency(filteredSpentTotal - filteredPlannedTotal)}`}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 rounded-br-xl" />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Mobile Touch-Friendly List */}
              <div className="md:hidden divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const spent = spentByItemId.get(item.id) || 0;
                  const sharePct =
                    totals.totalPlanned > 0
                      ? Math.round((item.amount / totals.totalPlanned) * 100)
                      : 0;
                  const usagePct =
                    item.amount > 0 ? Math.round((spent / item.amount) * 100) : spent > 0 ? 100 : 0;
                  const isOver = spent > item.amount;
                  const groupMeta = BUDGET_GROUP_META[item.group];
                  const isEditing = editingId === item.id;

                  if (isEditing) {
                    return (
                      <div key={item.id} className="py-4 space-y-3 bg-emerald-50/40 -mx-2 px-2 rounded-2xl">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          aria-label="খরচের বিবরণ"
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <div className="grid grid-cols-2 gap-2.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            aria-label="টাকার পরিমাণ"
                            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base font-mono-num font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <select
                            value={editGroup}
                            onChange={(e) => setEditGroup(e.target.value as BudgetPlanGroup)}
                            aria-label="খরচের ধরন"
                            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          >
                            {GROUP_ORDER.map((group) => (
                              <option key={group} value={group}>
                                {BUDGET_GROUP_META[group].shortLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => commitEdit(item.id)}
                            className="min-h-[44px] rounded-xl bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <Check className="w-4 h-4" />
                            সেভ করুন
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="min-h-[44px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={item.id} className="py-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold text-slate-900">{item.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            <span className={groupMeta.textColor}>{groupMeta.shortLabel}</span>
                            <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                            <span>{sharePct}%</span>
                          </p>
                        </div>
                        <p className="text-base font-bold font-mono-num text-slate-900 shrink-0">
                          {formatCurrency(item.amount)}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className={isOver ? 'font-semibold text-rose-700' : 'text-slate-600'}>
                            হয়েছে {formatCurrency(spent)}
                          </span>
                          <span className={isOver ? 'font-semibold text-rose-700' : 'text-slate-500'}>
                            {isOver
                              ? `+${formatCurrency(spent - item.amount)} বেশি`
                              : `বাকি ${formatCurrency(item.amount - spent)}`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isOver ? 'bg-rose-600' : spent > 0 ? groupMeta.barColor : 'bg-transparent'
                            }`}
                            style={{ width: `${Math.min(usagePct, 100)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onRecordExpense(item)}
                          className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold px-3 active:scale-[0.99] transition-transform"
                        >
                          <Plus className="w-4 h-4" />
                          খরচ লিখুন
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditing(item)}
                          aria-label={`${item.title} সম্পাদনা করুন`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDeleteItem(item)}
                          aria-label={`${item.title} মুছুন`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Mobile Total Row */}
                <div className="pt-4 mt-1 border-t-2 border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {filter === 'all' ? 'সর্বমোট' : 'ফিল্টারকৃত মোট'}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                      হয়েছে {formatCurrency(filteredSpentTotal)}
                      <span aria-hidden="true" className="mx-1 text-slate-300">·</span>
                      {filteredPlannedTotal - filteredSpentTotal >= 0
                        ? `বাকি ${formatCurrency(filteredPlannedTotal - filteredSpentTotal)}`
                        : `বেশি ${formatCurrency(filteredSpentTotal - filteredPlannedTotal)}`}
                    </p>
                  </div>
                  <p className="text-lg font-bold font-mono-num text-slate-900 shrink-0">
                    {formatCurrency(filteredPlannedTotal)}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
