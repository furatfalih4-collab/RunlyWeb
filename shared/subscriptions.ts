export const monthlyBudget = { free: 0, starter: 17, studio: 70, pro: 108 } as const;
export const subscriptions = [
  {
    id: 'starter',
    name: 'Pro',
    dollars: 20,
    detail: 'All AI models with unlimited local execution.',
  },
  { id: 'studio', name: 'Max', dollars: 80, detail: 'All AI models with a larger monthly allowance.' },
  {
    id: 'pro',
    name: 'Ultra',
    dollars: 120,
    detail: 'All AI models with the highest monthly allowance.',
  },
] as const;
export type Tier = (typeof subscriptions)[number]['id'];

export const intervals = ['monthly', 'quarterly', 'annual'] as const;
export type Interval = (typeof intervals)[number];
export function rate(dollars: number, interval: Interval) {
  const months = { monthly: 1, quarterly: 3, annual: 12 }[interval];
  const discount = { monthly: 0, quarterly: 10, annual: 20 }[interval];
  const perMonth = dollars * (100 - discount);
  return { months, discount, perMonth, total: perMonth * months };
}
