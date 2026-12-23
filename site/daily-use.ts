import type { UsageEntry } from './api';

const key = (date: Date) => date.getFullYear() + '-' + date.getMonth() + '-' + date.getDate();

/** Credits that left the balance each day. Credits handed back on the same day are taken off. */
export function dailyUse(entries: UsageEntry[], days: number, now = new Date()) {
  const totals = new Map<string, number>();
  for (const { kind, amount, created_at } of entries) {
    if (amount > 0 && !/refund|release|revers/i.test(kind)) continue;
    const date = new Date(created_at);
    if (Number.isNaN(date.getTime())) continue;
    totals.set(key(date), (totals.get(key(date)) ?? 0) - amount);
  }
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i));
    return { date, used: Math.max(0, totals.get(key(date)) ?? 0) };
  });
}
