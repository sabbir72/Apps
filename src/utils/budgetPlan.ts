import type { BudgetPlanGroup, BudgetPlanItem } from '../types/finance';

export const DEFAULT_BUDGET_PLAN: BudgetPlanItem[] = [
  { id: 'bp-family', title: 'পরিবারকে দেওয়া', amount: 15000, group: 'essential' },
  { id: 'bp-debt', title: 'ঋণ পরিশোধ', amount: 10000, group: 'debt' },
  { id: 'bp-food', title: 'খাবার ও নাস্তা', amount: 3000, group: 'daily' },
  { id: 'bp-transport', title: 'যাতায়াত', amount: 3000, group: 'daily' },
  { id: 'bp-telecom', title: 'মোবাইল ও ইন্টারনেট', amount: 1000, group: 'daily' },
  { id: 'bp-personal', title: 'ব্যক্তিগত খরচ', amount: 2000, group: 'daily' },
  { id: 'bp-medical', title: 'চিকিৎসা ও অন্যান্য', amount: 2000, group: 'essential' },
  { id: 'bp-emergency', title: 'জরুরি ফান্ড', amount: 4000, group: 'savings' },
  { id: 'bp-savings', title: 'ভবিষ্যৎ সঞ্চয়', amount: 3000, group: 'savings' },
  { id: 'bp-entertainment', title: 'বিনোদন', amount: 2000, group: 'lifestyle' },
];

export const BUDGET_GROUP_META: Record<
  BudgetPlanGroup,
  { label: string; shortLabel: string; barColor: string; dotColor: string; textColor: string }
> = {
  essential: {
    label: 'পরিবার ও প্রয়োজনীয়',
    shortLabel: 'প্রয়োজনীয়',
    barColor: 'bg-teal-600',
    dotColor: 'bg-teal-600',
    textColor: 'text-teal-800',
  },
  debt: {
    label: 'ঋণ পরিশোধ',
    shortLabel: 'ঋণ',
    barColor: 'bg-rose-600',
    dotColor: 'bg-rose-600',
    textColor: 'text-rose-800',
  },
  daily: {
    label: 'দৈনন্দিন খরচ',
    shortLabel: 'দৈনন্দিন',
    barColor: 'bg-sky-600',
    dotColor: 'bg-sky-600',
    textColor: 'text-sky-800',
  },
  savings: {
    label: 'সঞ্চয় ও ফান্ড',
    shortLabel: 'সঞ্চয়',
    barColor: 'bg-emerald-600',
    dotColor: 'bg-emerald-600',
    textColor: 'text-emerald-800',
  },
  lifestyle: {
    label: 'বিনোদন ও জীবনযাপন',
    shortLabel: 'বিনোদন',
    barColor: 'bg-amber-500',
    dotColor: 'bg-amber-500',
    textColor: 'text-amber-800',
  },
};

export function cloneDefaultBudgetPlan(): BudgetPlanItem[] {
  return DEFAULT_BUDGET_PLAN.map((item) => ({ ...item }));
}
