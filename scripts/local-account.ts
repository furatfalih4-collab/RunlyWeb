/**
 * A stand-in for RunlyServer with one sample account, for working on the
 * signed-in pages without the real service. Everything lives in memory and
 * every value is made up. It never runs in a build and never reaches a network.
 */
import { sampleMonitor } from './local-monitor';
import { monthlyBudget, subscriptions } from '../shared/subscriptions';

export const localLogin = { email: 'local@runly.test', password: 'local-account' };
const token = 'local-account-session';
const day = 86_400_000;

export type Reply = { status: number; body?: unknown };
type Call = { method: string; path: string; body?: Record<string, unknown>; signedIn: boolean };

export function localAccount(now = Date.now()) {
  const at = (days: number, hour: number) => {
    const date = new Date(now - days * day);
    date.setHours(hour, (days * 17) % 60, 0, 0);
    return new Date(Math.min(date.getTime(), now - 60_000)).toISOString();
  };
  let password = localLogin.password;
  const account = {
    id: 'local',
    email: localLogin.email,
    name: 'Local Account',
    plan_id: 'starter',
    role: 'admin',
    credits_available: 0,
    credits_reserved: 120_000,
    economy_credits_available: 0,
    paid_credits_available: 0,
  };
  const entries: Array<{
    id: string;
    kind: string;
    amount: number;
    reference: string;
    created_at: string;
  }> = [];
  const add = (days: number, hour: number, kind: string, amount: number, reference: string) =>
    entries.push({
      id: 'entry-' + entries.length,
      kind,
      amount,
      reference,
      created_at: at(days, hour),
    });
  const work = ['Fieldwork / chat', 'Cover artwork', 'Cut the trailer', 'Landscape portfolio'];
  // A month of believable work: busy weekdays, quiet weekends.
  for (let days = 0; days < 30; days++) {
    const weekday = new Date(now - days * day).getDay();
    const pace = weekday === 0 || weekday === 6 ? 0.2 : 1;
    const amount = Math.round((210 + ((days * 73) % 260)) * pace) * 1000;
    if (days !== 11) add(days, 15, 'usage', -amount, work[days % work.length]);
    if (days % 3 === 0) add(days, 10, 'usage', -Math.round(amount * 0.4), work[(days + 1) % 4]);
    if (days % 6 === 2) add(days, 9, 'chips_earned', 40_000, 'Freely');
  }
  const allowance = monthlyBudget.starter * 1_000_000;
  add(29, 0, 'monthly_grant', allowance, 'Pro plan');
  entries.sort((a, b) => b.created_at.localeCompare(a.created_at));
  account.economy_credits_available = 200_000;
  account.paid_credits_available = entries.reduce(
    (sum, entry) => (entry.kind === 'chips_earned' ? sum : sum + entry.amount),
    0,
  );
  account.credits_available = account.paid_credits_available + account.economy_credits_available;

  let devices = [
    { id: 'studio', name: 'Studio PC', last_seen: new Date(now - 4 * 60_000).toISOString() },
    { id: 'laptop', name: 'Travel laptop', last_seen: at(3, 18) },
  ];
  const people: Array<[string, string, string, number]> = [
    ['Mika Sample', 'mika@example.test', 'studio', 41_200_000],
    ['Noor Sample', 'noor@example.test', 'free', 85_000],
    ['Rune Sample', 'rune@example.test', 'pro', 96_400_000],
    ['Theo Sample', 'theo@example.test', 'starter', 3_100_000],
  ];
  const members = people.map(([name, email, plan_id, credits_available], i) => ({
    id: 'member-' + i,
    name,
    email,
    plan_id,
    credits_available,
    credits_reserved: 0,
    role: 'user',
    disabled: i === 3,
    daily_limit_credits: i === 1 ? 20_000 : (null as number | null),
  }));
  const plans = [
    {
      id: 'free',
      name: 'Free',
      description: 'Local editing',
      monthly_price_cents: 0,
      currency: 'usd',
      monthly_credits: 0,
      features: ['Manual editors', 'Earn economy credits'],
    },
    ...subscriptions.map(({ id, name, dollars, detail }) => ({
      id,
      name,
      description: detail,
      monthly_price_cents: dollars * 100,
      currency: 'usd',
      monthly_credits: monthlyBudget[id] * 1_000_000,
      features: ['Manual editors', 'Premium and economy models', 'Monthly AI credits'],
    })),
  ];
  const fail = (status: number, message: string, code = 'local'): Reply => ({
    status,
    body: { error: { code, message } },
  });
  const monitor = sampleMonitor(now, [account, ...members]);
  const session = () => ({ access_token: token, csrf_token: token, user: account });

  function handle({ method, path, body = {}, signedIn }: Call): Reply {
    const route = method + ' ' + path;
    if (route === 'GET /v1/plans') return { status: 200, body: { plans } };
    if (route === 'GET /v1/downloads') return { status: 200, body: { releases: [] } };
    if (/^POST \/v1\/auth\/(browser\/)?login$/.test(route))
      return body.email === account.email && body.password === password
        ? { status: 200, body: session() }
        : fail(401, `Use ${account.email} to open the local account.`);
    if (/^POST \/v1\/auth\/(browser\/)?register$/.test(route))
      return fail(403, `Local mode has one account. Sign in as ${account.email}.`);
    if (!signedIn) return fail(401, 'Sign in to continue.');
    if (route === 'GET /v1/auth/browser/session') return { status: 200, body: session() };
    if (/^POST \/v1\/auth\/(browser\/)?logout$/.test(route)) return { status: 204 };
    if (route === 'GET /v1/account') return { status: 200, body: { ...account } };
    if (route === 'PATCH /v1/account') {
      account.name = String(body.name ?? account.name).slice(0, 100);
      return { status: 200, body: { ...account } };
    }
    if (route === 'POST /v1/account/password') {
      if (body.current_password !== password) return fail(400, 'Current password is incorrect.');
      password = String(body.new_password);
      return { status: 204 };
    }
    if (route === 'GET /v1/usage') return { status: 200, body: { ...account, entries } };
    if (route === 'GET /v1/devices') return { status: 200, body: { devices } };
    if (route === 'POST /v1/devices/link')
      return {
        status: 200,
        body: { code: 'LOCAL2TEST', expires_at: new Date(Date.now() + 120_000).toISOString() },
      };
    if (method === 'DELETE' && path.startsWith('/v1/devices/')) {
      devices = devices.filter((device) => device.id !== path.split('/').pop());
      return { status: 204 };
    }
    if (route === 'GET /v1/admin/accounts')
      return {
        status: 200,
        body: {
          accounts: [{ ...account, disabled: false, daily_limit_credits: null }, ...members],
        },
      };
    if (method === 'PATCH' && path.startsWith('/v1/admin/accounts/')) {
      const member = members.find((item) => item.id === path.split('/').pop());
      if (!member) return fail(404, 'This account cannot be changed in local mode.');
      if (typeof body.disabled === 'boolean') member.disabled = body.disabled;
      if ('daily_limit_credits' in body)
        member.daily_limit_credits = body.daily_limit_credits as number | null;
      monitor.log('Changed account', member.email);
      return { status: 204 };
    }
    if (route === 'POST /v1/billing/checkout') {
      const plan = plans.find((item) => item.id === body.plan_id);
      if (!plan) return fail(400, 'Unknown plan.');
      account.plan_id = plan.id;
      account.paid_credits_available = plan.monthly_credits;
      account.credits_available = plan.monthly_credits + account.economy_credits_available;
      return { status: 200, body: { account: { ...account } } };
    }
    if (route === 'POST /v1/billing/portal')
      return fail(
        503,
        'Receipts, cards and moving to Free open in Stripe. This sample account has no payments.',
        'billing_not_connected',
      );
    if (path.startsWith('/v1/admin/')) return monitor.handle(method, path, body);
    return fail(404, 'This is not part of local mode.');
  }
  return { handle, token };
}
