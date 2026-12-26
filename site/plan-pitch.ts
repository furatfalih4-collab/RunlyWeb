import type { Plan } from './api';
import { familyOf } from './plan-sizes';

/**
 * What to say about each plan. Everything here is true of the plan, and every
 * comparison is worked out from the live catalog, so a price change can never
 * leave a false claim behind. Keep it that way: people pay because of it.
 */
export const million = 1_000_000;
const perDollar = (plan: Plan) =>
  plan.monthly_price_cents ? plan.monthly_credits / (plan.monthly_price_cents / 100) : 0;
const millions = (value: number) =>
  value < million
    ? Math.round(value / 10_000) * 10 + ' thousand'
    : Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value / million) + ' million';

export const aDay = (plan: Plan) => millions(plan.monthly_credits / 30);
export const forOneDollar = (plan: Plan) =>
  Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(perDollar(plan) / 1000) +
  ' thousand';

/** The paid plan with the most credits per dollar, when there is a clear winner among families. */
export function isBestValue(plan: Plan, catalog: Plan[]) {
  const others = catalog.filter(
    (other) => other.monthly_price_cents > 0 && familyOf(other.id) !== familyOf(plan.id),
  );
  return others.length > 0 && others.every((other) => perDollar(plan) > perDollar(other));
}

/** The next plan up: another plan if there is one, or else a bigger size of this one. */
export function stepUp(plan: Plan, catalog: Plan[]) {
  const bigger = catalog
    .filter(
      (other) =>
        other.monthly_credits > plan.monthly_credits &&
        other.monthly_price_cents > plan.monthly_price_cents,
    )
    .sort((a, b) => a.monthly_price_cents - b.monthly_price_cents);
  const next = bigger.find((other) => familyOf(other.id) !== familyOf(plan.id)) ?? bigger[0];
  if (!next || !plan.monthly_credits) return null;
  return {
    plan: next,
    credits: millions(next.monthly_credits - plan.monthly_credits),
    price: '$' + (next.monthly_price_cents - plan.monthly_price_cents) / 100,
  };
}

const lines: Record<string, string> = {
  free: 'A full studio on your computer. Yours for nothing.',
  starter: 'Claude and ChatGPT at your side, every day.',
  studio: 'For big ideas and the long days they take.',
  pro: 'All out. For people who never stop making.',
};
export const planLine = (plan: Plan) => lines[familyOf(plan.id)];

const editors = ['Runtime for code', 'Afterburn for video', 'Prism for images'];
const local = ['Live preview as you work', 'Offline editing', 'Projects on your own computer'];
const ai = [
  'All AI models',
  'Claude and ChatGPT in one chat',
  'Switch models in the same chat',
  'Effort control for each task',
  'Agents and skills',
];

/** Reasons to pick this plan first, then everything it includes. */
export function planChecks(plan: Plan, catalog: Plan[]) {
  const family = familyOf(plan.id);
  if (!plan.monthly_credits) return { best: [], all: [...editors, ...local] };
  const paid = catalog.filter((other) => other.monthly_credits > 0);
  const smallest = [...paid].sort((a, b) => a.monthly_credits - b.monthly_credits)[0];
  const times = Math.floor(plan.monthly_credits / smallest.monthly_credits);
  const best: string[] = [];
  if (times > 1) best.push(`${times} times the credits of ${smallest.name}`);
  best.push(`About ${aDay(plan)} credits a day`);
  if (isBestValue(plan, catalog)) best.push('The most credits for every dollar');
  else if (perDollar(plan) > perDollar(smallest))
    best.push(`More credits for every dollar than ${smallest.name}`);
  if (family === 'starter')
    best.push('Unlocks Claude and ChatGPT', 'Every tool the bigger plans have');
  if (plan.id === smallest.id) best.push('The lowest price for every AI model');
  if (family === 'studio' || family === 'pro')
    best.push('Room for long chats and big projects', 'More work with the largest models');
  if (family === 'pro') best.push('Room to run several projects at once');
  return { best, all: [...ai, ...editors, ...local, 'Cancel any time'] };
}
