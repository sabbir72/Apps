export interface PartyHistoryItemDoc {
  id: string;
  direction: 'gave' | 'took';
  amount: number;
  date: string;
  note?: string;
  isOverBudgetOverride?: boolean;
  createdAt: string;
}

export interface TransactionDoc {
  id: string;
  type: 'income' | 'expense';
  title: string;
  category: string;
  amount: number;
  date: string;
  note?: string;
  isOverBudgetOverride?: boolean;
  createdAt: string;
}

export interface PartyDoc {
  id: string;
  partyType: 'creditor' | 'debtor';
  name: string;
  phone?: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  note?: string;
  alarmEnabled: boolean;
  alarmTime?: string;
  isSettled: boolean;
  history: PartyHistoryItemDoc[];
  createdAt: string;
}

export interface AlarmDoc {
  id: string;
  title: string;
  description: string;
  datetime: string;
  category: 'creditor' | 'debtor' | 'budget' | 'custom';
  linkedPartyId?: string;
  soundEnabled: boolean;
  isCompleted: boolean;
  lastTriggeredAt?: string;
  snoozedUntil?: string;
}

export interface BudgetSettingsDoc {
  blockerEnabled: boolean;
  blockerThresholdPercent: number;
  periodEndDate: string;
  soundEnabled: boolean;
  savingsTargetAmount: number;
  dailySpendingLimitOverride: number | null;
}

export interface BudgetPlanItemDoc {
  id: string;
  title: string;
  amount: number;
  group: 'essential' | 'debt' | 'daily' | 'savings' | 'lifestyle';
}

export interface LedgerSummaryDoc {
  totalIncome: number;
  cashExpense: number;
  totalPayable: number;
  totalExpense: number;
  totalReceivable: number;
  remainingBalance: number;
}

export interface StoredLedgerDocument {
  schemaVersion: number;
  workspaceId: string;
  transactions: TransactionDoc[];
  parties: PartyDoc[];
  alarms: AlarmDoc[];
  settings: BudgetSettingsDoc;
  budgetPlan?: BudgetPlanItemDoc[];
  summary: LedgerSummaryDoc;
  updatedAt: string;
}

function asCleanString(val: unknown, fallback = '', maxLen = 500): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function asOptionalString(val: unknown, maxLen = 500): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : undefined;
}

function asFiniteNumber(val: unknown, fallback = 0, min = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, num);
}

function asBoolean(val: unknown, fallback = false): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function defaultTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizePartyHistory(raw: unknown): PartyHistoryItemDoc[] {
  if (!Array.isArray(raw)) return [];
  const items: PartyHistoryItemDoc[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const direction = obj.direction === 'took' ? 'took' : 'gave';
    const doc: PartyHistoryItemDoc = {
      id: asCleanString(obj.id, `pt-${Date.now()}-${items.length}`, 80),
      direction,
      amount: asFiniteNumber(obj.amount, 0, 0),
      date: asCleanString(obj.date, defaultTodayISO(), 20),
      createdAt: asCleanString(obj.createdAt, new Date().toISOString(), 40),
    };
    const note = asOptionalString(obj.note, 500);
    if (note) doc.note = note;
    if (obj.isOverBudgetOverride === true) doc.isOverBudgetOverride = true;
    items.push(doc);
  }
  return items;
}

export function normalizeLedgerDocument(
  cleanId: string,
  payload: Record<string, unknown>,
  preserveUpdatedAt = false
): StoredLedgerDocument {
  const rawTransactions = Array.isArray(payload.transactions) ? payload.transactions : [];
  const transactions: TransactionDoc[] = [];

  for (const item of rawTransactions) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const tx: TransactionDoc = {
      id: asCleanString(obj.id, `tx-${Date.now()}-${transactions.length}`, 80),
      type: obj.type === 'income' ? 'income' : 'expense',
      title: asCleanString(obj.title, 'হিসাব', 200),
      category: asCleanString(obj.category, 'অন্যান্য', 100),
      amount: asFiniteNumber(obj.amount, 0, 0),
      date: asCleanString(obj.date, defaultTodayISO(), 20),
      createdAt: asCleanString(obj.createdAt, new Date().toISOString(), 40),
    };
    const note = asOptionalString(obj.note, 500);
    if (note) tx.note = note;
    if (obj.isOverBudgetOverride === true) tx.isOverBudgetOverride = true;
    transactions.push(tx);
  }

  const rawParties = Array.isArray(payload.parties) ? payload.parties : [];
  const parties: PartyDoc[] = [];

  for (const item of rawParties) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const rawHistory = normalizePartyHistory(obj.history);
    let partyType: 'creditor' | 'debtor' = obj.partyType === 'debtor' ? 'debtor' : 'creditor';
    let totalAmount = asFiniteNumber(obj.totalAmount, 0, 0);
    let paidAmount = asFiniteNumber(obj.paidAmount, 0, 0);
    let isSettled = asBoolean(obj.isSettled, paidAmount >= totalAmount);

    if (rawHistory.length > 0) {
      const totalGave = rawHistory
        .filter((h) => h.direction === 'gave')
        .reduce((sum, h) => sum + h.amount, 0);
      const totalTook = rawHistory
        .filter((h) => h.direction === 'took')
        .reduce((sum, h) => sum + h.amount, 0);
      const net = totalGave - totalTook;
      if (net > 0) {
        partyType = 'debtor';
        totalAmount = totalGave;
        paidAmount = totalTook;
        isSettled = false;
      } else if (net < 0) {
        partyType = 'creditor';
        totalAmount = totalTook;
        paidAmount = totalGave;
        isSettled = false;
      } else {
        const settledTotal = Math.max(totalGave, totalTook);
        totalAmount = settledTotal;
        paidAmount = settledTotal;
        isSettled = true;
      }
    }

    const party: PartyDoc = {
      id: asCleanString(obj.id, `party-${Date.now()}-${parties.length}`, 80),
      partyType,
      name: asCleanString(obj.name, 'অজানা ব্যক্তি', 200),
      totalAmount,
      paidAmount,
      dueDate: asCleanString(obj.dueDate, defaultTodayISO(), 20),
      alarmEnabled: asBoolean(obj.alarmEnabled, false),
      isSettled,
      history: rawHistory,
      createdAt: asCleanString(obj.createdAt, new Date().toISOString(), 40),
    };
    const phone = asOptionalString(obj.phone, 40);
    if (phone) party.phone = phone;
    const note = asOptionalString(obj.note, 500);
    if (note) party.note = note;
    const alarmTime = asOptionalString(obj.alarmTime, 10);
    if (alarmTime) party.alarmTime = alarmTime;
    parties.push(party);
  }

  const rawAlarms = Array.isArray(payload.alarms) ? payload.alarms : [];
  const alarms: AlarmDoc[] = [];

  for (const item of rawAlarms) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const cat =
      obj.category === 'creditor' ||
      obj.category === 'debtor' ||
      obj.category === 'budget' ||
      obj.category === 'custom'
        ? obj.category
        : 'custom';
    const alarm: AlarmDoc = {
      id: asCleanString(obj.id, `alarm-${Date.now()}-${alarms.length}`, 80),
      title: asCleanString(obj.title, 'অ্যালার্ম', 200),
      description: asCleanString(obj.description, '', 500),
      datetime: asCleanString(obj.datetime, new Date().toISOString().slice(0, 16), 30),
      category: cat,
      soundEnabled: asBoolean(obj.soundEnabled, true),
      isCompleted: asBoolean(obj.isCompleted, false),
    };
    const linkedPartyId = asOptionalString(obj.linkedPartyId, 80);
    if (linkedPartyId) alarm.linkedPartyId = linkedPartyId;
    const lastTriggeredAt = asOptionalString(obj.lastTriggeredAt, 40);
    if (lastTriggeredAt) alarm.lastTriggeredAt = lastTriggeredAt;
    const snoozedUntil = asOptionalString(obj.snoozedUntil, 40);
    if (snoozedUntil) alarm.snoozedUntil = snoozedUntil;
    alarms.push(alarm);
  }

  const rawSettings =
    payload.settings && typeof payload.settings === 'object' && !Array.isArray(payload.settings)
      ? (payload.settings as Record<string, unknown>)
      : {};

  const thresholdRaw = asFiniteNumber(rawSettings.blockerThresholdPercent, 100, 10);
  const settings: BudgetSettingsDoc = {
    blockerEnabled: asBoolean(rawSettings.blockerEnabled, true),
    blockerThresholdPercent: Math.min(200, thresholdRaw),
    periodEndDate: asCleanString(rawSettings.periodEndDate, defaultTodayISO(), 20),
    soundEnabled: asBoolean(rawSettings.soundEnabled, true),
    savingsTargetAmount: asFiniteNumber(rawSettings.savingsTargetAmount, 0, 0),
    dailySpendingLimitOverride:
      typeof rawSettings.dailySpendingLimitOverride === 'number'
        ? asFiniteNumber(rawSettings.dailySpendingLimitOverride, 0, 0)
        : null,
  };

  const updatedAt =
    preserveUpdatedAt && typeof payload.updatedAt === 'string' && payload.updatedAt
      ? payload.updatedAt
      : new Date().toISOString();

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const cashExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalPayable = parties
    .filter((p) => p.partyType === 'creditor' && !p.isSettled)
    .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0);
  const totalExpense = cashExpense + totalPayable;
  const totalReceivable = parties
    .filter((p) => p.partyType === 'debtor' && !p.isSettled)
    .reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0);
  const remainingBalance = totalIncome - totalExpense;

  const validGroups = new Set(['essential', 'debt', 'daily', 'savings', 'lifestyle']);
  let budgetPlan: BudgetPlanItemDoc[] | undefined;
  if (Array.isArray(payload.budgetPlan)) {
    budgetPlan = [];
    for (const entry of payload.budgetPlan.slice(0, 60)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const obj = entry as Record<string, unknown>;
      const rawGroup = typeof obj.group === 'string' && validGroups.has(obj.group) ? obj.group : 'essential';
      const title = asCleanString(obj.title, '', 120).trim();
      if (!title) continue;
      budgetPlan.push({
        id: asCleanString(obj.id, `bp-${Date.now()}-${budgetPlan.length}`, 80),
        title,
        amount: asFiniteNumber(obj.amount, 0, 0),
        group: rawGroup as BudgetPlanItemDoc['group'],
      });
    }
  }

  return {
    schemaVersion: 1,
    workspaceId: cleanId,
    transactions,
    parties,
    alarms,
    settings,
    ...(budgetPlan !== undefined ? { budgetPlan } : {}),
    summary: {
      totalIncome,
      cashExpense,
      totalPayable,
      totalExpense,
      totalReceivable,
      remainingBalance,
    },
    updatedAt,
  };
}

export function buildWorkspaceCollectionValidator(): Record<string, unknown> {
  return {
    $jsonSchema: {
      bsonType: 'object',
      required: ['workspaceId', 'transactions', 'parties', 'alarms', 'settings', 'updatedAt'],
      properties: {
        _id: { bsonType: 'objectId' },
        schemaVersion: { bsonType: 'number' },
        workspaceId: { bsonType: 'string', minLength: 3, maxLength: 40 },
        updatedAt: { bsonType: 'string' },
        summary: {
          bsonType: 'object',
          properties: {
            totalIncome: { bsonType: 'number' },
            cashExpense: { bsonType: 'number' },
            totalPayable: { bsonType: 'number' },
            totalExpense: { bsonType: 'number' },
            totalReceivable: { bsonType: 'number' },
            remainingBalance: { bsonType: 'number' },
          },
        },
        settings: {
          bsonType: 'object',
          required: [
            'blockerEnabled',
            'blockerThresholdPercent',
            'periodEndDate',
            'soundEnabled',
            'savingsTargetAmount',
            'dailySpendingLimitOverride',
          ],
          properties: {
            blockerEnabled: { bsonType: 'bool' },
            blockerThresholdPercent: { bsonType: 'number', minimum: 10, maximum: 200 },
            periodEndDate: { bsonType: 'string' },
            soundEnabled: { bsonType: 'bool' },
            savingsTargetAmount: { bsonType: 'number', minimum: 0 },
            dailySpendingLimitOverride: { bsonType: ['number', 'null'], minimum: 0 },
          },
        },
        transactions: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['id', 'type', 'title', 'category', 'amount', 'date', 'createdAt'],
            properties: {
              id: { bsonType: 'string' },
              type: { enum: ['income', 'expense'] },
              title: { bsonType: 'string' },
              category: { bsonType: 'string' },
              amount: { bsonType: 'number', minimum: 0 },
              date: { bsonType: 'string' },
              note: { bsonType: 'string' },
              isOverBudgetOverride: { bsonType: 'bool' },
              createdAt: { bsonType: 'string' },
            },
          },
        },
        parties: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: [
              'id',
              'partyType',
              'name',
              'totalAmount',
              'paidAmount',
              'dueDate',
              'alarmEnabled',
              'isSettled',
              'createdAt',
            ],
            properties: {
              id: { bsonType: 'string' },
              partyType: { enum: ['creditor', 'debtor'] },
              name: { bsonType: 'string' },
              phone: { bsonType: 'string' },
              totalAmount: { bsonType: 'number', minimum: 0 },
              paidAmount: { bsonType: 'number', minimum: 0 },
              dueDate: { bsonType: 'string' },
              note: { bsonType: 'string' },
              alarmEnabled: { bsonType: 'bool' },
              alarmTime: { bsonType: 'string' },
              isSettled: { bsonType: 'bool' },
              history: {
                bsonType: 'array',
                items: {
                  bsonType: 'object',
                  required: ['id', 'direction', 'amount', 'date', 'createdAt'],
                  properties: {
                    id: { bsonType: 'string' },
                    direction: { enum: ['gave', 'took'] },
                    amount: { bsonType: 'number', minimum: 0 },
                    date: { bsonType: 'string' },
                    note: { bsonType: 'string' },
                    isOverBudgetOverride: { bsonType: 'bool' },
                    createdAt: { bsonType: 'string' },
                  },
                },
              },
              createdAt: { bsonType: 'string' },
            },
          },
        },
        alarms: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['id', 'title', 'description', 'datetime', 'category', 'soundEnabled', 'isCompleted'],
            properties: {
              id: { bsonType: 'string' },
              title: { bsonType: 'string' },
              description: { bsonType: 'string' },
              datetime: { bsonType: 'string' },
              category: { enum: ['creditor', 'debtor', 'budget', 'custom'] },
              linkedPartyId: { bsonType: 'string' },
              soundEnabled: { bsonType: 'bool' },
              isCompleted: { bsonType: 'bool' },
              lastTriggeredAt: { bsonType: 'string' },
              snoozedUntil: { bsonType: 'string' },
            },
          },
        },
        budgetPlan: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['id', 'title', 'amount', 'group'],
            properties: {
              id: { bsonType: 'string' },
              title: { bsonType: 'string' },
              amount: { bsonType: 'number', minimum: 0 },
              group: { enum: ['essential', 'debt', 'daily', 'savings', 'lifestyle'] },
            },
          },
        },
      },
    },
  };
}

export const TRANSACTIONS_SCHEMA_VALIDATOR: Record<string, unknown> = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['workspaceId', 'id', 'type', 'title', 'category', 'amount', 'date', 'createdAt', 'updatedAt'],
    properties: {
      _id: { bsonType: 'objectId' },
      workspaceId: { bsonType: 'string', minLength: 3, maxLength: 40 },
      id: { bsonType: 'string' },
      type: { enum: ['income', 'expense'] },
      title: { bsonType: 'string' },
      category: { bsonType: 'string' },
      amount: { bsonType: 'number', minimum: 0 },
      date: { bsonType: 'string' },
      note: { bsonType: 'string' },
      isOverBudgetOverride: { bsonType: 'bool' },
      createdAt: { bsonType: 'string' },
      updatedAt: { bsonType: 'string' },
    },
  },
};

export const PARTIES_SCHEMA_VALIDATOR: Record<string, unknown> = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'workspaceId',
      'id',
      'partyType',
      'name',
      'totalAmount',
      'paidAmount',
      'dueDate',
      'alarmEnabled',
      'isSettled',
      'history',
      'createdAt',
      'updatedAt',
    ],
    properties: {
      _id: { bsonType: 'objectId' },
      workspaceId: { bsonType: 'string', minLength: 3, maxLength: 40 },
      id: { bsonType: 'string' },
      partyType: { enum: ['creditor', 'debtor'] },
      name: { bsonType: 'string' },
      phone: { bsonType: 'string' },
      totalAmount: { bsonType: 'number', minimum: 0 },
      paidAmount: { bsonType: 'number', minimum: 0 },
      dueDate: { bsonType: 'string' },
      note: { bsonType: 'string' },
      alarmEnabled: { bsonType: 'bool' },
      alarmTime: { bsonType: 'string' },
      isSettled: { bsonType: 'bool' },
      history: {
        bsonType: 'array',
        items: {
          bsonType: 'object',
          required: ['id', 'direction', 'amount', 'date', 'createdAt'],
          properties: {
            id: { bsonType: 'string' },
            direction: { enum: ['gave', 'took'] },
            amount: { bsonType: 'number', minimum: 0 },
            date: { bsonType: 'string' },
            note: { bsonType: 'string' },
            isOverBudgetOverride: { bsonType: 'bool' },
            createdAt: { bsonType: 'string' },
          },
        },
      },
      createdAt: { bsonType: 'string' },
      updatedAt: { bsonType: 'string' },
    },
  },
};

export const ALARMS_SCHEMA_VALIDATOR: Record<string, unknown> = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'workspaceId',
      'id',
      'title',
      'description',
      'datetime',
      'category',
      'soundEnabled',
      'isCompleted',
      'updatedAt',
    ],
    properties: {
      _id: { bsonType: 'objectId' },
      workspaceId: { bsonType: 'string', minLength: 3, maxLength: 40 },
      id: { bsonType: 'string' },
      title: { bsonType: 'string' },
      description: { bsonType: 'string' },
      datetime: { bsonType: 'string' },
      category: { enum: ['creditor', 'debtor', 'budget', 'custom'] },
      linkedPartyId: { bsonType: 'string' },
      soundEnabled: { bsonType: 'bool' },
      isCompleted: { bsonType: 'bool' },
      lastTriggeredAt: { bsonType: 'string' },
      snoozedUntil: { bsonType: 'string' },
      updatedAt: { bsonType: 'string' },
    },
  },
};

export const SETTINGS_SCHEMA_VALIDATOR: Record<string, unknown> = {
  $jsonSchema: {
    bsonType: 'object',
    required: [
      'workspaceId',
      'blockerEnabled',
      'blockerThresholdPercent',
      'periodEndDate',
      'soundEnabled',
      'savingsTargetAmount',
      'dailySpendingLimitOverride',
      'updatedAt',
    ],
    properties: {
      _id: { bsonType: 'objectId' },
      workspaceId: { bsonType: 'string', minLength: 3, maxLength: 40 },
      blockerEnabled: { bsonType: 'bool' },
      blockerThresholdPercent: { bsonType: 'number', minimum: 10, maximum: 200 },
      periodEndDate: { bsonType: 'string' },
      soundEnabled: { bsonType: 'bool' },
      savingsTargetAmount: { bsonType: 'number', minimum: 0 },
      dailySpendingLimitOverride: { bsonType: ['number', 'null'], minimum: 0 },
      updatedAt: { bsonType: 'string' },
    },
  },
};
