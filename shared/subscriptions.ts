export const subscriptions = [
  {
    id: 'starter',
    name: 'Starter',
    dollars: 30,
    detail: 'Standard models for conversations and builds.',
  },
  { id: 'studio', name: 'Studio', dollars: 60, detail: 'Premium models and more room for builds.' },
  {
    id: 'pro',
    name: 'Pro',
    dollars: 100,
    detail: 'Premium models with the highest monthly allowance.',
  },
] as const;
export type Tier = (typeof subscriptions)[number]['id'];
