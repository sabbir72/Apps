import type { PartyRecord, Transaction } from '../types/finance';
import { formatDateBn, getTodayISO } from './formatters';

export type TimePeriod = 'day' | 'week' | 'month' | 'year' | 'all';

export interface PeriodRange {
  period: TimePeriod;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
}

export interface PeriodSummary {
  period: TimePeriod;
  label: string;
  income: number;
  cashExpense: number;
  payable: number;
  totalExpense: number;
  receivable: number;
  balance: number;
  txCount: number;
}

function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseAnchor(anchorISO: string): Date {
  const parts = (anchorISO || getTodayISO()).split('-').map(Number);
  return new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
}

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export function getPeriodRange(period: TimePeriod, anchorISO: string): PeriodRange {
  const anchor = parseAnchor(anchorISO);

  if (period === 'day') {
    const iso = toISO(anchor);
    const today = getTodayISO();
    const label = iso === today ? `আজ (${formatDateBn(iso)})` : formatDateBn(iso);
    return { period, startDate: iso, endDate: iso, label };
  }

  if (period === 'week') {
    // Saturday-to-Friday or Sunday-to-Saturday week: use Saturday start (standard BD week) or rolling 7 days?
    // Let's use Saturday-to-Friday (day 6 = Saturday) for natural BD weekly ledger
    const dayOfWeek = anchor.getDay(); // 0=Sun..6=Sat
    const diffToSat = (dayOfWeek + 1) % 7;
    const start = new Date(anchor);
    start.setDate(anchor.getDate() - diffToSat);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const startISO = toISO(start);
    const endISO = toISO(end);
    return {
      period,
      startDate: startISO,
      endDate: endISO,
      label: `${formatDateBn(startISO)} - ${formatDateBn(endISO)}`,
    };
  }

  if (period === 'month') {
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    const monthName = BN_MONTHS[anchor.getMonth()] || '';
    return {
      period,
      startDate: toISO(start),
      endDate: toISO(end),
      label: `${monthName} ${anchor.getFullYear()}`,
    };
  }

  if (period === 'year') {
    const y = anchor.getFullYear();
    return {
      period,
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      label: `${y} সাল (বাৎসরিক)`,
    };
  }

  return {
    period: 'all',
    startDate: '0000-01-01',
    endDate: '9999-12-31',
    label: 'সর্বমোট (সব সময়)',
  };
}

export function shiftAnchorDate(period: TimePeriod, anchorISO: string, delta: -1 | 1): string {
  const anchor = parseAnchor(anchorISO);
  if (period === 'day') {
    anchor.setDate(anchor.getDate() + delta);
  } else if (period === 'week') {
    anchor.setDate(anchor.getDate() + delta * 7);
  } else if (period === 'month') {
    anchor.setMonth(anchor.getMonth() + delta);
  } else if (period === 'year') {
    anchor.setFullYear(anchor.getFullYear() + delta);
  }
  return toISO(anchor);
}

export function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  const clean = (dateStr || '').slice(0, 10);
  if (!clean) return false;
  return clean >= startDate && clean <= endDate;
}

export function getPartyEffectiveDate(party: PartyRecord): string {
  if (party.history && party.history.length > 0) {
    const latest = [...party.history].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (latest?.date) return latest.date.slice(0, 10);
  }
  return (party.createdAt || getTodayISO()).slice(0, 10);
}

export function computePeriodSummary(
  transactions: Transaction[],
  parties: PartyRecord[],
  period: TimePeriod,
  anchorISO: string
): PeriodSummary {
  const range = getPeriodRange(period, anchorISO);

  const periodTxs =
    period === 'all'
      ? transactions
      : transactions.filter((t) => isDateInRange(t.date, range.startDate, range.endDate));

  const income = periodTxs
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const cashExpense = periodTxs
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const periodParties =
    period === 'all'
      ? parties
      : parties.filter((p) =>
          isDateInRange(getPartyEffectiveDate(p), range.startDate, range.endDate)
        );

  const payable = periodParties
    .filter((p) => p.partyType === 'creditor' && !p.isSettled)
    .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0);

  const receivable = periodParties
    .filter((p) => p.partyType === 'debtor' && !p.isSettled)
    .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0);

  const totalExpense = cashExpense + payable;
  const balance = income - totalExpense;

  return {
    period,
    label: range.label,
    income,
    cashExpense,
    payable,
    totalExpense,
    receivable,
    balance,
    txCount: periodTxs.length,
  };
}
