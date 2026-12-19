import type { LedgerState } from '../types/finance';
import { getEndOfMonthISO } from './formatters';
import { recalculatePartyFromHistory } from './partyMath';
import { cloneDefaultBudgetPlan } from './budgetPlan';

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
      savingsTargetAmount: 0,
      dailySpendingLimitOverride: null,
    },
    budgetPlan: cloneDefaultBudgetPlan(),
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
    budgetPlan: Array.isArray(data.budgetPlan) ? data.budgetPlan : cloneDefaultBudgetPlan(),
    settings: {
      blockerEnabled: data.settings?.blockerEnabled ?? true,
      blockerThresholdPercent: data.settings?.blockerThresholdPercent ?? 100,
      periodEndDate: data.settings?.periodEndDate ?? getEndOfMonthISO(),
      soundEnabled: data.settings?.soundEnabled ?? true,
      savingsTargetAmount: data.settings?.savingsTargetAmount ?? 0,
      dailySpendingLimitOverride: data.settings?.dailySpendingLimitOverride ?? null,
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
      return { ok: true, exists: true, data: normalized };
    }
    return { ok: true, exists: false, data: null };
  } catch {
    return { ok: false, exists: false, data: null };
  }
}

export async function loadLedgerOnline(workspaceId: string): Promise<LedgerState> {
  const remote = await fetchLatestLedgerFromServer(workspaceId);
  if (!remote.ok) throw new Error('MongoDB থেকে হিসাব লোড করা যায়নি।');
  if (remote.exists && remote.data) return remote.data;
  return createEmptyLedger(workspaceId);
}

export async function saveLedgerOnline(state: LedgerState): Promise<{ ok: boolean; updatedAt?: string }> {
  try {
    const res = await fetch(`/api/ledger/${encodeURIComponent(state.workspaceId)}`, {
      method: 'PUT',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as { ok: boolean; updatedAt?: string };
    return json;
  } catch {
    return { ok: false };
  }
}
