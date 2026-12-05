import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { PartyRecord, PersonTxDirection } from '../types/finance';
import { formatCurrency, formatDateBn, getDeadlineStatus, getTodayISO } from '../utils/formatters';
import { ensurePartyHistory } from '../utils/partyMath';

interface PersonLedgerModalProps {
  party: PartyRecord | null;
  remainingBalance: number;
  blockerEnabled: boolean;
  onClose: () => void;
  onAddPersonTransaction: (
    partyId: string,
    direction: PersonTxDirection,
    amount: number,
    date: string,
    note: string,
    syncToMainLedger: boolean
  ) => void;
  onDeletePersonTransaction: (partyId: string, entryId: string) => void;
  onUpdateDueDate: (partyId: string, newDueDate: string) => void;
}

export const PersonLedgerModal: React.FC<PersonLedgerModalProps> = ({
  party,
  remainingBalance,
  blockerEnabled,
  onClose,
  onAddPersonTransaction,
  onDeletePersonTransaction,
  onUpdateDueDate,
}) => {
  const [direction, setDirection] = useState<PersonTxDirection>('gave');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [syncToMainLedger, setSyncToMainLedger] = useState(true);

  const history = useMemo(() => (party ? ensurePartyHistory(party) : []), [party]);

  const { totalGave, totalTook, netBalance, rowsWithRunning } = useMemo(() => {
    const asc = [...history].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
    );
    let running = 0;
    let gave = 0;
    let took = 0;
    const mapped = asc.map((item) => {
      if (item.direction === 'gave') {
        gave += item.amount;
        running += item.amount;
      } else {
        took += item.amount;
        running -= item.amount;
      }
      return { ...item, runningAfter: running };
    });
    return {
      totalGave: gave,
      totalTook: took,
      netBalance: running,
      rowsWithRunning: mapped.reverse(),
    };
  }, [history]);

  if (!party) return null;

  const deadline = getDeadlineStatus(party.dueDate);
  const parsedAmount = Number(amount) || 0;
  const willTriggerBlocker =
    direction === 'gave' &&
    syncToMainLedger &&
    blockerEnabled &&
    parsedAmount > remainingBalance;

  const headerGradient =
    netBalance === 0
      ? 'from-emerald-600 to-teal-600'
      : netBalance > 0
      ? 'from-indigo-600 to-blue-600'
      : 'from-amber-500 to-orange-600';

  const statusText =
    netBalance === 0
      ? 'হিসাব সমান (নিষ্পত্তিকৃত)'
      : netBalance > 0
      ? `আপনি পাবেন: ${formatCurrency(netBalance)}`
      : `আপনি দেবেন: ${formatCurrency(Math.abs(netBalance))}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) return;
    onAddPersonTransaction(
      party.id,
      direction,
      parsedAmount,
      date,
      note.trim(),
      syncToMainLedger
    );
    setAmount('');
    setNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${party.name} ব্যক্তিভিত্তিক খাতা`}
    >
      <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[94dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        {/* Colorful Person Header */}
        <div className={`bg-gradient-to-r ${headerGradient} p-5 text-white shrink-0`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white/85">ব্যক্তিভিত্তিক লেনদেন খাতা</p>
              <h3 className="text-xl font-bold truncate mt-0.5">{party.name}</h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/90">
                <span className="font-bold">{statusText}</span>
                {party.phone && (
                  <a
                    href={`tel:${party.phone}`}
                    className="inline-flex items-center gap-1 underline hover:text-white"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {party.phone}
                  </a>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl bg-white/15 hover:bg-white/25 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Total Gave vs Total Took */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-black/15 px-3.5 py-2.5">
              <p className="text-[11px] text-white/80">আমি মোট দিয়েছি</p>
              <p className="text-base sm:text-lg font-bold font-mono-num">{formatCurrency(totalGave)}</p>
            </div>
            <div className="rounded-2xl bg-black/15 px-3.5 py-2.5">
              <p className="text-[11px] text-white/80">আমি মোট নিয়েছি</p>
              <p className="text-base sm:text-lg font-bold font-mono-num">{formatCurrency(totalTook)}</p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-slate-50">
          {/* Deadline Limitation Row */}
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <CalendarClock className="w-4 h-4 text-violet-600 shrink-0" />
              <span>
                শেষ তারিখ: <strong>{formatDateBn(party.dueDate)}</strong> · {deadline.label}
              </span>
            </div>
            <input
              type="date"
              value={party.dueDate}
              onChange={(e) => onUpdateDueDate(party.id, e.target.value)}
              aria-label="শেষ তারিখ পরিবর্তন করুন"
              className="min-h-[44px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-base sm:text-xs font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>

          {/* Add New Entry for this Person */}
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-white border border-slate-200 p-4 space-y-3"
          >
            <p className="text-xs font-bold text-slate-800">
              {party.name}-এর সাথে নতুন লেনদেন যোগ করুন
            </p>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => setDirection('gave')}
                className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                  direction === 'gave'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                আমি দিয়েছি (+)
              </button>
              <button
                type="button"
                onClick={() => setDirection('took')}
                className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                  direction === 'took'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                আমি নিয়েছি (-)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="number"
                required
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="টাকার পরিমাণ (৳)"
                className="min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base font-bold font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="বিবরণ / নোট (যেমন: নগদ প্রদান, মাল বাকি, কিস্তি)"
              className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            {willTriggerBlocker && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  সতর্কতা: হাতে থাকা ব্যালেন্স ({formatCurrency(Math.max(0, remainingBalance))}) অতিক্রম করছে। যোগ করলে ব্লকার পারমিশন চাইবে।
                </span>
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToMainLedger}
                onChange={(e) => setSyncToMainLedger(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-indigo-600"
              />
              <span>
                {direction === 'gave'
                  ? 'আমার মূল ব্যয় খাতা থেকে খরচ হিসেবে কাটুন (ব্লকার সক্রিয়)'
                  : 'আমার মূল আয় খাতায় টাকা জমা হিসেবে যোগ করুন'}
              </span>
            </label>

            <button
              type="submit"
              className={`w-full min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-2xl text-white text-sm font-bold transition-colors ${
                direction === 'gave'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Plus className="w-4 h-4" />
              {direction === 'gave' ? 'দেওয়া লেনদেন যোগ করুন' : 'নেওয়া লেনদেন যোগ করুন'}
            </button>
          </form>

          {/* Person-wise Transaction History List */}
          <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                লেনদেনের তালিকা ({rowsWithRunning.length}টি)
              </h4>
              <span className="text-xs text-slate-500">সর্বশেষ উপরে</span>
            </div>

            {rowsWithRunning.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                এখনো কোনো ব্যক্তিগত লেনদেন যোগ করা হয়নি।
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {rowsWithRunning.map((entry) => {
                  const isGave = entry.direction === 'gave';
                  const runStatus =
                    entry.runningAfter === 0
                      ? 'সমান (০)'
                      : entry.runningAfter > 0
                      ? `পাবো ${formatCurrency(entry.runningAfter)}`
                      : `দেবো ${formatCurrency(Math.abs(entry.runningAfter))}`;

                  return (
                    <div
                      key={entry.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isGave
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {isGave ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownLeft className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {isGave ? 'আমি দিয়েছি' : 'আমি নিয়েছি'}
                            {entry.note ? ` · ${entry.note}` : ''}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {formatDateBn(entry.date)} · ব্যালেন্স: {runStatus}
                            {entry.isOverBudgetOverride ? ' · ব্লকার পারমিশনসহ' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-sm font-bold font-mono-num ${
                            isGave ? 'text-amber-700' : 'text-indigo-700'
                          }`}
                        >
                          {isGave ? '+' : '-'} {formatCurrency(entry.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeletePersonTransaction(party.id, entry.id)}
                          aria-label="এই লেনদেনটি মুছুন"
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
      </div>
    </div>
  );
};
