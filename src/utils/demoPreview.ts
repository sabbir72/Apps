import type { LedgerState } from '../types/finance';
import { addDaysISO, getEndOfMonthISO, getTodayISO, toLocalDateTimeInput } from './formatters';
import { cloneDefaultBudgetPlan } from './budgetPlan';

export function createDemoPreviewLedger(workspaceId: string): LedgerState {
  const today = getTodayISO();
  const yesterday = addDaysISO(-1);
  const twoDaysAgo = addDaysISO(-2);
  const nowIso = new Date().toISOString();

  return {
    workspaceId,
    transactions: [
      {
        id: 'demo-inc-1',
        type: 'income',
        title: 'মাসিক বেতন (ডেমো)',
        category: 'বেতন',
        amount: 45000,
        date: twoDaysAgo,
        createdAt: nowIso,
      },
      {
        id: 'demo-exp-1',
        type: 'expense',
        title: 'পরিবারকে দেওয়া',
        category: 'পরিবারকে দেওয়া',
        amount: 10000,
        date: yesterday,
        createdAt: nowIso,
      },
      {
        id: 'demo-exp-2',
        type: 'expense',
        title: 'খাবার ও নাস্তা',
        category: 'খাবার ও নাস্তা',
        amount: 1200,
        date: today,
        createdAt: nowIso,
      },
      {
        id: 'demo-exp-3',
        type: 'expense',
        title: 'যাতায়াত',
        category: 'যাতায়াত',
        amount: 850,
        date: today,
        createdAt: nowIso,
      },
      {
        id: 'demo-exp-4',
        type: 'expense',
        title: 'মোবাইল ও ইন্টারনেট',
        category: 'মোবাইল ও ইন্টারনেট',
        amount: 1000,
        date: yesterday,
        createdAt: nowIso,
      },
      {
        id: 'demo-exp-5',
        type: 'expense',
        title: 'ঋণ পরিশোধ',
        category: 'ঋণ পরিশোধ',
        amount: 5000,
        date: twoDaysAgo,
        createdAt: nowIso,
      },
    ],
    parties: [
      {
        id: 'demo-party-1',
        partyType: 'creditor',
        name: 'রহিম ভাই (ডেমো)',
        totalAmount: 5000,
        paidAmount: 0,
        dueDate: addDaysISO(5),
        alarmEnabled: true,
        alarmTime: '10:00',
        isSettled: false,
        history: [
          {
            id: 'demo-ph-1',
            direction: 'took',
            amount: 5000,
            date: twoDaysAgo,
            note: 'ডেমো পাওনাদার এন্ট্রি',
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
      },
      {
        id: 'demo-party-2',
        partyType: 'debtor',
        name: 'করিম সাহেব (ডেমো)',
        totalAmount: 3000,
        paidAmount: 0,
        dueDate: addDaysISO(7),
        alarmEnabled: true,
        alarmTime: '11:00',
        isSettled: false,
        history: [
          {
            id: 'demo-ph-2',
            direction: 'gave',
            amount: 3000,
            date: yesterday,
            note: 'ডেমো দেনাদার এন্ট্রি',
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
      },
    ],
    alarms: [
      {
        id: 'demo-alarm-1',
        title: 'মাসিক বাজেট পর্যালোচনা (ডেমো)',
        description: 'খরচের বিবরণ ও বাকি টাকা যাচাই করুন',
        datetime: toLocalDateTimeInput(new Date(Date.now() + 2 * 60 * 60 * 1000)),
        category: 'budget',
        soundEnabled: true,
        isCompleted: false,
      },
    ],
    settings: {
      blockerEnabled: true,
      blockerThresholdPercent: 100,
      periodEndDate: getEndOfMonthISO(),
      soundEnabled: true,
      savingsTargetAmount: 7000,
      dailySpendingLimitOverride: null,
    },
    budgetPlan: cloneDefaultBudgetPlan(),
    updatedAt: nowIso,
  };
}
