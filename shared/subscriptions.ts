export const monthlyBudget = { free: 0, starter: 17, studio: 70, pro: 108 } as const;
export const subscriptions = [
  {
    id: 'starter',
    name: 'Pro',
    dollars: 20,
    detail: 'All AI models with unlimited local execution.',
  },
  {
    id: 'studio',
    name: 'Max',
    dollars: 80,
    detail: 'All AI models with a larger monthly allowance.',
  },
  {
    id: 'pro',
    name: 'Ultra',
    dollars: 120,
    detail: 'All AI models with the highest monthly allowance.',
  },
] as const;
/**
 * Larger sizes of a plan: the same features with a multiple of its price and
 * credits. The account server has to offer an id before anyone can buy it.
 */
export const planSizes = [
  { id: 'starter_x2', of: 'starter', times: 2 },
  { id: 'starter_x4', of: 'starter', times: 4 },
  { id: 'pro_x2', of: 'pro', times: 2 },
] as const;

/** Every monthly plan as the account server publishes it, each size after its plan. */
export function publishedPlans() {
  return [
    {
      id: 'free',
      name: 'Free',
      description: 'Local editing',
      monthly_price_cents: 0,
      currency: 'usd',
      monthly_credits: 0,
      features: ['Manual editors', 'Earn economy credits'],
    },
    ...subscriptions.flatMap(({ id, name, dollars, detail }) =>
      [{ id: id as string, times: 1 }, ...planSizes.filter((size) => size.of === id)].map(
        (size) => ({
          id: size.id,
          name: size.times > 1 ? `${name} x${size.times}` : name,
          description: detail as string,
          monthly_price_cents: dollars * 100 * size.times,
          currency: 'usd',
          monthly_credits: monthlyBudget[id] * 1_000_000 * size.times,
          features: ['Manual editors', 'Premium and economy models', 'Monthly AI credits'],
        }),
      ),
    ),
  ];
}
export type Tier = (typeof subscriptions)[number]['id'];

export const intervals = ['monthly', 'quarterly', 'annual'] as const;
export type Interval = (typeof intervals)[number];
export function rate(dollars: number, interval: Interval) {
  const months = { monthly: 1, quarterly: 3, annual: 12 }[interval];
  const discount = { monthly: 0, quarterly: 10, annual: 20 }[interval];
  const perMonth = dollars * (100 - discount);
  return { months, discount, perMonth, total: perMonth * months };
}
