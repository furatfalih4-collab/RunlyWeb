import { createHmac } from 'node:crypto';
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
  issueImpression,
  rewardAd,
  refundInvoice,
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
// Existing rewards carried into a billing cycle, in whole cents.
function priorRewards(uid: string, cents: number) {
  const amount = cents * 10_000_000;
  run('UPDATE users SET credits=credits+? WHERE id=?', cents, uid);
  run(
    'INSERT INTO budget_wallets(user_id,ad_remaining) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET ad_remaining=excluded.ad_remaining',
    uid,
    amount,
  );
  run(
    'INSERT INTO ad_rewards VALUES(?,?,?,?,?)',
    'prior-' + uid,
    uid,
    Math.ceil((amount * 10) / 7),
    amount,
    Date.now(),
  );
}

test('prepaid terms renew monthly on the invoice day and only unused plan funds expire', (t) => {
  const start = Date.UTC(2028, 0, 31, 18);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  account('annual');
  transaction(() =>
    activateTerm('annual', 'pro', 12, 'annual-paid', 'sub1', start, monthFrom(start, 12), start, nanos(85)),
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
  assert.equal(statement('annual').available, 0);
  assert.equal(statement('annual').legacyBonus,2.5);
  assert.equal(statement('annual').resetAt, null);
});
test('newer paid term wins over late invoices and cancellations, bonus survives', () => {
  account('quarter');
  const now = Date.now();
  transaction(() => {
    activateTerm('quarter', 'studio', 3, 'q', 'sub2', now, monthFrom(now, 3), now,nanos(50));
    activateTerm('quarter', 'starter', 1, 'm', 'sub1', now - 5000, monthFrom(now, 1), now - 5000,nanos(25));
    cancelTerm('quarter', 'sub1', now);
  });
  assert.equal(statement('quarter').remaining, 50);
  transaction(() => cancelTerm('quarter', 'sub2', now));
  assert.equal(statement('quarter').available, 0);
  assert.equal(statement('quarter').legacyBonus,2.5);
  assert.equal(one("SELECT plan FROM users WHERE id='quarter'")!.plan, 'free');
});
test('services share the balance, holds cannot race, fractions and prior turns survive failures', () => {
  account('shared', 0);
  priorRewards('shared', 100);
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
  assert.throws(() => tokenCost(models.find(m=>m.id==='free')!, 10, 20), { status: 503 });
  assert.throws(() => postCost('missing'), { status: 503 });
  process.env.RUNLY_IMAGE_EDIT_WIDE_USD = '0.15';
  assert.equal(imageCost({ ratio: 'portrait', referenceJobId: 'ref' }), nanos(0.15));
  assert.equal(videoCost(70), nanos(0.7));
  assert.equal(tokenCost(models.find(m=>m.id==='sol')!, 100, 50), nanos(0.0007));
});

test('new monthly tiers track one exact pot, idempotent requests, ad rewards and model breakdown', (t)=>{
  const start=Date.UTC(2029,1,28,12);
  t.mock.timers.enable({apis:['Date'],now:start});
  account('new', 0);
  priorRewards('new', 70);
  transaction(()=>activateTerm('new','starter',1,'newpaid','subscription',start,monthFrom(start,1),start));
  assert.equal(statement('new').remaining,17);
  transaction(()=>reserve('new','sol','chat',nanos(7)));
  recordCost('sol','openai','sol',nanos(5),'tokens',100,20,{cachedInput:30,reasoning:10,requestId:'response-one'});
  recordCost('sol','openai','sol',nanos(5),'tokens',100,20,{cachedInput:30,reasoning:10,requestId:'response-one'});
  transaction(()=>settle('sol'));
  assert.equal(statement('new').remaining,12);
  assert.equal(statement('new').breakdown[0].cached_input_tokens,30);
  assert.equal(statement('new').breakdown[0].reasoning_tokens,10);
  assert.equal(statement('new').usagePercent,29.41);
  assert.equal(statement('new').bonus,0.7);
  assert.equal(statement('new').adEarned,0.7);
  transaction(()=>reserve('new','astra','chat',nanos(12)));
  assert.throws(()=>transaction(()=>reserve('new','over','chat',nanos(0.71))),{status:402});
  recordCost('astra','openai','astra',nanos(12),'tokens',100,20,{requestId:'response-two'});
  transaction(()=>settle('astra'));
  assert.equal(statement('new').warning,100);
  t.mock.timers.setTime(monthFrom(start,1));
  transaction(()=>activateTerm('new','studio',1,'newmax','subscription',Date.now(),monthFrom(Date.now(),1),Date.now()));
  assert.equal(statement('new').remaining,70);
  assert.equal(statement('new').bonus,0.7);
  run('INSERT INTO revenue VALUES(?,?,?,?,?,?)','testrev','new','newmax',8000,'usd',Date.now());
  transaction(()=>refundInvoice('newmax',8000,Date.now()));
  assert.equal(statement('new').available,0.7);
  assert.equal(statement('new').resetAt,null);
});

test('free usage spends exclusively verified ad rewards and retains unspent rewards after cancellation', ()=>{
  account('free-rewards',10000);
  assert.equal(statement('free-rewards').available,0);
  assert.equal(statement('free-rewards').legacyBonus,100);
  assert.throws(()=>transaction(()=>reserve('free-rewards','unfunded','chat',nanos(1))),{status:402});
  priorRewards('free-rewards', 70);
  assert.equal(statement('free-rewards').available,0.7);
  transaction(()=>reserve('free-rewards','funded','chat',nanos(0.6)));
  assert.equal(statement('free-rewards').available,0.1);
  recordCost('funded','inference','free',nanos(0.3),'tokens');
  transaction(()=>settle('funded'));
  assert.equal(statement('free-rewards').available,0.4);
  const now=Date.now();
  transaction(()=>activateTerm('free-rewards','starter',1,'reward-upgrade','reward-sub',now,monthFrom(now,1),now));
  assert.equal(statement('free-rewards').remaining,17);
  assert.equal(statement('free-rewards').adRemaining,0.4);
  transaction(()=>cancelTerm('free-rewards','reward-sub',Date.now()));
  assert.equal(statement('free-rewards').available,0.4);
});

test('only signed, eligible impressions can fund the authenticated Free account', async (t) => {
  const { adRewardWebhook, sponsorPlacement } = await import('../server/adRewards.js');
  const { default: express } = await import('express');
  const { default: request } = await import('supertest');
  const app = express();
  const uid = 'callback-user';
  account(uid, 0);
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2029, 2, 1) });
  const secret = 'a'.repeat(48);
  process.env.LOCAL_MODE = 'false';
  process.env.RUNLY_AD_REWARD_SECRET = secret;
  process.env.RUNLY_AD_SPONSOR_URL = 'https://ads.example.test/banner';
  process.env.RUNLY_AD_REWARDED_IMPRESSIONS_APPROVED = 'false';
  app.post('/slot', express.json(), (req, res) => {
    req.user = { id: uid } as typeof req.user;
    return sponsorPlacement(req, res);
  });
  app.post('/callback', express.raw({ type: 'application/json' }), adRewardWebhook);
  const placement = async () =>
    (await request(app).post('/slot').send({ userId: 'other' })).body.sponsorUrl;
  assert.equal(await placement(), null);
  assert.equal((await request(app).post('/callback').send({})).status, 503);
  process.env.RUNLY_AD_REWARDED_IMPRESSIONS_APPROVED = 'true';
  const url = await placement();
  assert.match(url, /^https:\/\/ads\.example\.test\/banner#runly_impression=[a-f0-9]{64}$/);
  assert.equal(await placement(), null);
  assert.equal(statement(uid).available, 0);
  const event = {
    type: 'verified_display_impression',
    eligible: true,
    provider: 'ads.example.test',
    eventId: 'provider-event-ABC',
    impressionToken: url.split('=')[1],
    revenueNanos: 1234567,
    currency: 'usd',
  };
  const callback = (overrides = {}, timestamp = Date.now(), key = secret) => {
    const body = JSON.stringify({ ...event, ...overrides });
    const signature = createHmac('sha256', key)
      .update(timestamp + '.' + body)
      .digest('hex');
    return request(app)
      .post('/callback')
      .type('json')
      .set('X-Runly-Reward-Timestamp', String(timestamp))
      .set('X-Runly-Reward-Signature', signature)
      .send(body);
  };
  assert.equal((await callback()).body.credited, false);
  t.mock.timers.tick(1500);
  assert.equal((await callback({}, Date.now(), 'bad')).status, 401);
  assert.equal((await callback({}, Date.now() - 600000)).status, 401);
  for (const invalid of [
    { userId: uid },
    { provider: 'wrong' },
    { type: 'click' },
    { eligible: false },
    { revenueNanos: 50000001 },
    { currency: 'eur' },
  ])
    assert.equal((await callback(invalid)).status, 400);
  assert.equal((await callback({ impressionToken: 'f'.repeat(64) })).body.credited, false);
  assert.equal(statement(uid).available, 0);
  assert.equal((await callback()).body.credited, true);
  assert.equal((await callback()).body.credited, false);
  assert.equal((await callback({ eventId: 'duplicate-token' })).body.credited, false);
  assert.equal(statement(uid).available, 0.000864196);
  t.mock.timers.tick(600000);
  const second = (await placement()).split('=')[1];
  t.mock.timers.tick(1500);
  assert.equal((await callback({ impressionToken: second })).body.credited, false);
  assert.equal(statement(uid).available, 0.000864196);
  t.mock.timers.tick(600000);
  const expired = (await placement()).split('=')[1];
  t.mock.timers.tick(600000);
  assert.equal(
    (await callback({ impressionToken: expired, eventId: 'expired-event' })).body.credited,
    false,
  );
});

test('issuance stops after 24 attempts, suspension or a paid upgrade', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2029, 3, 1) });
  const uid = 'limited-user';
  account(uid, 0);
  for (let i = 0; i < 24; ++i) {
    assert.ok(issueImpression(uid));
    t.mock.timers.tick(600000);
  }
  assert.equal(issueImpression(uid), null);
  t.mock.timers.tick(86400000);
  const token = issueImpression(uid)!;
  run('UPDATE users SET suspended=1 WHERE id=?', uid);
  t.mock.timers.tick(1500);
  assert.equal(rewardAd(token, 'suspended-event', 1000000), false);
  t.mock.timers.tick(600000);
  assert.equal(issueImpression(uid), null);
  run('UPDATE users SET suspended=0 WHERE id=?', uid);
  const upgrade = issueImpression(uid)!;
  const now = Date.now();
  transaction(() =>
    activateTerm(uid, 'starter', 1, 'limited-invoice', 'limited-sub', now, monthFrom(now, 1), now),
  );
  t.mock.timers.tick(1500);
  assert.equal(rewardAd(upgrade, 'upgrade-event', 1000000), false);
  t.mock.timers.tick(600000);
  assert.equal(issueImpression(uid), null);
  assert.equal(statement(uid).adEarned, 0);
});
