import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarClock,
  CheckCircle2,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import type { PartyRecord, PartyType } from '../types/finance';
import { formatCurrency, formatDateBn, getDeadlineStatus } from '../utils/formatters';

interface PartiesSectionProps {
  parties: PartyRecord[];
  totalPayable: number;
  totalReceivable: number;
  onOpenAddParty: (partyType: PartyType) => void;
  onOpenSettleParty: (party: PartyRecord) => void;
  onTogglePartyAlarm: (partyId: string) => void;
  onDeleteParty: (partyId: string) => void;
}

export const PartiesSection: React.FC<PartiesSectionProps> = ({
  parties,
  totalPayable,
  totalReceivable,
  onOpenAddParty,
  onOpenSettleParty,
  onTogglePartyAlarm,
  onDeleteParty,
}) => {
  const [activeType, setActiveType] = useState<PartyType>('creditor');
  const [showSettled, setShowSettled] = useState(false);

  const filteredParties = useMemo(() => {
    return parties
      .filter((p) => p.partyType === activeType)
      .filter((p) => (showSettled ? true : !p.isSettled))
      .sort((a, b) => {
        if (a.isSettled !== b.isSettled) return a.isSettled ? 1 : -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [parties, activeType, showSettled]);

  const isCreditorView = activeType === 'creditor';

  return (
    <div className="space-y-5">
      {/* Top Dual Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveType('creditor')}
          className={`text-left rounded-3xl p-4 sm:p-5 border transition-all min-h-[112px] ${
            isCreditorView
              ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-600 shadow-md shadow-amber-900/10'
              : 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold">পাওনাদার (দিতে হবে)</span>
            <ArrowUpRight className="w-5 h-5 shrink-0" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num">
            {formatCurrency(totalPayable)}
          </p>
          <p className={`mt-1 text-xs ${isCreditorView ? 'text-amber-100' : 'text-amber-800'}`}>
            {parties.filter((p) => p.partyType === 'creditor' && !p.isSettled).length} জন চলমান
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveType('debtor')}
          className={`text-left rounded-3xl p-4 sm:p-5 border transition-all min-h-[112px] ${
            !isCreditorView
              ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white border-indigo-700 shadow-md shadow-indigo-900/10'
              : 'bg-indigo-50 text-indigo-950 border-indigo-200 hover:bg-indigo-100/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold">দেনাদার (পাবো)</span>
            <ArrowDownLeft className="w-5 h-5 shrink-0" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num">
            {formatCurrency(totalReceivable)}
          </p>
          <p className={`mt-1 text-xs ${!isCreditorView ? 'text-indigo-100' : 'text-indigo-800'}`}>
            {parties.filter((p) => p.partyType === 'debtor' && !p.isSettled).length} জন চলমান
          </p>
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSettled((v) => !v)}
            className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold border transition-colors ${
              showSettled
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {showSettled ? 'সবাই দেখানো হচ্ছে' : 'পরিশোধিতগুলো দেখুন'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenAddParty(activeType)}
          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl text-white text-xs sm:text-sm font-semibold px-4 py-2.5 shadow-sm active:scale-[0.98] transition-all whitespace-nowrap ${
            isCreditorView
              ? 'bg-amber-600 hover:bg-amber-700'
              : 'bg-indigo-600 hover:bg-indigo-700'
          }`}
        >
          <Plus className="w-4 h-4" />
          {isCreditorView ? 'নতুন পাওনাদার যোগ' : 'নতুন দেনাদার যোগ'}
        </button>
      </div>

      {/* Party List Cards */}
      {filteredParties.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center">
          <p className="text-sm font-medium text-slate-600">
            {isCreditorView
              ? 'কোনো পাওনাদার হিসাব নেই। যাদের টাকা দিতে হবে তাদের তালিকা যোগ করুন।'
              : 'কোনো দেনাদার হিসাব নেই। যাদের কাছে টাকা পাবেন তাদের তালিকা যোগ করুন।'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredParties.map((party) => {
            const remaining = Math.max(0, party.totalAmount - party.paidAmount);
            const paidPercent =
              party.totalAmount > 0
                ? Math.min(100, Math.round((party.paidAmount / party.totalAmount) * 100))
                : 100;
            const deadline = getDeadlineStatus(party.dueDate);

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
                className="rounded-3xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-base font-bold text-slate-900 truncate">
                        {party.name}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{isCreditorView ? 'পাওনাদার' : 'দেনাদার'}</span>
                        {party.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" />
                              {party.phone}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-slate-500">বাকি আছে</p>
                      <p
                        className={`text-xl font-bold font-mono-num ${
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
                    <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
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
                    className={`mt-3.5 rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium ${urgencyBanner}`}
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
                    <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                      নোট: {party.note}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  {!party.isSettled ? (
                    <button
                      type="button"
                      onClick={() => onOpenSettleParty(party)}
                      className={`min-h-[44px] flex-1 rounded-2xl text-white text-xs sm:text-sm font-semibold px-4 py-2 transition-colors whitespace-nowrap ${
                        isCreditorView
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      {isCreditorView ? 'টাকা পরিশোধ করুন' : 'টাকা আদায় করুন'}
                    </button>
                  ) : (
                    <span className="min-h-[44px] flex-1 flex items-center text-xs font-semibold text-emerald-700">
                      নিষ্পত্তিকৃত হিসাব
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onTogglePartyAlarm(party.id)}
                    aria-label={party.alarmEnabled ? 'অ্যালার্ম বন্ধ করুন' : 'অ্যালার্ম চালু করুন'}
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl border transition-colors ${
                      party.alarmEnabled
                        ? 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                        : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {party.alarmEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteParty(party.id)}
                    aria-label="হিসাব মুছুন"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors"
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
  );
};
