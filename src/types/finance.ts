export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  category: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  isOverBudgetOverride?: boolean;
  createdAt: string;
}

export type PartyType = 'creditor' | 'debtor';

export type PersonTxDirection = 'gave' | 'took';

export interface PartyTransaction {
  id: string;
  direction: PersonTxDirection; // 'gave' = আমি দিয়েছি, 'took' = আমি নিয়েছি
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  isOverBudgetOverride?: boolean;
  createdAt: string;
}

export interface PartyRecord {
  id: string;
  partyType: PartyType; // 'creditor' = পাওনাদার (I owe them), 'debtor' = দেনাদার (They owe me)
  name: string;
  phone?: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string; // YYYY-MM-DD (কত তারিখ পর্যন্ত লিমিটেশন)
  note?: string;
  alarmEnabled: boolean;
  alarmTime?: string; // HH:mm
  isSettled: boolean;
  history?: PartyTransaction[];
  createdAt: string;
}

export interface AlarmReminder {
  id: string;
  title: string;
  description: string;
  datetime: string; // YYYY-MM-DDTHH:mm
  category: 'creditor' | 'debtor' | 'budget' | 'custom';
  linkedPartyId?: string;
  soundEnabled: boolean;
  isCompleted: boolean;
  lastTriggeredAt?: string;
  snoozedUntil?: string;
}

export type BudgetPlanGroup = 'essential' | 'debt' | 'daily' | 'savings' | 'lifestyle';

export interface BudgetPlanItem {
  id: string;
  title: string;
  amount: number;
  group: BudgetPlanGroup;
}

export interface BudgetSettings {
  blockerEnabled: boolean;
  blockerThresholdPercent: number; // default 100 (% of income)
  periodEndDate: string; // YYYY-MM-DD (কত তারিখ পর্যন্ত বাজেট লিমিটেশন)
  soundEnabled: boolean;
  savingsTargetAmount: number;
  dailySpendingLimitOverride: number | null;
}

export interface LedgerState {
  workspaceId: string;
  transactions: Transaction[];
  parties: PartyRecord[];
  alarms: AlarmReminder[];
  settings: BudgetSettings;
  budgetPlan?: BudgetPlanItem[];
  updatedAt: string;
}

export type PendingExpenseAction =
  | {
      kind: 'transaction';
      payload: Omit<Transaction, 'id' | 'createdAt'>;
    }
  | {
      kind: 'pay_creditor';
      partyId: string;
      partyName: string;
      payAmount: number;
    }
  | {
      kind: 'person_gave';
      partyId: string;
      partyName: string;
      amount: number;
      date: string;
      note?: string;
    }
  | {
      kind: 'add_creditor';
      partyInput: Omit<PartyRecord, 'id' | 'isSettled' | 'createdAt'>;
    }
  | {
      kind: 'person_took';
      partyId: string;
      partyName: string;
      amount: number;
      date: string;
      note?: string;
      syncToMainLedger: boolean;
    };

export interface BlockerPromptState {
  pendingAction: PendingExpenseAction;
  totalIncome: number;
  totalExpense: number;
  attemptedAmount: number;
  maxAllowedTotal: number;
  excessAmount: number;
  projectedPercent: number;
}

export interface AppNotificationItem {
  id: string;
  title: string;
  message: string;
  level: 'danger' | 'warning' | 'info' | 'success';
  category: 'blocker' | 'creditor' | 'debtor' | 'alarm' | 'deadline';
  dateLabel: string;
  actionTab?: 'overview' | 'transactions' | 'parties' | 'alarms';
}
