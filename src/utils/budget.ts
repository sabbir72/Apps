export function calculateDailySpendingLimit(
  remainingBalance: number,
  savingsTargetAmount: number,
  daysLeft: number,
  manualOverride: number | null
): number {
  if (manualOverride !== null) return Math.max(0, Math.floor(manualOverride));

  const spendableBalance = Math.max(0, remainingBalance - Math.max(0, savingsTargetAmount));
  return Math.floor(spendableBalance / Math.max(1, Math.floor(daysLeft)));
}