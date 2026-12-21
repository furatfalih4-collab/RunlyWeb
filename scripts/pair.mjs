import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

// Authenticate workspace checks as a paired PC. Keep the browser cookie for sign-out only.
export async function pair(origin, session) {
  const headers = { 'content-type': 'application/json', ...session };
  const link = await fetch(origin + '/api/desktop/link', {
    method: 'POST',
    headers,
    body: '{}',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(link.status, 200);
  const { code } = await link.json();
  const token = randomBytes(32).toString('hex');
  const redemption = await fetch(origin + '/api/desktop/redeem', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ code, token }),
  });
  assert.equal(redemption.status, 200);
  return { 'X-Runly-Device': token };
}
