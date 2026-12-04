import type { PartyRecord, PartyTransaction } from '../types/finance';

export function ensurePartyHistory(party: PartyRecord): PartyTransaction[] {
  if (party.history && party.history.length > 0) {
    return party.history;
  }

  const baseDate = party.createdAt ? party.createdAt.slice(0, 10) : party.dueDate;
  const items: PartyTransaction[] = [];

  if (party.totalAmount > 0) {
    items.push({
      id: `${party.id}-init`,
      direction: party.partyType === 'debtor' ? 'gave' : 'took',
      amount: party.totalAmount,
      date: baseDate,
      note: party.note || 'শুরুর হিসাব',
      createdAt: party.createdAt,
    });
  }

  if (party.paidAmount > 0) {
    items.push({
      id: `${party.id}-paid`,
      direction: party.partyType === 'debtor' ? 'took' : 'gave',
      amount: party.paidAmount,
      date: baseDate,
      note: party.partyType === 'debtor' ? 'আদায়কৃত' : 'পরিশোধিত',
      createdAt: party.createdAt,
    });
  }

  return items;
}

export function recalculatePartyFromHistory(
  party: PartyRecord,
  history: PartyTransaction[]
): PartyRecord {
  const totalGave = history
    .filter((h) => h.direction === 'gave')
    .reduce((sum, h) => sum + h.amount, 0);
  const totalTook = history
    .filter((h) => h.direction === 'took')
    .reduce((sum, h) => sum + h.amount, 0);

  const net = totalGave - totalTook;

  if (net > 0) {
    return {
      ...party,
      partyType: 'debtor',
      totalAmount: totalGave,
      paidAmount: totalTook,
      isSettled: false,
      history,
    };
  }

  if (net < 0) {
    return {
      ...party,
      partyType: 'creditor',
      totalAmount: totalTook,
      paidAmount: totalGave,
      isSettled: false,
      history,
    };
  }

  const settledTotal = Math.max(totalGave, totalTook);
  return {
    ...party,
    totalAmount: settledTotal,
    paidAmount: settledTotal,
    isSettled: true,
    history,
  };
}
