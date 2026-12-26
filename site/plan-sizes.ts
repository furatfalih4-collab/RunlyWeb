import { useState } from 'react';
import { planSizes } from '../shared/subscriptions';
import type { Plan } from './api';

/** The plan a size belongs to. A plan without sizes is its own family. */
export const familyOf = (id: string) => planSizes.find((size) => size.id === id)?.of ?? id;
export const timesOf = (id: string) => planSizes.find((size) => size.id === id)?.times ?? 1;

export type Family = { id: string; plan: Plan; sizes: Plan[]; choose: (plan: Plan) => void };

/**
 * One card per plan, however many sizes it comes in. `wanted` is the size to
 * start on, such as the current plan or one named in a link.
 */
export function useFamilies(catalog: Plan[], ...wanted: Array<string | null | undefined>) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const groups = new Map<string, Plan[]>();
  for (const plan of catalog) {
    const id = familyOf(plan.id);
    groups.set(id, [...(groups.get(id) ?? []), plan]);
  }
  return [...groups].map(([id, sizes]): Family => {
    sizes.sort((a, b) => timesOf(a.id) - timesOf(b.id));
    const start = wanted.find((item) => sizes.some((plan) => plan.id === item));
    const plan = sizes.find((item) => item.id === (chosen[id] ?? start)) ?? sizes[0];
    return {
      id,
      plan,
      sizes,
      choose: (next) => setChosen((now) => ({ ...now, [id]: next.id })),
    };
  });
}
