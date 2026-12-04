import type { LedgerState } from '../types/finance';
import { addDaysISO, getEndOfMonthISO, getTodayISO } from './formatters';
import { recalculatePartyFromHistory } from './partyMath';

const WORKSPACE_KEY = 'hisab_sathi_workspace_id';
const CACHE_PREFIX = 'hisab_sathi_cache_';

export function getOrCreateWorkspaceId(): string {
  if (typeof window === 'undefined') return 'hisab-default';
  const urlParams = new URLSearchParams(window.location.search);
  const paramId = urlParams.get('id');
  if (paramId && /^[a-zA-Z0-9_-]{3,40}$/.test(paramId)) {
    localStorage.setItem(WORKSPACE_KEY, paramId);
    return paramId;
  }
  const existing = localStorage.getItem(WORKSPACE_KEY);
  if (existing && /^[a-zA-Z0-9_-]{3,40}$/.test(existing)) {
    return existing;
  }
  const generated = `hisab-${Math.random().toString(36).slice(2, 8)}`;
  localStorage.setItem(WORKSPACE_KEY, generated);
  return generated;
}

export function setActiveWorkspaceId(newId: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(WORKSPACE_KEY, newId);
}

export function createEmptyLedger(workspaceId: string): LedgerState {
  return {
    workspaceId,
    transactions: [],
    parties: [],
    alarms: [],
    settings: {
      blockerEnabled: true,
      blockerThresholdPercent: 100,
      periodEndDate: getEndOfMonthISO(),
      soundEnabled: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function createSampleLedger(workspaceId: string): LedgerState {
  const today = getTodayISO();
  const soonDate = addDaysISO(2);
  const nextWeek = addDaysISO(7);
  const yesterday = addDaysISO(-1);
  const now = new Date();
  const inTwoMin = new Date(now.getTime() + 2 * 60 * 1000);
  const hh = String(inTwoMin.getHours()).padStart(2, '0');
  const mm = String(inTwoMin.getMinutes()).padStart(2, '0');

  return {
    workspaceId,
    transactions: [
      {
        id: 'tx-inc-1',
        type: 'income',
        title: 'মাসিক বেতন',
        category: 'বেতন',
        amount: 45000,
        date: today,
        note: 'মূল বেতন জমা হয়েছে',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'tx-inc-2',
        type: 'income',
        title: 'ফ্রিল্যান্সিং প্রজেক্ট',
        category: 'ফ্রিল্যান্সিং',
        amount: 12000,
        date: yesterday,
        note: 'ওয়েব ডিজাইন পেমেন্ট',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'tx-exp-1',
        type: 'expense',
        title: 'বাসা ভাড়া ও ইউটিলিটি',
        category: 'বাসা ভাড়া',
        amount: 18500,
        date: today,
        note: 'চলতি মাসের ভাড়া পরিশোধ',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'tx-exp-2',
        type: 'expense',
        title: 'মাসিক বাজার ও গ্রোসারি',
        category: 'বাজার',
        amount: 8200,
        date: yesterday,
        note: 'চাল, ডাল ও সবজি',
        createdAt: new Date().toISOString(),
      },
    ],
    parties: [
      {
        id: 'party-cred-1',
        partyType: 'creditor',
        name: 'রহিম স্টোর (মুদি বাকি)',
        phone: '01711-000111',
        totalAmount: 6500,
        paidAmount: 2000,
        dueDate: soonDate,
        note: 'মাসের বাজারের বাকি টাকা পরিশোধ করতে হবে',
        alarmEnabled: true,
        alarmTime: '10:00',
        isSettled: false,
        history: [
          {
            id: 'pt-1',
            direction: 'took',
            amount: 4000,
            date: yesterday,
            note: 'মাসিক চাল ও তেল বাকি নেওয়া',
            createdAt: new Date(Date.now() - 86400000).toISOString(),
          },
          {
            id: 'pt-2',
            direction: 'took',
            amount: 2500,
            date: today,
            note: 'অতিরিক্ত নিত্যপণ্য',
            createdAt: new Date(Date.now() - 3600000).toISOString(),
          },
          {
            id: 'pt-3',
            direction: 'gave',
            amount: 2000,
            date: today,
            note: 'আংশিক পরিশোধ করা হয়েছে',
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      },
      {
        id: 'party-cred-2',
        partyType: 'creditor',
        name: 'করিম সাহেব (হ্যান্ডলোন)',
        phone: '01812-333444',
        totalAmount: 10000,
        paidAmount: 0,
        dueDate: nextWeek,
        note: 'জরুরি প্রয়োজনে ধার নেওয়া হয়েছিল',
        alarmEnabled: true,
        alarmTime: '18:00',
        isSettled: false,
        history: [
          {
            id: 'pt-4',
            direction: 'took',
            amount: 10000,
            date: yesterday,
            note: 'হ্যান্ডলোন নেওয়া হয়েছিল',
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      },
      {
        id: 'party-debt-1',
        partyType: 'debtor',
        name: 'সুমন আহমেদ',
        phone: '01915-777888',
        totalAmount: 8000,
        paidAmount: 3000,
        dueDate: today,
        note: 'আজ বাকি ৫,০০০ টাকা ফেরত দেওয়ার কথা',
        alarmEnabled: true,
        alarmTime: `${hh}:${mm}`,
        isSettled: false,
        history: [
          {
            id: 'pt-5',
            direction: 'gave',
            amount: 8000,
            date: yesterday,
            note: 'ব্যবসায়িক কাজে ধার দেওয়া',
            createdAt: new Date(Date.now() - 86400000).toISOString(),
          },
          {
            id: 'pt-6',
            direction: 'took',
            amount: 3000,
            date: today,
            note: 'প্রথম কিস্তি ফেরত দিয়েছেন',
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      },
      {
        id: 'party-debt-2',
        partyType: 'debtor',
        name: 'তানভীর হাসান',
        phone: '01610-555666',
        totalAmount: 4500,
        paidAmount: 0,
        dueDate: yesterday,
        note: 'সময়সীমা পার হয়ে গেছে — দ্রুত যোগাযোগ করুন',
        alarmEnabled: true,
        alarmTime: '11:30',
        isSettled: false,
        history: [
          {
            id: 'pt-7',
            direction: 'gave',
            amount: 4500,
            date: yesterday,
            note: 'নগদ ধার দেওয়া',
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      },
    ],
    alarms: [
      {
        id: 'alarm-1',
        title: 'সুমন আহমেদের কাছ থেকে টাকা আদায়',
        description: 'বাকি ৳ 5,000 সংগ্রহের সময়সীমা আজ শেষ হচ্ছে।',
        datetime: `${today}T${hh}:${mm}`,
        category: 'debtor',
        linkedPartyId: 'party-debt-1',
        soundEnabled: true,
        isCompleted: false,
      },
      {
        id: 'alarm-2',
        title: 'রহিম স্টোর পরিশোধ রিমাইন্ডার',
        description: 'আর ২ দিন বাকি আছে ৳ 4,500 পরিশোধের জন্য।',
        datetime: `${soonDate}T10:00`,
        category: 'creditor',
        linkedPartyId: 'party-cred-1',
        soundEnabled: true,
        isCompleted: false,
      },
    ],
    settings: {
      blockerEnabled: true,
      blockerThresholdPercent: 100,
      periodEndDate: getEndOfMonthISO(),
      soundEnabled: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

function normalizeLoadedLedger(data: LedgerState): LedgerState {
  const normalizedParties = Array.isArray(data.parties)
    ? data.parties.map((party) => {
        if (party.history && party.history.length > 0) {
          return recalculatePartyFromHistory(party, party.history);
        }
        return party;
      })
    : [];

  return {
    ...data,
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    parties: normalizedParties,
    alarms: Array.isArray(data.alarms) ? data.alarms : [],
    settings: data.settings || {
      blockerEnabled: true,
      blockerThresholdPercent: 100,
      periodEndDate: getEndOfMonthISO(),
      soundEnabled: true,
    },
  };
}

export async function fetchLatestLedgerFromServer(workspaceId: string): Promise<{
  ok: boolean;
  exists: boolean;
  data: LedgerState | null;
}> {
  try {
    const res = await fetch(`/api/ledger/${encodeURIComponent(workspaceId)}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    if (!res.ok) {
      return { ok: false, exists: false, data: null };
    }
    const json = (await res.json()) as { exists: boolean; data: LedgerState | null };
    if (json.exists && json.data) {
      const normalized = normalizeLoadedLedger(json.data);
      try {
        localStorage.setItem(`${CACHE_PREFIX}${workspaceId}`, JSON.stringify(normalized));
      } catch {
        // Ignore storage quota issues
      }
      return { ok: true, exists: true, data: normalized };
    }
    return { ok: true, exists: false, data: null };
  } catch {
    return { ok: false, exists: false, data: null };
  }
}

export async function loadLedgerOnline(workspaceId: string): Promise<LedgerState> {
  const cachedRaw = localStorage.getItem(`${CACHE_PREFIX}${workspaceId}`);
  let cached: LedgerState | null = null;
  if (cachedRaw) {
    try {
      cached = normalizeLoadedLedger(JSON.parse(cachedRaw) as LedgerState);
    } catch {
      cached = null;
    }
  }

  const remote = await fetchLatestLedgerFromServer(workspaceId);
  if (remote.ok) {
    if (remote.exists && remote.data) {
      return remote.data;
    }
    if (cached) {
      void saveLedgerOnline(cached);
      return cached;
    }
    const initial = createEmptyLedger(workspaceId);
    void saveLedgerOnline(initial);
    return initial;
  }

  if (cached) return cached;
  return createEmptyLedger(workspaceId);
}

export async function saveLedgerOnline(state: LedgerState): Promise<{ ok: boolean; updatedAt?: string }> {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${state.workspaceId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }

  try {
    const res = await fetch(`/api/ledger/${encodeURIComponent(state.workspaceId)}`, {
      method: 'PUT',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as { ok: boolean; updatedAt?: string };
    if (json.ok && json.updatedAt) {
      try {
        localStorage.setItem(
          `${CACHE_PREFIX}${state.workspaceId}`,
          JSON.stringify({ ...state, updatedAt: json.updatedAt })
        );
      } catch {
        // Ignore storage quota issues
      }
    }
    return json;
  } catch {
    return { ok: false };
  }
}
