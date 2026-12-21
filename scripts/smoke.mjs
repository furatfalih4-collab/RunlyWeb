import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
const folder = await mkdtemp(join(tmpdir(), 'runly-smoke-'));
const envFile = join(folder, '.env');
await writeFile(envFile, `DATABASE_URL=${process.env.RUNLY_SMOKE_DATABASE_URL || ''}\n`, {
  mode: 0o600,
});
const port = await new Promise((resolvePort, reject) => {
  const probe = createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(() => resolvePort(port));
  });
});
const childEnv = { ...process.env };
delete childEnv.DATABASE_URL;
const child = spawn(process.execPath, ['dist/server/index.js'], {
  env: {
    ...childEnv,
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    WAITLIST_ENABLED: 'false',
    LOCAL_MODE: 'false',
    AUTH_BACKEND: 'local',
    APP_ORIGIN: 'http://127.0.0.1:' + port,
    PORT: String(port),
    DOTENV_CONFIG_PATH: envFile,
    DATABASE_PATH: join(folder, 'runly.db'),
    MEDIA_PATH: join(folder, 'media'),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});
let logs = '';
child.stdout.on('data', (chunk) => (logs += chunk));
child.stderr.on('data', (chunk) => (logs += chunk));
const exited = new Promise((resolveExit) => child.once('exit', resolveExit));
const origin = 'http://127.0.0.1:' + port;
try {
  let ready = false;
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) throw new Error('Built server exited: ' + logs);
    try {
      ready = (await fetch(origin + '/api/health')).ok;
    } catch {
      /* The server may still be starting. */
    }
    if (ready) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ready, 'Built server did not start: ' + logs);
  const html = await (await fetch(origin)).text();
  assert.match(html, /Runly/);
  const asset = html.match(/src="([^"]+\.js)"/)[1];
  assert.equal((await fetch(origin + asset)).status, 200);
  const signup = await fetch(origin + '/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Smoke Test',
      email: 'smoke@example.test',
      password: 'Runly smoke test password',
    }),
  });
  assert.equal(signup.status, 201);
  const cookie = signup.headers.getSetCookie()[0].split(';', 1)[0];
  const budget = await fetch(origin + '/api/usage', { headers: { cookie } });
  assert.equal(budget.status, 200);
  const summary = await budget.json();
  assert.equal(summary.available, summary.bonus);
  assert.deepEqual(summary.history, []);
  assert.equal(Number(summary.tokens.input), 0);
  assert.equal(Number(summary.tokens.output), 0);
  assert.equal((await fetch(origin + '/api/projects', { headers: { cookie } })).status, 403);
  const headers = { 'content-type': 'application/json', cookie };
  const link = await fetch(origin + '/api/desktop/link', { method: 'POST', headers, body: '{}' });
  assert.equal(link.status, 200);
  const { code } = await link.json();
  const token = randomBytes(32).toString('hex');
  const redemption = await fetch(origin + '/api/desktop/redeem', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code, token }),
  });
  assert.equal(redemption.status, 200);
  const device = { 'X-Runly-Device': token };
  const assets = await fetch(origin + '/api/assets', { headers: device });
  assert.equal(assets.status, 200);
  assert.deepEqual(await assets.json(), []);
  const project = await (
    await fetch(origin + '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...device },
      body: JSON.stringify({ name: 'Runtime smoke check', kind: 'app', templateId: 'dashboard' }),
    })
  ).json();
  assert.ok(project.id, 'Project creation failed');
  const files = await (
    await fetch(origin + '/api/projects/' + project.id + '/files', { headers: device })
  ).json();
  assert.equal(files[0].path, 'index.html');
  const preview = await fetch(origin + '/api/chats/' + project.chatId + '/preview', {
    headers: device,
  });
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('content-security-policy'), /sandbox allow-scripts/);
  const config = await (await fetch(origin + '/api/config', { headers: device })).json();
  assert.equal(config.providers, undefined);
  const chat = await (
    await fetch(origin + '/api/chats', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...device },
      body: JSON.stringify({ projectId: project.id, name: 'Runtime conversation' }),
    })
  ).json();
  assert.ok(chat.id);
  assert.equal(
    (await fetch(origin + '/api/chats/' + chat.id + '/messages', { headers: device })).status,
    200,
  );
  const publicConfig = await (await fetch(origin + '/api/public/config')).json();
  assert.equal(publicConfig.operationCredits.agent, config.operationCredits.agent);
  const demo = await fetch(origin + '/api/public/demo/download?title=Smoke+test&edition=ink');
  assert.equal(demo.status, 200);
  assert.match(demo.headers.get('content-disposition'), /^attachment; filename="?index\.html"?$/);
  assert.match(await demo.text(), /<h1>Smoke test<\/h1>/);
  const session = await (await fetch(origin + '/api/session', { headers: { cookie } })).json();
  assert.equal(session.user.email, 'smoke@example.test');
  if (process.argv.includes('--browser')) {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
    try {
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(8500);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(origin);
      await page.locator('.release-hero').waitFor();
      for (const width of [1366, 390, 320]) {
        await page.setViewportSize({ width, height: 760 });
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        );
        assert.equal(await page.locator('.workspace, .welcome-composer, iframe').count(), 0);
      }
      await page.locator('.release-buttons button').first().click();
      await page.locator('.release-dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
      await page.locator('.release-buttons a').first().click();
      const video = page.locator('.release-film video');
      await video.waitFor();
      assert.ok(await video.evaluate((v) => v.muted && v.loop && v.autoplay && !v.controls));
      assert.ok((await context.request.get(origin + '/release/workspace.mp4')).ok());
      await page.goto(origin + '/pricing');
      await page.waitForURL(origin + '/login');
      await page.locator('input[name=email]').fill('smoke@example.test');
      await page.locator('input[name=password]').fill('Runly smoke test password');
      await page.locator('button.auth-submit').click();
      await page.locator('.plan-page').waitFor();
      await page.goto(origin + '/account');
      await page.getByRole('button', { name: 'Get code' }).click();
      await page.locator('.link-code').waitFor();
      await page.getByRole('link', { name: 'Billing' }).click();
      await page.waitForURL(origin + '/usage');
      await page.goto(origin + '/workspace');
      await page.locator('.release-hero').waitFor();
      await page.waitForURL(origin + '/');
      assert.deepEqual(errors, []);
      console.log(
        'Verified responsive downloads, recording, browser sign-in, plans, pairing, billing and workspace isolation.',
      );
    } finally {
      await browser.close();
    }
  }
  console.log(
    `Production artifact smoke check passed: startup, static assets, API, ${process.env.RUNLY_SMOKE_DATABASE_URL ? 'Postgres' : 'SQLite'} persistence, template source, sandboxed preview, chat persistence, and server-only configuration.`,
  );
} finally {
  child.kill();
  await exited;
  const absolute = resolve(folder);
  assert.ok(
    absolute.startsWith(
      resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/') + 'runly-smoke-',
    ),
  );
  await rm(absolute, { recursive: true, force: true });
}
