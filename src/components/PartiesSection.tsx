import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { PartyRecord, PartyType } from '../types/finance';
import { formatCurrency, formatDateBn, getDeadlineStatus } from '../utils/formatters';
import { ensurePartyHistory } from '../utils/partyMath';

interface PartiesSectionProps {
  parties: PartyRecord[];
  totalPayable: number;
  totalReceivable: number;
  onOpenAddParty: (partyType: PartyType) => void;
  onOpenSettleParty: (party: PartyRecord) => void;
  onOpenPersonLedger: (party: PartyRecord) => void;
  onTogglePartyAlarm: (partyId: string) => void;
  onDeleteParty: (partyId: string) => void;
}

export const PartiesSection: React.FC<PartiesSectionProps> = ({
  parties,
  totalPayable,
  totalReceivable,
  onOpenAddParty,
  onOpenSettleParty,
  onOpenPersonLedger,
  onTogglePartyAlarm,
  onDeleteParty,
}) => {
  const [activeType, setActiveType] = useState<'all' | PartyType>('all');
  const [showSettled, setShowSettled] = useState(true);
  const [query, setQuery] = useState('');

  const filteredParties = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parties
      .filter((p) => (activeType === 'all' ? true : p.partyType === activeType))
      .filter((p) => (showSettled ? true : !p.isSettled))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.phone && p.phone.toLowerCase().includes(q)) ||
          (p.note && p.note.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.isSettled !== b.isSettled) return a.isSettled ? 1 : -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [parties, activeType, showSettled, query]);

  return (
    <div className="space-y-5">
      {/* Top Dual Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
        <button
          type="button"
          onClick={() => setActiveType((prev) => (prev === 'creditor' ? 'all' : 'creditor'))}
          className={`min-w-0 text-left rounded-3xl p-4 sm:p-5 border transition-all min-h-[118px] active:scale-[0.99] ${
            activeType === 'creditor'
              ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-600 shadow-md shadow-amber-900/10'
              : 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100/70'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-sm font-bold leading-snug">পাওনাদার (ব্যয়ের অংশ)</span>
            <ArrowUpRight className="w-5 h-5 shrink-0" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num truncate">
            {formatCurrency(totalPayable)}
          </p>
          <p className={`mt-1 text-xs sm:text-sm ${activeType === 'creditor' ? 'text-amber-100' : 'text-amber-800'}`}>
            {parties.filter((p) => p.partyType === 'creditor' && !p.isSettled).length} জন চলমান
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveType((prev) => (prev === 'debtor' ? 'all' : 'debtor'))}
          className={`min-w-0 text-left rounded-3xl p-4 sm:p-5 border transition-all min-h-[118px] active:scale-[0.99] ${
            activeType === 'debtor'
              ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-indigo-700 shadow-md shadow-indigo-900/10'
              : 'bg-indigo-50 text-indigo-950 border-indigo-200 hover:bg-indigo-100/70'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-sm font-bold leading-snug">দেনাদার (পাবো)</span>
            <ArrowDownLeft className="w-5 h-5 shrink-0" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num truncate">
            {formatCurrency(totalReceivable)}
          </p>
          <p className={`mt-1 text-xs sm:text-sm ${activeType === 'debtor' ? 'text-indigo-100' : 'text-indigo-800'}`}>
            {parties.filter((p) => p.partyType === 'debtor' && !p.isSettled).length} জন চলমান
          </p>
        </button>
      </div>

      {/* Controls & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-2xl max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveType('all')}
              className={`min-h-[44px] px-3.5 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                activeType === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সব ব্যক্তি ({parties.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveType('creditor')}
              className={`min-h-[44px] px-3.5 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                activeType === 'creditor'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              পাওনাদার
            </button>
            <button
              type="button"
              onClick={() => setActiveType('debtor')}
              className={`min-h-[44px] px-3.5 py-2 text-sm font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                activeType === 'debtor'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              দেনাদার
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSettled((v) => !v)}
            className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm font-semibold border transition-colors whitespace-nowrap ${
              showSettled
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {showSettled ? 'নিষ্পত্তিকৃতসহ' : 'শুধু বকেয়া'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
          <div className="relative flex-1 sm:w-56 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ব্যক্তির নাম বা ফোন খুঁজুন..."
              className="w-full min-h-[48px] pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenAddParty(activeType === 'debtor' ? 'debtor' : 'creditor')}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold px-4 py-2.5 shadow-sm active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            নতুন ব্যক্তি যোগ
          </button>
        </div>
      </div>

      {/* Party List Cards */}
      {filteredParties.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center">
          <p className="text-sm sm:text-base font-medium text-slate-600">
            কোনো ব্যক্তির হিসাব পাওয়া যায়নি। নতুন ব্যক্তি যোগ করে আলাদা লেনদেন শুরু করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredParties.map((party) => {
            const isCreditorView = party.partyType === 'creditor';
            const remaining = Math.max(0, party.totalAmount - party.paidAmount);
            const paidPercent =
              party.totalAmount > 0
                ? Math.min(100, Math.round((party.paidAmount / party.totalAmount) * 100))
                : 100;
            const deadline = getDeadlineStatus(party.dueDate);
            const historyCount = ensurePartyHistory(party).length;

            const urgencyBanner = party.isSettled
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : deadline.urgency === 'overdue'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : deadline.urgency === 'today'
              ? 'bg-orange-50 text-orange-800 border-orange-200'
              : deadline.urgency === 'soon'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-slate-50 text-slate-700 border-slate-200';

            return (
              <div
                key={party.id}
                className="min-w-0 rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenPersonLedger(party)}
                      className="text-left min-w-0 group"
                    >
                      <h4 className="text-lg font-bold text-slate-900 truncate group-hover:text-indigo-700 transition-colors">
                        {party.name}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{isCreditorView ? 'পাওনাদার (দেবো)' : 'দেনাদার (পাবো)'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{historyCount}টি লেনদেন</span>
                        {party.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" />
                              {party.phone}
                            </span>
                          </>
                        )}
                      </p>
                    </button>
                    <div className="text-right shrink-0">
                      <p className="text-xs sm:text-sm text-slate-500">
                        {party.isSettled ? 'ব্যালেন্স' : isCreditorView ? 'দিতে হবে' : 'পাবো'}
                      </p>
                      <p
                        className={`text-2xl font-bold font-mono-num ${
                          party.isSettled
                            ? 'text-emerald-700'
                            : isCreditorView
                            ? 'text-amber-700'
                            : 'text-indigo-700'
                        }`}
                      >
                        {formatCurrency(remaining)}
                      </p>
                    </div>
                  </div>

                  {/* Progress */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600 mb-1.5 gap-2">
                      <span>
                        মোট: <strong className="font-mono-num">{formatCurrency(party.totalAmount)}</strong>
                      </span>
                      <span>
                        {isCreditorView ? 'পরিশোধিত' : 'আদায়কৃত'}:{' '}
                        <strong className="font-mono-num">{formatCurrency(party.paidAmount)}</strong> ({paidPercent}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          party.isSettled
                            ? 'bg-emerald-500'
                            : isCreditorView
                            ? 'bg-amber-500'
                            : 'bg-indigo-600'
                        }`}
                        style={{ width: `${paidPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Deadline Limitation Bar */}
                  <div
                    className={`mt-3.5 rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm font-medium ${urgencyBanner}`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      {party.isSettled ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <CalendarClock className="w-4 h-4 shrink-0" />
                      )}
                      <span className="truncate">
                        {party.isSettled
                          ? 'সম্পূর্ণ হিসাব নিষ্পত্তি হয়েছে'
                          : `শেষ তারিখ: ${formatDateBn(party.dueDate)} · ${deadline.label}`}
                      </span>
                    </span>
                    {party.alarmTime && !party.isSettled && (
                      <span className="font-mono-num shrink-0">{party.alarmTime}</span>
                    )}
                  </div>

                  {party.note && (
                    <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      নোট: {party.note}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onOpenPersonLedger(party)}
                    className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold px-3.5 py-2 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span className="sm:hidden">খাতা</span>
                    <span className="hidden sm:inline">খাতা / লেনদেন</span>
                  </button>

                  {!party.isSettled && (
                    <button
                      type="button"
                      onClick={() => onOpenSettleParty(party)}
                      className={`min-h-[48px] rounded-2xl text-white text-sm font-bold px-4 py-2 transition-colors whitespace-nowrap ${
                        isCreditorView
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      {isCreditorView ? 'পরিশোধ' : 'আদায়'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onTogglePartyAlarm(party.id)}
                    aria-label={party.alarmEnabled ? 'অ্যালার্ম বন্ধ করুন' : 'অ্যালার্ম চালু করুন'}
                    className={`min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border transition-colors ${
                      party.alarmEnabled
                        ? 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                        : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {party.alarmEnabled ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteParty(party.id)}
                    aria-label="হিসাব মুছুন"
                    className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-2xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
