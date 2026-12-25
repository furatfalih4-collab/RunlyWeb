import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

assert.equal(process.env.RUNLY_E2E_TEST_MODE, 'true', 'Disposable test mode required');
const origin = 'http://127.0.0.1:4173';
const server = 'http://127.0.0.1:8080';
const email = `web-cookie-qa-${randomUUID()}@example.test`;
const password = `qa-${randomUUID()}`;
const changedPassword = `qa-${randomUUID()}`;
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
  const page = await browser.newPage();
  // The cookie question is already answered. waitlist-smoke.mjs covers it.
  await page.context().addCookies([{ name: 'runly_consent', value: 'necessary', url: origin }]);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );

  await page.goto(`${origin}/register`);
  await page.getByLabel('Display name').fill('CookieQA Account');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const registered = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/v1/auth/browser/register',
  );
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  const registration = await registered;
  assert.equal(registration.status(), 200);
  const { csrf_token: csrf, user, access_token: accessToken } = await registration.json();
  assert.equal(accessToken, undefined);
  assert.equal(csrf.length, 64);
  const cookie = (await page.context().cookies()).find((item) => item.name === 'runly_session');
  assert(
    cookie?.httpOnly &&
      cookie.sameSite === 'Lax' &&
      cookie.domain === '127.0.0.1' &&
      cookie.path === '/',
  );
  assert.equal(await page.evaluate(() => document.cookie.includes('runly_session')), false);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('runly.web.session.v1')), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('runly.web.session.v1')), null);

  await page.getByRole('heading', { name: 'Welcome, CookieQA.' }).waitFor();
  const fixture = await page.request.get(`${origin}/v1/account`, {
    headers: { 'X-Runly-CSRF': csrf },
  });
  assert.equal(fixture.status(), 200);
  assert.equal(
    (await fixture.json()).economy_credits_available,
    1_000_000,
    'Expected dedicated disposable starter balance',
  );
  const preflight = await fetch(`${server}/v1/account`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'content-type,x-runly-csrf',
    },
  });
  assert.equal(preflight.status, 200);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
  const bearerProbe = await fetch(`${server}/v1/account`, {
    headers: { Authorization: `Bearer ${cookie.value}` },
  });
  assert.equal(bearerProbe.status, 401, 'Cookie credentials must not authenticate as Bearer');
  const cookieProbe = await fetch(`${server}/v1/account`, {
    headers: { Cookie: `runly_session=${cookie.value}` },
  });
  assert.equal(cookieProbe.status, 403, 'Cookie alone must not authorize account requests');
  const maliciousMutation = { name: 'Unauthorized' };
  const missingCsrf = await page.request.patch(`${origin}/v1/account`, {
    headers: { Origin: origin },
    data: maliciousMutation,
  });
  assert.equal(missingCsrf.status(), 403);
  const wrongCsrf = await page.request.patch(`${origin}/v1/account`, {
    headers: { Origin: origin, 'X-Runly-CSRF': 'invalid' },
    data: maliciousMutation,
  });
  assert.equal(wrongCsrf.status(), 403);
  const missingOrigin = await page.request.patch(`${origin}/v1/account`, {
    headers: { 'X-Runly-CSRF': csrf },
    data: maliciousMutation,
  });
  assert.equal(missingOrigin.status(), 403);
  const badOrigin = await page.request.patch(`${origin}/v1/account`, {
    headers: { Origin: 'https://untrusted.example.test', 'X-Runly-CSRF': csrf },
    data: maliciousMutation,
  });
  assert.equal(badOrigin.status(), 403);
  assert.equal(badOrigin.headers()['access-control-allow-origin'], undefined);
  const invalidLogin = await page.request.post(`${origin}/v1/auth/browser/login`, {
    headers: { Origin: 'https://untrusted.example.test' },
    data: { email, password },
  });
  assert.equal(invalidLogin.status(), 403);

  const restored = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/auth/browser/session' && response.status() === 200,
  );
  await page.reload();
  const restore = await restored;
  assert.equal(restore.headers()['cache-control'], 'no-store');
  assert.deepEqual(await restore.json(), { csrf_token: csrf, user });
  await page.getByRole('heading', { name: 'Welcome, CookieQA.' }).waitFor();
  await page.getByRole('link', { name: 'Devices', exact: true }).click();
  const link = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/v1/devices/link',
  );
  await page.getByRole('button', { name: 'Generate code' }).click();
  const pairing = await (await link).json();
  const redeemed = await fetch(`${server}/v1/devices/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: pairing.code, name: 'CookieQA desktop' }),
  });
  assert.equal(redeemed.status, 200);
  const linked = await redeemed.json();
  assert.equal(linked.user.id, user.id);
  assert.equal(
    (
      await fetch(`${server}/v1/account`, {
        headers: { Authorization: `Bearer ${linked.access_token}` },
      })
    ).status,
    200,
  );
  await page.reload();
  await page.getByText('CookieQA desktop', { exact: true }).waitFor();

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Display name').fill('CookieQA Updated');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Profile updated.').waitFor();
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password', { exact: true }).fill(changedPassword);
  await page.getByLabel('Confirm new password').fill(changedPassword);
  await page.getByRole('button', { name: 'Change password', exact: true }).click();
  await page.waitForURL(/\/login/);
  assert.equal(
    (await page.context().cookies()).some((item) => item.name === 'runly_session'),
    false,
  );
  assert.equal(
    (
      await fetch(`${server}/v1/account`, {
        headers: { Authorization: `Bearer ${linked.access_token}` },
      })
    ).status,
    401,
  );
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(changedPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/account(?:\/|$)/);
  // The authenticated route guard may preserve Settings as the return path.
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome, CookieQA.' }).waitFor();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  assert.equal(
    (await page.context().cookies()).some((item) => item.name === 'runly_session'),
    false,
  );
  assert.equal((await page.request.get(`${origin}/v1/auth/browser/session`)).status(), 401);
  assert.deepEqual(errors, []);
  console.log(
    'PASS HttpOnly browser sessions, reload, CSRF and Origin denial, native Bearer pairing, password revocation and logout',
  );
} finally {
  await browser?.close();
  preview.kill();
}
