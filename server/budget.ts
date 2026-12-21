import { createHash, randomBytes } from 'node:crypto';
import { all, id, one, run, transaction } from './db.js';
import { fail, policy } from './policy.js';
import { monthlyBudget, type Tier } from '../shared/subscriptions.js';

// The existing credits column holds whole cents. Preserve the fraction between
// requests so even tiny token charges accumulate without a per-request minimum.
export const USD = 1_000_000_000;
export const CENT = USD / 100;
export function nanos(usd: number) {
  const amount = Math.round(usd * USD);
  if (!Number.isSafeInteger(amount) || amount < 0) fail('Invalid service cost', 503);
  return amount;
}
export function monthFrom(anchor: number, months: number) {
  const date = new Date(anchor);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months, 1);
  date.setUTCDate(
    Math.min(
      day,
      new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(),
    ),
  );
  return +date;
}

type Wallet = {
  user_id: string;
  balance: number;
  fraction: number;
  ad_remaining: number;
  cycle: string | null;
  remaining: number;
  resets: number | null;
  daily_limit: number | null;
  suspended: number;
  plan: string;
  allowance: number;
  periodStart: number | null;
  billingPeriodEnd: number | null;
};

export const spendable = (w: Wallet) =>
  w.plan === 'free' ? Math.min(w.balance, w.ad_remaining) : w.balance;

function adHold(w: Wallet, amount: number) {
  return w.plan === 'free' ? amount : Math.max(0, amount - (w.balance - w.ad_remaining));
}

function update(w: Wallet, amount: number, reason: string, ref: string) {
  const before = Math.floor(w.balance / CENT);
  w.balance += amount;
  if (!Number.isSafeInteger(w.balance) || w.balance < 0)
    fail(
      'This run exceeds your available allowance. Wait for your reset or upgrade your plan.',
      402,
    );
  const cents = Math.floor(w.balance / CENT);
  w.fraction = w.balance % CENT;
  run('UPDATE users SET credits=?,plan=? WHERE id=?', cents, w.plan, w.user_id);
  run(
    'UPDATE budget_wallets SET fraction=?,cycle=?,remaining=?,resets=?,ad_remaining=? WHERE user_id=?',
    w.fraction,
    w.cycle,
    w.remaining,
    w.resets,
    w.ad_remaining,
    w.user_id,
  );
  run(
    'INSERT INTO ledger VALUES(?,?,?,?,?,?)',
    id(),
    w.user_id,
    cents - before,
    reason,
    ref,
    Date.now(),
  );
}

// Only called inside a write transaction. UTC anchors avoid drift after February.
// An older invoice cannot replace a later paid period, even if it arrives late.
function wallet(uid: string, now = Date.now()) {
  run('INSERT INTO budget_wallets(user_id) VALUES(?) ON CONFLICT DO NOTHING', uid);
  const w = one<Wallet>(
    'SELECT b.*,CAST(u.credits AS BIGINT)*10000000+b.fraction AS balance,u.plan,u.daily_limit,u.suspended FROM budget_wallets b JOIN users u ON u.id=b.user_id WHERE b.user_id=?',
    uid,
  )!;
  const term = one(
    `SELECT t.* FROM budget_terms t LEFT JOIN budget_cancellations c ON c.subscription=t.subscription
 WHERE t.user_id=? AND t.starts<=? AND t.ends>? AND (c.ended IS NULL OR c.ended>?)
 AND NOT EXISTS(SELECT 1 FROM budget_refunds r JOIN revenue v ON v.invoice_id=r.invoice WHERE r.invoice=t.invoice AND r.refunded>=v.amount_minor)
 ORDER BY t.starts DESC,t.issued DESC,t.invoice DESC LIMIT 1`,
    uid,
    now,
    now,
    now,
  );
  let cycle = null,
    next = null;
  w.allowance = 0;
  w.periodStart = null;
  w.billingPeriodEnd = null;
  if (term) {
    let month = 1;
    while (month < term.months && monthFrom(term.starts, month) <= now) month++;
    cycle = term.invoice + ':' + month;
    w.allowance = term.allowance ?? monthlyBudget[term.tier as Tier] * USD;
    w.periodStart = monthFrom(term.starts, month - 1);
    w.billingPeriodEnd = term.ends;
    next = Math.min(term.ends, month === term.months ? term.ends : monthFrom(term.starts, month));
  }
  if (w.cycle !== cycle) {
    if (w.cycle) {
      const old = w.cycle,
        unused = w.remaining;
      w.remaining = 0;
      w.cycle = null;
      w.resets = null;
      w.plan = 'free';
      update(w, -unused, 'Unused plan budget expired', 'expire:' + old);
    }
    if (term && cycle && !one('SELECT 1 FROM ledger WHERE reference=?', 'budget:' + cycle)) {
      w.cycle = cycle;
      w.resets = next;
      w.plan = term.tier;
      w.remaining = w.allowance;
      update(w, w.remaining, 'Monthly plan budget', 'budget:' + cycle);
    }
  }
  if (!w.cycle) {
    w.allowance = 0;
    w.periodStart = null;
    w.billingPeriodEnd = null;
  }
  return w;
}
export function refreshTerms() {
  const now = Date.now();
  for (const row of all(
    `SELECT user_id FROM budget_wallets WHERE resets<=?
 UNION SELECT user_id FROM budget_terms t WHERE starts<=? AND ends>? AND NOT EXISTS
 (SELECT 1 FROM budget_wallets w WHERE t.user_id=w.user_id AND w.cycle IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM budget_cancellations c WHERE c.subscription=t.subscription AND c.ended<=?)`,
    now,
    now,
    now,
    now,
  ))
    syncBudget(row.user_id, now);
}
export function syncBudget(uid: string, now = Date.now()) {
  return transaction(() => wallet(uid, now));
}

export function activateTerm(
  uid: string,
  tier: Tier,
  months: number,
  invoice: string,
  subscription: string | null,
  starts: number,
  ends: number,
  issued: number,
  allowance = monthlyBudget[tier] * USD,
) {
  run(
    'INSERT INTO budget_terms(invoice,user_id,subscription,tier,starts,ends,months,issued,allowance) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
    invoice,
    uid,
    subscription,
    tier,
    starts,
    ends,
    months,
    issued,
    allowance,
  );
  wallet(uid);
}
export function cancelTerm(uid: string, subscription: string | undefined, ended: number) {
  if (subscription)
    run('INSERT INTO budget_cancellations VALUES(?,?) ON CONFLICT DO NOTHING', subscription, ended);
  else run('UPDATE budget_terms SET ends=? WHERE user_id=? AND ends>?', ended, uid, ended);
  const w = wallet(uid);
  if (!w.cycle) run("UPDATE users SET plan='free' WHERE id=?", uid);
}

function check(w: Wallet, amount: number) {
  if (w.suspended) fail('Account suspended', 403);
  if (!Number.isSafeInteger(amount) || amount < 0) fail('Service cost unavailable', 503);
  if (spendable(w) <= 0 || amount > spendable(w))
    fail(
      'This run exceeds your available allowance. Wait for your reset or upgrade your plan.',
      402,
    );
  const used = one(
    `SELECT COALESCE(SUM(COALESCE(charged,held)),0) total,
 COALESCE(SUM(CASE WHEN user_id=? THEN COALESCE(charged,held) ELSE 0 END),0) personal
 FROM budget_runs WHERE created_at>?`,
    w.user_id,
    Date.now() - 86400000,
  )!;
  if (w.daily_limit !== null && used.personal + amount > w.daily_limit * CENT)
    fail('Your rolling 24-hour credit limit has been reached', 429);
  if (used.total + amount > policy().dailyLimit * CENT)
    fail('The workspace daily generation limit has been reached', 429);
}

// Caller claims the job/post and its funds in one transaction.
export function reserve(uid: string, ref: string, kind: string, amount: number, flexible = false) {
  const w = wallet(uid);
  if (flexible) amount = Math.min(amount, spendable(w));
  check(w, amount);
  const included = Math.min(w.remaining, amount);
  w.remaining -= included;
  const ads = adHold(w, amount);
  w.ad_remaining -= ads;
  run(
    'INSERT INTO budget_runs(ref,user_id,kind,cycle,held,included,created_at,ad_held) VALUES(?,?,?,?,?,?,?,?)',
    ref,
    uid,
    kind,
    w.cycle,
    amount,
    included,
    Date.now(),
    ads,
  );
  update(w, -amount, 'Budget reservation', ref);
  return Math.ceil(amount / CENT);
}

function measured(ref: string) {
  return one('SELECT COALESCE(SUM(cost_nanos),0) cost FROM usage WHERE job_id=?', ref)!.cost;
}

// Recheck each billable turn, including fallbacks, with all completed turns
// and any ongoing sandbox time still covered. Never trust a client price.
export function authorize(ref: string, maximum: number) {
  transaction(() => {
    const hold = one('SELECT * FROM budget_runs WHERE ref=? AND charged IS NULL', ref);
    if (!hold) fail('No active budget reservation', 409);
    const w = wallet(hold.user_id);
    if (w.suspended) fail('Account suspended', 403);
    const needed = measured(ref) + maximum;
    if (w.cycle !== hold.cycle) fail('Your budget has reset. Start another run to continue.', 402);
    if (needed <= hold.held) return;
    const extra = needed - hold.held;
    check(w, extra);
    const included = Math.min(extra, w.remaining);
    w.remaining -= included;
    const ads = adHold(w, extra);
    w.ad_remaining -= ads;
    update(w, -extra, 'Budget reservation', ref + ':extend:' + needed);
    run(
      'UPDATE budget_runs SET held=?,included=included+?,ad_held=ad_held+? WHERE ref=?',
      needed,
      included,
      ads,
      ref,
    );
    run('UPDATE jobs SET reserved=? WHERE id=?', Math.ceil(needed / CENT), ref);
  });
}

export function recordCost(
  ref: string,
  provider: string,
  model: string,
  amount: number | null,
  basis: string,
  input = 0,
  output = 0,
  details: {
    cachedInput?: number;
    reasoning?: number;
    requestId?: string;
    cacheWrite30m?: number;
    cacheWrite12h?: number;
  } = {},
) {
  const cached = details.cachedInput ?? 0;
  const reasoning = details.reasoning ?? 0;
  const shortWrite = details.cacheWrite30m ?? 0;
  const longWrite = details.cacheWrite12h ?? 0;
  if (
    ![input, output, cached, reasoning, shortWrite, longWrite].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    cached + shortWrite + longWrite > input ||
    reasoning > output ||
    (amount !== null && (!Number.isSafeInteger(amount) || amount < 0))
  )
    fail('Invalid provider usage', 503);
  if (
    details.requestId &&
    one(
      'SELECT 1 FROM usage WHERE job_id=? AND provider=? AND request_id=?',
      ref,
      provider,
      details.requestId,
    )
  )
    return;
  const hold = one('SELECT user_id FROM budget_runs WHERE ref=? AND charged IS NULL', ref);
  if (!hold) fail('No active budget reservation', 409);
  run(
    `INSERT INTO usage(id,user_id,job_id,provider,model,input_tokens,output_tokens,credits,cost_usd,cost_basis,created_at,cost_nanos,cached_input_tokens,reasoning_tokens,cache_write_30m,cache_write_12h,request_id)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT DO NOTHING`,
    id(),
    hold.user_id,
    ref,
    provider,
    model,
    input,
    output,
    0,
    amount === null ? null : amount / USD,
    basis,
    Date.now(),
    amount,
    cached,
    reasoning,
    shortWrite,
    longWrite,
    details.requestId ?? null,
  );
}

// Called inside the transaction that records a terminal status. A late
// provider overage is visible in admin costs but cannot overdraw the user.
export function settle(ref: string) {
  const h = one('SELECT * FROM budget_runs WHERE ref=? AND charged IS NULL', ref);
  if (!h) return;
  const w = wallet(h.user_id);
  const actual = measured(ref);
  const cost = Math.min(actual, h.held);
  if (actual > h.held)
    run(
      'INSERT INTO alerts VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
      id(),
      'budget_overage',
      ref,
      'Provider cost exceeded the authorized amount by USD ' +
        ((actual - h.held) / USD).toFixed(6) +
        '. Check the configured rate or cap.',
      'critical',
      null,
      Date.now(),
    );
  const unused = Math.max(0, h.included - cost);
  const expired = w.cycle === h.cycle ? 0 : unused;
  w.remaining += unused - expired;
  const usedAds = Math.max(0, cost - (h.held - h.ad_held));
  w.ad_remaining += h.ad_held - usedAds;
  update(
    w,
    h.held - cost - expired,
    'Budget settlement',
    ref + (cost === 0 ? ':refund' : ':settle'),
  );
  run('UPDATE budget_runs SET charged=?,settled_at=? WHERE ref=?', cost, Date.now(), ref);
  run('UPDATE jobs SET reserved=? WHERE id=?', Math.ceil(cost / CENT), ref);
}

export function statement(uid: string) {
  const w = syncBudget(uid);
  const pending = one(
    'SELECT COALESCE(SUM(held),0) amount FROM budget_runs WHERE user_id=? AND charged IS NULL',
    uid,
  )!.amount;
  const usagePercent = w.allowance
    ? Math.max(
        0,
        Math.min(100, Math.round(((w.allowance - w.remaining) * 10000) / w.allowance) / 100),
      )
    : 0;
  return {
    balance: spendable(w) / CENT,
    available: spendable(w) / USD,
    bonus: (spendable(w) - w.remaining) / USD,
    adRemaining: w.ad_remaining / USD,
    legacyBonus: Math.max(0, w.balance - w.remaining - w.ad_remaining) / USD,
    remaining: w.remaining / USD,
    periodAllowance: w.allowance / CENT,
    usagePercent,
    remainingPercent: w.allowance ? 100 - usagePercent : 0,
    warning: usagePercent >= 100 ? 100 : usagePercent >= 90 ? 90 : usagePercent >= 80 ? 80 : null,
    periodStart: w.periodStart,
    billingPeriodEnd: w.billingPeriodEnd,
    status: w.cycle
      ? 'active'
      : one('SELECT invoice FROM budget_terms WHERE user_id=? LIMIT 1', uid)
        ? 'canceled'
        : 'none',
    adEarned:
      one('SELECT COALESCE(SUM(reward_nanos),0) earned FROM ad_rewards WHERE user_id=?', uid)!
        .earned / USD,
    breakdown: all(
      `SELECT u.model,SUM(u.input_tokens) input_tokens,SUM(u.cached_input_tokens) cached_input_tokens,
      SUM(u.output_tokens) output_tokens,SUM(u.reasoning_tokens) reasoning_tokens,
      SUM(COALESCE(u.cost_nanos,0)) cost_nanos,COUNT(*) requests
      FROM usage u JOIN budget_runs b ON b.ref=u.job_id
      WHERE u.user_id=? AND ((CAST(? AS TEXT) IS NULL AND b.cycle IS NULL) OR b.cycle=?)
      GROUP BY u.model ORDER BY cost_nanos DESC`,
      uid,
      w.cycle,
      w.cycle,
    ),
    resetAt: w.resets,
    held: pending / USD,
    history: all(
      `SELECT b.kind,b.created_at,b.charged,b.held,
 (SELECT COUNT(*) FROM usage s WHERE s.job_id=b.ref AND s.cost_usd IS NULL) unpriced
 FROM budget_runs b WHERE b.user_id=? ORDER BY b.created_at DESC LIMIT 100`,
      uid,
    ).map((r) => ({
      kind: r.kind,
      created_at: r.created_at,
      pending: r.charged === null,
      unpriced: !!r.unpriced,
      amount: (r.charged ?? r.held) / USD,
    })),
  };
}

// Limit both attempts and successful grants. A refresh, failed fill or second
// device cannot bypass the cooldown. Only a digest of the opaque token is stored.
const impressionTTL = 10 * 60_000;
const day = 86_400_000;
const dailyImpressions = 24;
export const maxImpressionNanos = 50_000_000;
const digestToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function issueImpression(uid: string) {
  return transaction(() => {
    const now = Date.now();
    const w = wallet(uid, now);
    if (w.suspended || w.plan !== 'free') return null;
    const recent = one(
      'SELECT COUNT(*) AS attempts, MAX(issued_at) AS latest FROM ad_impressions WHERE user_id=? AND issued_at>?',
      uid,
      now - day,
    )!;
    if (recent.attempts >= dailyImpressions || recent.latest > now - impressionTTL) return null;
    run('DELETE FROM ad_impressions WHERE issued_at<=?', now - day);
    const token = randomBytes(32).toString('hex');
    run(
      'INSERT INTO ad_impressions(digest,user_id,issued_at) VALUES(?,?,?)',
      digestToken(token),
      uid,
      now,
    );
    return token;
  });
}

export function rewardAd(token: string, eventId: string, revenueNanos: number) {
  if (!Number.isSafeInteger(revenueNanos) || revenueNanos < 2 || revenueNanos > maxImpressionNanos)
    fail('Invalid ad revenue', 400);
  return transaction(() => {
    const now = Date.now();
    const impression = one(
      `UPDATE ad_impressions SET redeemed=1
       WHERE digest=? AND redeemed=0 AND issued_at>? AND issued_at<=?
       RETURNING user_id`,
      digestToken(token),
      now - impressionTTL,
      now - 1000,
    );
    if (!impression) return false;
    const uid = impression.user_id;
    const w = wallet(uid, now);
    if (w.suspended || w.plan !== 'free') return false;
    const recent = one(
      'SELECT COUNT(*) AS grants FROM ad_rewards WHERE user_id=? AND created_at>?',
      uid,
      now - day,
    )!;
    if (recent.grants >= dailyImpressions) return false;
    const reward = Number((BigInt(revenueNanos) * 7n) / 10n);
    const inserted = run(
      'INSERT INTO ad_rewards(event_id,user_id,revenue_nanos,reward_nanos,created_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',
      eventId,
      uid,
      revenueNanos,
      reward,
      now,
    );
    if (!inserted.changes) return false;
    w.ad_remaining += reward;
    update(w, reward, 'Confirmed ad reward', 'ad:' + eventId);
    return true;
  });
}

export function refundInvoice(invoice: string, amountMinor: number, issued: number) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) return;
  const previous = one('SELECT refunded FROM budget_refunds WHERE invoice=?', invoice);
  if (previous && previous.refunded >= amountMinor) return;
  run(
    'INSERT INTO budget_refunds VALUES(?,?,?) ON CONFLICT(invoice) DO UPDATE SET refunded=excluded.refunded,updated_at=excluded.updated_at',
    invoice,
    amountMinor,
    issued,
  );
  const term = one('SELECT user_id FROM budget_terms WHERE invoice=?', invoice);
  if (term) wallet(term.user_id);
}
