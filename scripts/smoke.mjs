import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
const folder = await mkdtemp(join(tmpdir(), 'runly-smoke-'));
const port = await new Promise((resolvePort, reject) => {
  const probe = createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(() => resolvePort(port));
  });
});
const child = spawn(process.execPath, ['dist/server/index.js'], {
  env: {
    ...process.env,
    NODE_ENV: 'test',
    LOCAL_MODE: 'false',
    AUTH_BACKEND: 'local',
    APP_ORIGIN: 'http://127.0.0.1:' + port,
    PORT: String(port),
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
  for (let i = 0; i < 100; i++) {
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
  const project = await (
    await fetch(origin + '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ name: 'Runtime smoke check', kind: 'app', templateId: 'dashboard' }),
    })
  ).json();
  assert.ok(project.id, 'Project creation failed');
  const files = await (
    await fetch(origin + '/api/projects/' + project.id + '/files', { headers: { cookie } })
  ).json();
  assert.equal(files[0].path, 'index.html');
  const preview = await fetch(origin + '/api/projects/' + project.id + '/preview', {
    headers: { cookie },
  });
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('content-security-policy'), /sandbox allow-scripts/);
  const config = await (await fetch(origin + '/api/config', { headers: { cookie } })).json();
  assert.equal(config.providers, undefined);
  const chat = await (
    await fetch(origin + '/api/chats', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ projectId: project.id, name: 'Runtime conversation' }),
    })
  ).json();
  assert.ok(chat.id);
  assert.equal(
    (await fetch(origin + '/api/chats/' + chat.id + '/messages', { headers: { cookie } })).status,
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
      const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(origin);
      const demo = page.locator('#product');
      const title = 'Piñon & <Ash> "Studio"';
      await demo.getByLabel('Page headline').fill(title);
      await demo.getByRole('button', { name: 'Apply headline' }).click();
      await demo.getByRole('button', { name: 'Ink' }).click();
      const preview = demo.frameLocator('iframe').getByRole('heading', { name: title });
      assert.equal(await preview.textContent(), title);
      await demo.getByRole('button', { name: 'Source' }).click();
      const source = await demo.locator('pre code').textContent();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 10000 }),
        demo.getByRole('link', { name: 'Download index.html' }).click(),
      ]);
      assert.equal(download.suggestedFilename(), 'index.html');
      assert.equal(await download.failure(), null);
      const path = join(folder, 'index.html');
      await download.saveAs(path);
      assert.equal(await readFile(path, 'utf8'), source);
      assert.match(source, /background: #1e1e1c/);
      console.log('Chromium downloaded index.html and its bytes match the edited demo source.');
      await page.goto(origin + '/login');
      await page.getByLabel('Email address').fill('smoke@example.test');
      await page.getByLabel('Password').fill('Runly smoke test password');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.setViewportSize({ width: 1366, height: 900 });
      await page.getByRole('link', { name: 'Projects', exact: true }).click();
      const createProject = async (name) => {
        await page.getByRole('button', { name: 'New project', exact: true }).click();
        await page.getByLabel('Project name', { exact: true }).fill(name);
        await page.getByRole('radio', { name: 'book' }).check();
        await page.getByLabel(/Project instructions/).fill('Answer in short paragraphs.');
        await page.getByRole('button', { name: 'Create project', exact: true }).click();
        await page.getByRole('heading', { name, exact: true }).waitFor();
        await page.getByRole('heading', { name: 'No conversations yet' }).waitFor();
        return page.url();
      };
      const sourceProject = await createProject('Studio notes');
      await page.getByLabel('Project options', { exact: true }).click();
      await page.getByRole('button', { name: 'Project settings', exact: true }).click();
      await page.getByLabel(/Project instructions/).fill('Answer with one concrete example.');
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('status').filter({ hasText: 'Project settings saved' }).waitFor();
      await page.getByRole('button', { name: 'Knowledge 0' }).click();
      await page.getByLabel('Choose a knowledge file').setInputFiles({
        name: 'brief.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('Launch on Monday.'),
      });
      await page.getByRole('button', { name: 'Upload file' }).click();
      await page.getByRole('link', { name: /^brief\.md/ }).waitFor();
      await page.getByRole('button', { name: 'Conversations', exact: true }).click();
      const openNewChat = () =>
        page.locator('.projects-heading').getByRole('button', { name: 'New chat' }).click();
      await openNewChat();
      await page.waitForURL('**/chat/*');
      await page.getByRole('heading', { name: 'New conversation', exact: true }).waitFor();
      assert.equal(await page.locator('.preview-toolbar').count(), 0);
      const firstChat = page.url();
      await page.getByLabel('Conversation options', { exact: true }).click();
      await page.getByRole('link', { name: 'Project knowledge', exact: true }).click();
      await page.getByRole('link', { name: /^brief\.md/ }).waitFor();
      await page.getByRole('button', { name: 'Conversations', exact: true }).click();
      await page.getByLabel('Options for New conversation').click();
      await page.getByRole('button', { name: 'Rename chat', exact: true }).click();
      await page.getByLabel('Chat name').fill('Launch research');
      await page.getByRole('button', { name: 'Save name' }).click();
      await page.getByLabel('Options for Launch research').click();
      await page.getByRole('button', { name: 'Pin chat', exact: true }).click();
      await openNewChat();
      await page.waitForURL((url) => url.pathname.startsWith('/chat/') && url.href !== firstChat);
      await page.locator('.project-chat-parent').click();
      await page.getByLabel('Search conversations in this project').fill('Launch research');
      await page
        .locator('.project-rows')
        .getByRole('link', { name: /Launch research/ })
        .waitFor();
      assert.equal(await page.locator('.project-rows li').count(), 1);
      await page
        .locator('.project-rows')
        .getByRole('link', { name: /Launch research/ })
        .click();
      await page.waitForURL(firstChat);
      await page.locator('.project-chat-parent').click();
      if (process.env.PROJECTS_SMOKE_SCREENSHOT) {
        const toast = page.getByRole('button', { name: 'Dismiss notification' });
        if (await toast.isVisible()) await toast.click();
        await page.screenshot({ path: process.env.PROJECTS_SMOKE_SCREENSHOT });
      }
      await page.getByRole('link', { name: 'All projects' }).click();
      const targetProject = await createProject('Launch archive');
      await page.goto(sourceProject);
      await page.getByLabel('Options for Launch research').click();
      await page.getByRole('button', { name: 'Move to project', exact: true }).click();
      await page.getByLabel('Destination project').selectOption({ label: 'Launch archive' });
      await page.getByRole('button', { name: 'Move chat', exact: true }).click();
      await page.getByRole('status').filter({ hasText: 'Conversation moved' }).waitFor();
      await page.goto(targetProject);
      await page.getByLabel('Options for Launch research').click();
      await page.getByRole('button', { name: 'Delete chat', exact: true }).click();
      await page.getByRole('button', { name: 'Delete chat', exact: true }).click();
      await page.getByRole('heading', { name: 'No conversations yet' }).waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.locator('html').evaluate((node) => node.scrollWidth <= node.clientWidth),
      );
      console.log(
        'Chromium verified project creation, shared upload, independent chat routes, search, pin, move, and deletion.',
      );
    } finally {
      await browser.close();
    }
  }
  console.log(
    'Production artifact smoke check passed: startup, static assets, API, SQLite persistence, template source, sandboxed preview, chat persistence, and server-only configuration.',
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
