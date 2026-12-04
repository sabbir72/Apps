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

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
  return `৳ ${formatted}`;
}

export function formatDateBn(dateStr: string): string {
  if (!dateStr) return 'তারিখ নেই';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(monthIdx) || Number.isNaN(day)) return dateStr;
  const monthName = BN_MONTHS[monthIdx] || '';
  return `${day} ${monthName} ${year}`;
}

export function formatDateTimeBn(dateTimeStr: string): string {
  if (!dateTimeStr) return '';
  const [datePart, timePart] = dateTimeStr.split('T');
  const dateBn = formatDateBn(datePart);
  if (!timePart) return dateBn;
  const [hhStr, mmStr] = timePart.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr || 0);
  if (Number.isNaN(hh)) return dateBn;
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  const mmPadded = String(mm).padStart(2, '0');
  return `${dateBn} · ${hour12}:${mmPadded} ${period}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getEndOfMonthISO(): string {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const y = lastDay.getFullYear();
  const m = String(lastDay.getMonth() + 1).padStart(2, '0');
  const d = String(lastDay.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toLocalDateTimeInput(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function addMinutesToLocalDateTime(minutes: number, fromDate: Date = new Date()): string {
  const target = new Date(fromDate.getTime() + minutes * 60 * 1000);
  return toLocalDateTimeInput(target);
}

export interface DeadlineStatus {
  daysLeft: number;
  label: string;
  shortLabel: string;
  urgency: 'overdue' | 'today' | 'soon' | 'safe';
}

export function getDeadlineStatus(dueDateStr: string): DeadlineStatus {
  if (!dueDateStr) {
    return {
      daysLeft: 999,
      label: 'কোনো শেষ তারিখ নেই',
      shortLabel: 'তারিখ নেই',
      urgency: 'safe',
    };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [y, m, d] = dueDateStr.split('T')[0].split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  target.setHours(0, 0, 0, 0);

  const diffMs = target.getTime() - today.getTime();
  const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    const overdueDays = Math.abs(daysLeft);
    return {
      daysLeft,
      label: `${overdueDays} দিন মেয়াদ উত্তীর্ণ হয়েছে`,
      shortLabel: `${overdueDays} দিন দেরি`,
      urgency: 'overdue',
    };
  }
  if (daysLeft === 0) {
    return {
      daysLeft: 0,
      label: 'আজই শেষ দিন (লিমিটেশন শেষ)',
      shortLabel: 'আজ শেষ দিন',
      urgency: 'today',
    };
  }
  if (daysLeft <= 3) {
    return {
      daysLeft,
      label: `আর মাত্র ${daysLeft} দিন বাকি`,
      shortLabel: `বাকি ${daysLeft} দিন`,
      urgency: 'soon',
    };
  }
  return {
    daysLeft,
    label: `আর ${daysLeft} দিন বাকি আছে`,
    shortLabel: `বাকি ${daysLeft} দিন`,
    urgency: 'safe',
  };
}
