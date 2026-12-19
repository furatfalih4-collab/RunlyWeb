export const monthlyBudget = { starter: 25, studio: 50, pro: 85 } as const;
export const subscriptions = [
  {
    id: 'starter',
    name: 'Plus',
    dollars: 30,
    detail: 'Standard models for conversations and builds.',
  },
  { id: 'studio', name: 'Pro', dollars: 60, detail: 'Premium models and more room for builds.' },
  {
    id: 'pro',
    name: 'Max',
    dollars: 100,
    detail: 'Premium models with the highest monthly allowance.',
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
