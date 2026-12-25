import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

// Run solely against the disposable RunlyOperations stack. No API fixtures
// or browser mocks are used for account and pairing requests.
assert.equal(process.env.RUNLY_E2E_TEST_MODE, 'true', 'Disposable test mode required');
const server = 'http://127.0.0.1:8080';
const gateway = 'http://127.0.0.1:8081';
const origin = 'http://127.0.0.1:4173';
const email = `web-qa-${randomUUID()}@example.test`;
const password = `qa-${randomUUID()}`;
const preview = spawn(
  process.execPath,
  [resolve('node_modules/vite/bin/vite.js'), 'preview', '--config', 'vite.site.config.ts'],
  {
    stdio: 'ignore',
    windowsHide: true,
  },
);
let browser;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    assert.equal(preview.exitCode, null, 'Static preview process exited');
    if (
      await fetch(origin)
        .then((response) => response.ok)
        .catch(() => false)
    )
      break;
    if (attempt === 59) throw new Error('Static site preview did not become ready');
    await delay(250);
  }
  browser = await chromium.launch({
    channel: process.env.RUNLY_TEST_BROWSER || 'msedge',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  // The cookie question is already answered. waitlist-smoke.mjs covers it.
  await page.context().addCookies([{ name: 'runly_consent', value: 'necessary', url: origin }]);
  const applicationErrors = [];
  page.on('pageerror', (error) => applicationErrors.push(error.message));
  // Prevent external assets or an accidental payment-site navigation.
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort();
  });

  await page.goto(`${origin}/pricing`);
  await page.getByRole('heading', { name: 'Pro', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Max', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Ultra', exact: true }).waitFor();
  await page.goto(`${origin}/register`);
  await page.getByLabel('Display name').fill('WebQA Account');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome, WebQA.' }).waitFor();
  const token = await page.evaluate(() => sessionStorage.getItem('runly.web.session.v1'));
  assert(token);
  const authorization = { Authorization: `Bearer ${token}` };
  const account = await fetch(`${server}/v1/account`, { headers: authorization }).then((response) =>
    response.json(),
  );
  assert.equal(account.email, email);
  assert.equal(
    account.economy_credits_available,
    1_000_000,
    'Expected dedicated test-account starter balance',
  );
  const catalog = await fetch(`${gateway}/v1/models`, { headers: authorization }).then((response) =>
    response.json(),
  );
  assert(
    catalog.models.length && catalog.models.every((model) => model.provider === 'test'),
    'Fixture providers required',
  );

  await page.getByRole('link', { name: 'Usage', exact: true }).click();
  await page.getByRole('heading', { name: 'Transaction history' }).waitFor();
  await page.getByRole('link', { name: 'Devices', exact: true }).click();
  const linkResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/v1/devices/link',
  );
  await page.getByRole('button', { name: 'Generate code' }).click();
  const pairing = await (await linkResponse).json();
  await page.getByText(pairing.code, { exact: true }).waitFor();
  const redeem = await fetch(`${server}/v1/devices/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: pairing.code, name: 'WebQA desktop' }),
  });
  assert.equal(redeem.status, 200);
  const linked = await redeem.json();
  assert.equal(linked.user.id, account.id);
  await page.reload();
  await page.getByText('WebQA desktop', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('button', { name: 'Sign out device' }).click();
  await page.getByText('No linked devices').waitFor();
  assert.equal(
    (
      await fetch(`${server}/v1/account`, {
        headers: { Authorization: `Bearer ${linked.access_token}` },
      })
    ).status,
    401,
  );

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Display name').fill('WebQA Updated');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Profile updated.').waitFor();
  const updated = await fetch(`${server}/v1/account`, { headers: authorization }).then((response) =>
    response.json(),
  );
  assert.equal(updated.name, 'WebQA Updated');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('runly.web.session.v1')), null);
  assert.equal((await fetch(`${server}/v1/account`, { headers: authorization })).status, 401);
  assert.deepEqual(applicationErrors, []);
  console.log(
    'PASS static Web pricing, registration, usage, actual pairing/revocation, profile and logout against Rust services',
  );
} finally {
  await browser?.close();
  preview.kill();
}
