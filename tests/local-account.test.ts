import assert from 'node:assert/strict';
import test from 'node:test';
import { dailyUse } from '../site/daily-use';
import { localAccount, localLogin } from '../scripts/local-account';

test('daily use counts spending, returns refunds and ignores grants', () => {
  const now = new Date(2026, 4, 10, 18);
  const at = (day: number) => new Date(2026, 4, day, 12).toISOString();
  const row = (kind: string, amount: number, created_at: string) => ({
    id: kind + created_at,
    kind,
    amount,
    reference: '',
    created_at,
  });
  const days = dailyUse(
    [
      row('usage', -500, at(10)),
      row('usage_refund', 200, at(10)),
      row('monthly_grant', 9000, at(10)),
      row('usage', -70, at(8)),
      row('usage', -40, at(1)),
      row('usage', -40, 'not a date'),
    ],
    3,
    now,
  );
  assert.deepEqual(
    days.map((day) => day.used),
    [70, 0, 300],
  );
});

test('sample chats open only with a reason, and every opening is logged', () => {
  const { handle } = localAccount();
  const call = (method: string, path: string, body = {}) =>
    handle({ method, path: '/v1/admin/' + path, body, signedIn: true });
  assert.equal(call('POST', 'chats/chat-4/open').status, 400);
  assert.deepEqual(call('GET', 'audit').body, { entries: [] });
  assert.equal(call('POST', 'chats/chat-4/open', { reason: 'Support request' }).status, 200);
  const { entries } = call('GET', 'audit').body as { entries: Array<{ reason: string }> };
  assert.deepEqual(
    entries.map((entry) => entry.reason),
    ['Support request'],
  );
});

test('the local account needs its own sign-in', () => {
  const { handle } = localAccount();
  const usage = { method: 'GET', path: '/v1/usage' };
  assert.equal(handle({ ...usage, signedIn: false }).status, 401);
  assert.equal(handle({ ...usage, signedIn: true }).status, 200);
  const login = { method: 'POST', path: '/v1/auth/browser/login', signedIn: false };
  assert.equal(handle({ ...login, body: { ...localLogin, password: 'wrong' } }).status, 401);
  assert.equal(handle({ ...login, body: localLogin }).status, 200);
});
