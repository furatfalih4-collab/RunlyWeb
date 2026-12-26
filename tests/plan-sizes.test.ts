import assert from 'node:assert/strict';
import test from 'node:test';
import { planSizes, publishedPlans, subscriptions } from '../shared/subscriptions';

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
