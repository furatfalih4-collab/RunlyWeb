import { test, after } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_PATH = ':memory:';
process.env.DATABASE_URL = '';
const { run, db, one, transaction } = await import('../server/db.js');
const {
  activateTerm,
  cancelTerm,
  authorize,
  monthFrom,
  reserve,
  recordCost,
  settle,
  statement,
  nanos,
} = await import('../server/budget.js');
const { imageCost, tokenCost, postCost, videoCost } = await import('../server/costs.js');
const { models } = await import('../server/registry.js');
after(() => db.close());
function account(uid: string, credits = 250) {
  run(
    'INSERT INTO users(id,email,name,credits,created_at) VALUES(?,?,?,?,?)',
    uid,
    uid + '@example.test',
    uid,
    credits,
    Date.now(),
  );
}
test('prepaid terms renew monthly on the invoice day and only unused plan funds expire', (t) => {
  const start = Date.UTC(2028, 0, 31, 18);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  account('annual');
  transaction(() =>
    activateTerm('annual', 'pro', 12, 'annual-paid', 'sub1', start, monthFrom(start, 12), start),
  );
  assert.equal(statement('annual').available, 87.5);
  assert.equal(statement('annual').resetAt, Date.UTC(2028, 1, 29, 18));
  transaction(() => reserve('annual', 'img', 'image', nanos(5)));
  recordCost('img', 'openai', 'image', nanos(0.15), 'rate');
  transaction(() => settle('img'));
  assert.equal(statement('annual').remaining, 84.85);
  assert.equal(statement('annual').bonus, 2.5);
  transaction(() => reserve('annual', 'late', 'video', nanos(86)));
  t.mock.timers.setTime(Date.UTC(2028, 1, 29, 18));
  assert.equal(statement('annual').resetAt, Date.UTC(2028, 2, 31, 18));
  assert.equal(statement('annual').available, 86.35);
  transaction(() => settle('late'));
  assert.equal(statement('annual').available, 87.5);
  t.mock.timers.setTime(Date.UTC(2028, 10, 15));
  assert.equal(statement('annual').available, 87.5);
  t.mock.timers.setTime(monthFrom(start, 12));
  assert.equal(statement('annual').available, 2.5);
  assert.equal(statement('annual').resetAt, null);
});
test('newer paid term wins over late invoices and cancellations, bonus survives', () => {
  account('quarter');
  const now = Date.now();
  transaction(() => {
    activateTerm('quarter', 'studio', 3, 'q', 'sub2', now, monthFrom(now, 3), now);
    activateTerm('quarter', 'starter', 1, 'm', 'sub1', now - 5000, monthFrom(now, 1), now - 5000);
    cancelTerm('quarter', 'sub1', now);
  });
  assert.equal(statement('quarter').remaining, 50);
  transaction(() => cancelTerm('quarter', 'sub2', now));
  assert.equal(statement('quarter').available, 2.5);
  assert.equal(one("SELECT plan FROM users WHERE id='quarter'")!.plan, 'free');
});
test('services share the balance, holds cannot race, fractions and prior turns survive failures', () => {
  account('shared', 100);
  transaction(() => reserve('shared', 'run', 'agent', nanos(0.8)));
  assert.throws(() => transaction(() => reserve('shared', 'second', 'image', nanos(0.21))), {
    status: 402,
  });
  recordCost('run', 'openai', 'balanced', nanos(0.000301), 'tokens');
  recordCost('run', 'e2b', 'sandbox', nanos(0.1), 'duration');
  assert.throws(() => authorize('run', nanos(0.9)), { status: 402 });
  authorize('run', nanos(0.85));
  transaction(() => {
    settle('run');
    settle('run');
  });
  assert.equal(statement('shared').available, 0.899699);
  transaction(() => reserve('shared', 'social', 'publish', nanos(0.899699)));
  assert.throws(() => transaction(() => reserve('shared', 'free', 'publish', 0)), { status: 402 });
  recordCost('social', 'social', 'post', nanos(0.899699), 'rate');
  transaction(() => settle('social'));
  assert.equal(statement('shared').available, 0);
  assert.equal(statement('shared').history.length, 2);
  account('separate');
  assert.equal(statement('separate').history.length, 0);
});
test('unpriced services fail before dispatch and explicit prices use measured quantities', () => {
  assert.throws(() => tokenCost(models[4], 10, 20), { status: 503 });
  assert.throws(() => postCost('missing'), { status: 503 });
  process.env.RUNLY_IMAGE_EDIT_WIDE_USD = '0.15';
  assert.equal(imageCost({ ratio: 'portrait', referenceJobId: 'ref' }), nanos(0.15));
  assert.equal(videoCost(70), nanos(0.7));
  assert.equal(tokenCost(models[0], 100, 50), nanos(0.0007));
});
