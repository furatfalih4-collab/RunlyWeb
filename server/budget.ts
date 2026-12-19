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
  cycle: string | null;
  remaining: number;
  resets: number | null;
  daily_limit: number | null;
  suspended: number;
  plan: string;
};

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
    'UPDATE budget_wallets SET fraction=?,cycle=?,remaining=?,resets=? WHERE user_id=?',
    w.fraction,
    w.cycle,
    w.remaining,
    w.resets,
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
    'SELECT b.*,u.credits*10000000.0+b.fraction AS balance,u.plan,u.daily_limit,u.suspended FROM budget_wallets b JOIN users u ON u.id=b.user_id WHERE b.user_id=?',
    uid,
  )!;
  const term = one(
    `SELECT t.* FROM budget_terms t LEFT JOIN budget_cancellations c ON c.subscription=t.subscription
 WHERE t.user_id=? AND t.starts<=? AND t.ends>? AND (c.ended IS NULL OR c.ended>?)
 ORDER BY t.starts DESC,t.issued DESC,t.invoice DESC LIMIT 1`,
    uid,
    now,
    now,
    now,
  );
  let cycle = null,
    next = null;
  if (term) {
    let month = 1;
    while (month < term.months && monthFrom(term.starts, month) <= now) month++;
    cycle = term.invoice + ':' + month;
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
      w.remaining = monthlyBudget[term.tier as Tier] * USD;
      update(w, w.remaining, 'Monthly plan budget', 'budget:' + cycle);
    }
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
) {
  run(
    'INSERT INTO budget_terms VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
    invoice,
    uid,
    subscription,
    tier,
    starts,
    ends,
    months,
    issued,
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
  if (w.balance <= 0 || amount > w.balance)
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
  if (flexible) amount = Math.min(amount, w.balance);
  check(w, amount);
  const included = Math.min(w.remaining, amount);
  w.remaining -= included;
  run(
    'INSERT INTO budget_runs(ref,user_id,kind,cycle,held,included,created_at) VALUES(?,?,?,?,?,?,?)',
    ref,
    uid,
    kind,
    w.cycle,
    amount,
    included,
    Date.now(),
  );
  update(w, -amount, 'Budget reservation', ref);
  return Math.ceil(amount / CENT);
}

function measured(ref: string) {
  return nanos(one('SELECT COALESCE(SUM(cost_usd),0) cost FROM usage WHERE job_id=?', ref)!.cost);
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
    if (needed <= hold.held) return;
    if (w.cycle !== hold.cycle) fail('Your budget has reset. Start another run to continue.', 402);
    const extra = needed - hold.held;
    check(w, extra);
    const included = Math.min(extra, w.remaining);
    w.remaining -= included;
    update(w, -extra, 'Budget reservation', ref + ':extend:' + needed);
    run('UPDATE budget_runs SET held=?,included=included+? WHERE ref=?', needed, included, ref);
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
) {
  const hold = one('SELECT user_id FROM budget_runs WHERE ref=? AND charged IS NULL', ref);
  if (!hold) fail('No active budget reservation', 409);
  run(
    'INSERT INTO usage VALUES(?,?,?,?,?,?,?,?,?,?,?)',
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
  return {
    balance: w.balance / CENT,
    available: w.balance / USD,
    bonus: (w.balance - w.remaining) / USD,
    remaining: w.remaining / USD,
    periodAllowance: (monthlyBudget[w.plan as Tier] || 0) * 100,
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
