import assert from 'node:assert/strict';
import test from 'node:test';
import { planSizes, publishedPlans, subscriptions } from '../shared/subscriptions';
import { isBestValue, planChecks, stepUp } from '../site/plan-pitch';

test('every size multiplies the price and credits of a real plan', () => {
  const plans = publishedPlans();
  assert.equal(new Set(plans.map((plan) => plan.id)).size, plans.length);
  for (const size of planSizes) {
    assert(subscriptions.some((plan) => plan.id === size.of));
    const base = plans.find((plan) => plan.id === size.of)!;
    const plan = plans.find((item) => item.id === size.id)!;
    assert.equal(plan.name, `${base.name} x${size.times}`);
    assert.equal(plan.monthly_price_cents, base.monthly_price_cents * size.times);
    assert.equal(plan.monthly_credits, base.monthly_credits * size.times);
    assert.deepEqual(plan.features, base.features);
  }
});

test('sales claims follow the prices', () => {
  const plans = publishedPlans();
  const plan = (id: string) => plans.find((item) => item.id === id)!;
  assert.deepEqual(
    plans.filter((item) => isBestValue(item, plans)).map((item) => item.id),
    ['pro', 'pro_x2'],
  );
  assert.deepEqual(
    [stepUp(plan('studio'), plans)?.credits, stepUp(plan('studio'), plans)?.price],
    ['38 million', '$40'],
  );
  assert.equal(stepUp(plan('pro_x2'), plans), null);
  assert(planChecks(plan('pro'), plans).best.includes('6 times the credits of Pro'));
  // Make Max the better deal and the claim has to move with it.
  const cheaper = plans.map((item) =>
    item.id === 'studio' ? { ...item, monthly_price_cents: 5000 } : item,
  );
  assert.equal(isBestValue(plan('pro'), cheaper), false);
  assert(!planChecks(plan('pro'), cheaper).best.includes('The most credits for every dollar'));
});
