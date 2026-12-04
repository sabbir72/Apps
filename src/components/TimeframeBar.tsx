import React from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import type { TimePeriod } from '../utils/periodFilter';
import { getPeriodRange, shiftAnchorDate } from '../utils/periodFilter';
import { getTodayISO } from '../utils/formatters';

interface TimeframeBarProps {
  period: TimePeriod;
  anchorDate: string;
  onChangePeriod: (period: TimePeriod) => void;
  onChangeAnchorDate: (dateISO: string) => void;
}

const PERIOD_OPTIONS: { id: TimePeriod; label: string }[] = [
  { id: 'day', label: 'দিন' },
  { id: 'week', label: 'সপ্তাহ' },
  { id: 'month', label: 'মাস' },
  { id: 'year', label: 'বছর' },
  { id: 'all', label: 'সর্বমোট' },
];

export const TimeframeBar: React.FC<TimeframeBarProps> = ({
  period,
  anchorDate,
  onChangePeriod,
  onChangeAnchorDate,
}) => {
  const range = getPeriodRange(period, anchorDate);
  const today = getTodayISO();

  return (
    <div className="rounded-3xl bg-white border border-slate-200 p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Segmented Period Selector */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-2xl overflow-x-auto">
        {PERIOD_OPTIONS.map((opt) => {
          const isActive = period === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangePeriod(opt.id)}
              className={`min-h-[40px] flex-1 sm:flex-initial px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Date Navigation */}
      {period !== 'all' ? (
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => onChangeAnchorDate(shiftAnchorDate(period, anchorDate, -1))}
            aria-label="আগের সময়"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 px-2 min-w-0">
            <Calendar className="w-4 h-4 text-emerald-600 shrink-0 hidden sm:block" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              {range.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {anchorDate !== today && (
              <button
                type="button"
                onClick={() => onChangeAnchorDate(today)}
                className="min-h-[40px] px-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap"
              >
                আজ
              </button>
            )}
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => {
                if (e.target.value) onChangeAnchorDate(e.target.value);
              }}
              aria-label="তারিখ নির্বাচন করুন"
              className="min-h-[40px] w-[130px] rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1 text-xs font-mono-num text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={() => onChangeAnchorDate(shiftAnchorDate(period, anchorDate, 1))}
              aria-label="পরের সময়"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 px-2">
          <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>শুরু থেকে এখন পর্যন্ত সম্পূর্ণ হিসাব</span>
        </div>
      )}
    </div>
  );
};
