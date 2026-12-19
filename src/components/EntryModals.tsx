import React, { useEffect, useState } from 'react';
import { Cloud, Copy, Check, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { PartyRecord, PartyType, Transaction, TransactionType } from '../types/finance';
import { addDaysISO, formatCurrency, getTodayISO } from '../utils/formatters';

interface TransactionModalProps {
  isOpen: boolean;
  initialType: TransactionType;
  initialAmount?: number;
  initialTitle?: string;
  initialCategory?: string;
  remainingBalance: number;
  blockerEnabled: boolean;
  onClose: () => void;
  onSubmit: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
}

const INCOME_CATEGORIES = ['বেতন', 'ব্যবসা', 'ফ্রিল্যান্সিং', 'বোনাস', 'ভাড়া প্রাপ্তি', 'অন্যান্য'];
const EXPENSE_CATEGORIES = [
  'পরিবারকে দেওয়া',
  'ঋণ পরিশোধ',
  'খাবার ও নাস্তা',
  'যাতায়াত',
  'মোবাইল ও ইন্টারনেট',
  'ব্যক্তিগত খরচ',
  'চিকিৎসা ও অন্যান্য',
  'জরুরি ফান্ড',
  'ভবিষ্যৎ সঞ্চয়',
  'বিনোদন',
  'বাজার',
  'বাসা ভাড়া',
  'বিল ও রিচার্জ',
  'চিকিৎসা',
  'শিক্ষা',
  'কেনাকাটা',
  'অন্যান্য',
];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  initialType,
  initialAmount,
  initialTitle,
  initialCategory,
  remainingBalance,
  blockerEnabled,
  onClose,
  onSubmit,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [title, setTitle] = useState(initialTitle || '');
  const [category, setCategory] = useState(
    initialCategory || (initialType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0])
  );
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setType(initialType);
      const baseCategories = initialType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      setCategory(initialCategory || baseCategories[0]);
      setAmount(initialAmount && initialAmount > 0 ? String(initialAmount) : '');
      setTitle(initialTitle || '');
      setNote('');
      setDate(getTodayISO());
    }
  }, [isOpen, initialType, initialAmount, initialTitle, initialCategory]);

  if (!isOpen) return null;

  const baseCategories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const categories =
    category && !baseCategories.includes(category) ? [category, ...baseCategories] : baseCategories;
  const parsedAmount = Number(amount) || 0;
  const willExceed = type === 'expense' && blockerEnabled && parsedAmount > remainingBalance;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || parsedAmount <= 0) return;
    onSubmit({
      type,
      title: title.trim(),
      category,
      amount: parsedAmount,
      date,
      note: note.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="নতুন আয় বা ব্যয়"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[92dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="text-base font-bold text-slate-900">নতুন আয় / ব্যয় হিসাব</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Type Switch */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
            <button
              type="button"
              onClick={() => {
                setType('income');
                setCategory(INCOME_CATEGORIES[0]);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-bold transition-colors ${
                type === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              আয় (+)
            </button>
            <button
              type="button"
              onClick={() => {
                setType('expense');
                setCategory(EXPENSE_CATEGORIES[0]);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-bold transition-colors ${
                type === 'expense'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ব্যয় (-)
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              হিসাবের নাম / বিবরণ *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === 'income' ? 'যেমন: মাসিক বেতন বা ব্যবসা' : 'যেমন: বাজার খরচ বা বাসা ভাড়া'}
              className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                টাকার পরিমাণ (৳) *
              </label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base font-bold font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                ক্যাটাগরি
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {willExceed && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                সতর্কতা: অবশিষ্ট ব্যালেন্স ({formatCurrency(Math.max(0, remainingBalance))}) অতিক্রম করছে। সেভ করলে ব্লকার পপআপ পারমিশন চাইবে।
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">তারিখ</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="সংক্ষিপ্ত তথ্য"
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className={`w-full min-h-[48px] rounded-2xl text-white font-bold text-sm shadow-sm transition-colors ${
              type === 'income'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {type === 'income' ? 'আয় সংরক্ষণ করুন' : 'ব্যয় সংরক্ষণ করুন'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface PartyModalProps {
  isOpen: boolean;
  initialPartyType: PartyType;
  initialAmount?: number;
  onClose: () => void;
  onSubmit: (party: Omit<PartyRecord, 'id' | 'isSettled' | 'createdAt'>) => void;
}

export const PartyModal: React.FC<PartyModalProps> = ({
  isOpen,
  initialPartyType,
  initialAmount,
  onClose,
  onSubmit,
}) => {
  const [partyType, setPartyType] = useState<PartyType>(initialPartyType);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [totalAmount, setTotalAmount] = useState(initialAmount ? String(initialAmount) : '');
  const [paidAmount, setPaidAmount] = useState('0');
  const [dueDate, setDueDate] = useState(addDaysISO(7));
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [alarmTime, setAlarmTime] = useState('10:00');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPartyType(initialPartyType);
      setTotalAmount(initialAmount && initialAmount > 0 ? String(initialAmount) : '');
      setPaidAmount('0');
      setName('');
      setPhone('');
      setDueDate(addDaysISO(7));
      setAlarmEnabled(true);
      setAlarmTime('10:00');
      setNote('');
    }
  }, [isOpen, initialPartyType, initialAmount]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(totalAmount) || 0;
    const paid = Math.min(total, Math.max(0, Number(paidAmount) || 0));
    if (!name.trim() || total <= 0) return;

    onSubmit({
      partyType,
      name: name.trim(),
      phone: phone.trim() || undefined,
      totalAmount: total,
      paidAmount: paid,
      dueDate,
      alarmEnabled,
      alarmTime: alarmEnabled ? alarmTime : undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="পাওনাদার বা দেনাদার যোগ করুন"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[92dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="text-base font-bold text-slate-900">পাওনাদার / দেনাদার হিসাব</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
            <button
              type="button"
              onClick={() => setPartyType('creditor')}
              className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                partyType === 'creditor'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              পাওনাদার (দিতে হবে)
            </button>
            <button
              type="button"
              onClick={() => setPartyType('debtor')}
              className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                partyType === 'debtor'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              দেনাদার (পাবো)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ব্যক্তি বা দোকানের নাম *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: রহিম স্টোর"
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">মোবাইল নম্বর (ঐচ্ছিক)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">মোট টাকা (৳) *</label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base font-bold font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {partyType === 'creditor' ? 'আগে পরিশোধিত (৳)' : 'আগে আদায়কৃত (৳)'}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base font-bold font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                কত তারিখ পর্যন্ত (শেষ তারিখ) *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">অ্যালার্ম সময়</label>
              <input
                type="time"
                disabled={!alarmEnabled}
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2 text-base sm:text-sm font-mono-num text-slate-900 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 min-h-[40px] text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={alarmEnabled}
              onChange={(e) => setAlarmEnabled(e.target.checked)}
              className="h-4 w-4 rounded text-violet-600"
            />
            নির্ধারিত তারিখে অটোমেটিক নোটিফিকেশন অ্যালার্ম সেট করুন
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="কি বাবদ লেনদেন"
              className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            className={`w-full min-h-[48px] rounded-2xl text-white font-bold text-sm shadow-sm transition-colors ${
              partyType === 'creditor'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {partyType === 'creditor' ? 'পাওনাদার সেভ করুন' : 'দেনাদার সেভ করুন'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface SettlePartyModalProps {
  party: PartyRecord | null;
  onClose: () => void;
  onConfirm: (partyId: string, amount: number, recordInLedger: boolean) => void;
}

export const SettlePartyModal: React.FC<SettlePartyModalProps> = ({
  party,
  onClose,
  onConfirm,
}) => {
  const remaining = party ? Math.max(0, party.totalAmount - party.paidAmount) : 0;
  const [amount, setAmount] = useState('');
  const [recordInLedger, setRecordInLedger] = useState(true);

  useEffect(() => {
    if (party) {
      setAmount(String(Math.max(0, party.totalAmount - party.paidAmount)));
      setRecordInLedger(true);
    }
  }, [party]);

  if (!party) return null;

  const isCreditor = party.partyType === 'creditor';
  const numAmount = Math.min(remaining, Math.max(0, Number(amount) || 0));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0) return;
    onConfirm(party.id, numAmount, recordInLedger);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="টাকা পরিশোধ বা আদায়"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[90dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 className="text-base font-bold text-slate-900">
            {isCreditor ? 'পাওনাদার পরিশোধ' : 'দেনাদার থেকে আদায়'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-900">{party.name}</p>
            <p className="text-xs text-slate-600 mt-1">
              মোট বাকি: <strong className="font-mono-num">{formatCurrency(remaining)}</strong>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {isCreditor ? 'পরিশোধের পরিমাণ (৳)' : 'আদায়ের পরিমাণ (৳)'}
            </label>
            <input
              type="number"
              required
              min="1"
              max={remaining}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-lg font-bold font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={recordInLedger}
              onChange={(e) => setRecordInLedger(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded text-indigo-600"
            />
            <span>
              {isCreditor
                ? 'এটি আমার ব্যয় খাতায় যোগ করুন (আয়ের সীমা ছাড়ালে ব্লকার পপআপ দেখাবে)'
                : 'আদায়কৃত টাকা আমার মোট আয়ের খাতায় যোগ করুন'}
            </span>
          </label>

          <button
            type="submit"
            className={`w-full min-h-[48px] rounded-2xl text-white font-bold text-sm transition-colors ${
              isCreditor ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {isCreditor ? 'পরিশোধ নিশ্চিত করুন' : 'আদায় নিশ্চিত করুন'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface WorkspaceSyncModalProps {
  isOpen: boolean;
  workspaceId: string;
  onClose: () => void;
  onChangeWorkspaceId: (newId: string) => void;
  onSyncNow?: () => Promise<void>;
}

export const WorkspaceSyncModal: React.FC<WorkspaceSyncModalProps> = ({
  isOpen,
  workspaceId,
  onClose,
  onChangeWorkspaceId,
  onSyncNow,
}) => {
  const [inputCode, setInputCode] = useState(workspaceId);
  const [copied, setCopied] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);

  useEffect(() => {
    if (isOpen) setInputCode(workspaceId);
  }, [isOpen, workspaceId]);

  if (!isOpen) return null;

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?id=${encodeURIComponent(workspaceId)}`
      : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const handleSwitch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputCode.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleaned.length >= 3) {
      onChangeWorkspaceId(cleaned);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="অনলাইন সিঙ্ক ও ব্যাকআপ"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden" />

        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900">অনলাইন সিঙ্ক ও খাতা আইডি</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-emerald-900">
              আপনার বর্তমান অনলাইন খাতা আইডি:
            </p>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono-num text-base font-bold text-emerald-800">
                {workspaceId}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 hover:bg-emerald-700"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'কপি হয়েছে' : 'লিংক কপি'}
              </button>
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              এই লিংক বা আইডি অন্য মোবাইলে খুললে আপনার সব হিসাব অনলাইনে পেয়ে যাবেন।
            </p>
            {onSyncNow && (
              <button
                type="button"
                disabled={isSyncingNow}
                onClick={async () => {
                  setIsSyncingNow(true);
                  try {
                    await onSyncNow();
                  } finally {
                    setIsSyncingNow(false);
                  }
                }}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-semibold px-3 py-1.5 hover:bg-emerald-100/70 disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNow ? 'animate-spin' : ''}`} />
                {isSyncingNow ? 'ডেটাবেস থেকে আপডেট হচ্ছে...' : 'এখনই ডেটাবেস থেকে সিঙ্ক করুন'}
              </button>
            )}
          </div>

          <form onSubmit={handleSwitch} className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              অন্য খাতা আইডি দিয়ে খুলুন (কমপক্ষে ৩ অক্ষর):
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                minLength={3}
                maxLength={40}
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                className="flex-1 min-h-[44px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 text-white text-xs font-semibold px-4 py-2 hover:bg-slate-800"
              >
                <RefreshCw className="w-4 h-4" />
                খুলুন
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
