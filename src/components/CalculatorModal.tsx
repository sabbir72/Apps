import React, { useState } from 'react';
import { Delete, Equal, History, Plus, TrendingDown, UserMinus, UserPlus, X } from 'lucide-react';
import type { PartyType, TransactionType } from '../types/finance';

interface CalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUseAmountForTransaction: (type: TransactionType, amount: number) => void;
  onUseAmountForParty: (partyType: PartyType, amount: number) => void;
}

export const CalculatorModal: React.FC<CalculatorModalProps> = ({
  isOpen,
  onClose,
  onUseAmountForTransaction,
  onUseAmountForParty,
}) => {
  const [expression, setExpression] = useState('');
  const [display, setDisplay] = useState('0');
  const [history, setHistory] = useState<string[]>([]);

  if (!isOpen) return null;

  const safeEvaluate = (expr: string): number | null => {
    const cleaned = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/%/g, '/100');
    if (!/^[0-9+\-*/.()\s]+$/.test(cleaned)) return null;
    try {
      // Safe math expression evaluator for digits & basic arithmetic operators only
      const fn = new Function(`return (${cleaned});`);
      const result = fn();
      if (typeof result === 'number' && Number.isFinite(result)) {
        return Math.round(result * 100) / 100;
      }
      return null;
    } catch {
      return null;
    }
  };

  const handlePress = (val: string) => {
    if (val === 'C') {
      setExpression('');
      setDisplay('0');
      return;
    }
    if (val === 'BACK') {
      const next = expression.slice(0, -1);
      setExpression(next);
      setDisplay(next || '0');
      return;
    }
    if (val === '=') {
      if (!expression) return;
      const res = safeEvaluate(expression);
      if (res !== null) {
        const record = `${expression} = ${res}`;
        setHistory((prev) => [record, ...prev].slice(0, 6));
        setDisplay(String(res));
        setExpression(String(res));
      } else {
        setDisplay('ভুল হিসাব');
      }
      return;
    }

    const operators = ['+', '-', '×', '÷'];
    const lastChar = expression.slice(-1);
    if (operators.includes(val) && (expression === '' || operators.includes(lastChar))) {
      if (expression !== '' && operators.includes(lastChar)) {
        const replaced = expression.slice(0, -1) + val;
        setExpression(replaced);
        setDisplay(replaced);
      }
      return;
    }

    const next = expression + val;
    setExpression(next);
    setDisplay(next);
  };

  const numericValue = (() => {
    const evaluated = safeEvaluate(expression || display);
    if (evaluated !== null && evaluated > 0) return Math.round(evaluated);
    const parsed = Number(display);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  })();

  const buttons = [
    ['C', '÷', '×', 'BACK'],
    ['7', '8', '9', '-'],
    ['4', '5', '6', '+'],
    ['1', '2', '3', '%'],
    ['0', '00', '.', '='],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="হিসাব ক্যালকুলেটর"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[94dvh] flex flex-col pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">হিসাব ক্যালকুলেটর</h3>
            <p className="text-xs text-slate-500">হিসাব করে সরাসরি খাতায় যোগ করুন</p>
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

        <div className="overflow-y-auto flex-1">
          {/* Display Screen */}
          <div className="bg-slate-900 text-white px-5 py-4 sm:py-5">
            {history.length > 0 && (
              <div className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-400 overflow-x-auto no-scrollbar whitespace-nowrap">
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>{history[0]}</span>
              </div>
            )}
            <div className="text-right font-mono-num text-3xl sm:text-4xl font-bold tracking-tight truncate">
              {display}
            </div>
            <div className="text-right text-xs text-emerald-400 font-mono-num mt-1">
              {numericValue > 0 ? `ব্যবহারযোগ্য পরিমাণ: ৳ ${numericValue.toLocaleString('en-IN')}` : 'সংখ্যা লিখুন'}
            </div>
          </div>

          {/* Keypad */}
          <div className="p-3.5 sm:p-4 bg-slate-50 grid grid-cols-4 gap-2 sm:gap-2.5">
            {buttons.flat().map((btn) => {
              const isOp = ['÷', '×', '-', '+', '%'].includes(btn);
              const isEq = btn === '=';
              const isClear = btn === 'C';
              const isBack = btn === 'BACK';

              return (
                <button
                  key={btn}
                  type="button"
                  onClick={() => handlePress(btn)}
                  className={`min-h-[50px] sm:min-h-[52px] rounded-2xl font-mono-num text-lg font-bold flex items-center justify-center active:scale-[0.96] transition-all ${
                    isEq
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                      : isClear
                      ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                      : isBack
                      ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                      : isOp
                      ? 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                      : 'bg-white text-slate-900 border border-slate-200 hover:bg-slate-100 shadow-2xs'
                  }`}
                >
                  {isBack ? <Delete className="w-5 h-5" /> : isEq ? <Equal className="w-5 h-5" /> : btn}
                </button>
              );
            })}
          </div>

          {/* Direct Send-to-Ledger Actions */}
          <div className="p-4 bg-white border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-600 mb-2.5">
            হিসাবের ফলাফল সরাসরি যোগ করুন:
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={numericValue <= 0}
              onClick={() => onUseAmountForTransaction('income', numericValue)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold px-3 py-2 hover:bg-emerald-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              আয়ে যোগ করুন
            </button>
            <button
              type="button"
              disabled={numericValue <= 0}
              onClick={() => onUseAmountForTransaction('expense', numericValue)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold px-3 py-2 hover:bg-rose-700 transition-colors"
            >
              <TrendingDown className="w-4 h-4" />
              ব্যয়ে যোগ করুন
            </button>
            <button
              type="button"
              disabled={numericValue <= 0}
              onClick={() => onUseAmountForParty('creditor', numericValue)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold px-3 py-2 hover:bg-amber-700 transition-colors"
            >
              <UserMinus className="w-4 h-4" />
              পাওনাদার যোগ
            </button>
            <button
              type="button"
              disabled={numericValue <= 0}
              onClick={() => onUseAmountForParty('debtor', numericValue)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold px-3 py-2 hover:bg-indigo-700 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              দেনাদার যোগ
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
