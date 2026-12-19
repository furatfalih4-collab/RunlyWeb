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
  const assets = await fetch(origin + '/api/assets', { headers: { cookie } });
  assert.equal(assets.status, 200);
  assert.deepEqual(await assets.json(), []);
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
  const preview = await fetch(origin + '/api/chats/' + project.chatId + '/preview', {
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
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await context.newPage();
      const signInRequests = [];
      page.on('response', (response) => {
        if (
          /^\/api\/(auth\/login|session|config|projects\/start)$/.test(
            new URL(response.url()).pathname,
          )
        ) {
          signInRequests.push([
            response.request().method(),
            new URL(response.url()).pathname,
            response.status(),
          ]);
        }
      });
      await page.goto(origin);
      const prompt = page.getByLabel('Describe your idea');
      await prompt.waitFor();
      assert.equal(await page.locator('iframe').count(), 0);
      for (const [width, height] of [
        [1366, 768],
        [390, 844],
        [320, 568],
      ]) {
        await page.setViewportSize({ width, height });
        assert.ok(
          await page
            .locator('html')
            .evaluate(
              (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight > el.clientHeight,
            ),
          'Landing page overflow at ' + width + ' × ' + height,
        );
      }
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page
        .getByRole('dialog', { name: 'Explore Runly' })
        .getByRole('link', { name: 'Pricing', exact: true })
        .click();
      await page.waitForURL(origin + '/pricing');
      const plans = page.locator('.plan-lineup article');
      await plans.first().waitFor();
      for (const plan of await plans.all()) {
        const signIn = plan.getByRole('link', { name: 'Sign in to choose', exact: true });
        assert.equal(await signIn.getAttribute('href'), '/login');
        assert.equal(await plan.getByRole('button', { name: 'Subscribe' }).count(), 0);
      }
      await page.goBack();
      await prompt.waitFor();
      const brief = 'Build a page for a bookshop';
      await prompt.fill(brief);
      await prompt.press('Shift+Enter');
      await prompt.pressSequentially('Show opening hours.');
      await prompt.press('Enter');
      await page.waitForURL(origin + '/signup');
      assert.equal(
        await page.evaluate(() => JSON.parse(sessionStorage.getItem('runly.pending-build')).prompt),
        brief + '\nShow opening hours.',
      );
      await page
        .locator('.auth-switch')
        .getByRole('link', { name: 'Sign in', exact: true })
        .click();
      await page.waitForURL(origin + '/login');
      await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
      await page.getByLabel('Email address').fill('smoke@example.test');
      await page.getByLabel('Password', { exact: true }).fill('Runly smoke test password');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      try {
        await page.waitForURL('**/chat/*', { timeout: 10000 });
        await page.locator('.workspace-menu summary').getByText(brief, { exact: true }).waitFor();
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.getByRole('heading', { name: brief, exact: true }).waitFor({ timeout: 6000 });
      } catch (error) {
        const notice = await page.locator('.error-notice,.toast').allTextContents();
        const headings = await page.getByRole('heading').allTextContents();
        throw new Error(
          'Prompt handoff stopped at ' +
            new URL(page.url()).pathname +
            ': ' +
            JSON.stringify({ requests: signInRequests, notice, headings }),
          { cause: error },
        );
      }
      console.log(
        'Chromium verified the landing page, public pricing, sign-in requirement, and prompt handoff.',
      );
      await page.setViewportSize({ width: 1366, height: 900 });
      await page.goto(origin);
      await page.waitForURL(origin + '/workspace');
      await page.getByLabel('Account menu for Smoke Test').click();
      await page.getByRole('link', { name: 'Feedback', exact: true }).click();
      await page.getByLabel('Title', { exact: true }).fill('Export selected files');
      await page
        .getByLabel('Details', { exact: true })
        .fill('Allow selecting files before exporting a project.');
      await page.getByRole('button', { name: 'Post feedback' }).click();
      await page.getByRole('heading', { name: 'Export selected files' }).waitFor();
      await page.getByRole('button', { name: 'Vote for Export selected files, 0 votes' }).click();
      await page
        .getByRole('button', { name: 'Vote for Export selected files, 1 vote', pressed: true })
        .waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'Search', exact: true }).waitFor();
      assert.ok(
        await page.locator('html').evaluate((node) => node.scrollWidth <= node.clientWidth),
      );
      console.log('Chromium verified signed-in feedback posting, voting, and mobile width.');
      await page.setViewportSize({ width: 1366, height: 900 });
      await page.getByRole('link', { name: 'Manage projects', exact: true }).click();
      const createProject = async (name) => {
        await page
          .locator('.projects-heading')
          .getByRole('button', { name: 'New project', exact: true })
          .click();
        await page.getByLabel('Project name', { exact: true }).fill(name);
        await page.getByRole('radio', { name: 'book' }).check();
        await page.getByLabel(/Project instructions/).fill('Answer in short paragraphs.');
        await page.getByRole('button', { name: 'Create project', exact: true }).click();
        await page.getByRole('heading', { name, exact: true }).waitFor();
        await page.getByRole('heading', { name: 'No conversations yet' }).waitFor();
        return page.url();
      };
      const sourceProject = await createProject('Studio notes');
      await page
        .getByRole('navigation', { name: 'Project sections' })
        .getByRole('button', { name: 'Settings', exact: true })
        .click();
      await page.waitForURL(sourceProject + '?view=settings');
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
      const chatAction = async (name, action) => {
        await page
          .locator('.project-rows')
          .getByRole('button', { name: 'Options for ' + name, exact: true })
          .click();
        await page
          .getByRole('menu', { name: 'Options for ' + name, exact: true })
          .getByRole('menuitem', { name: action, exact: true })
          .click();
      };
      await chatAction('New conversation', 'Rename chat');
      const rename = page.getByRole('dialog', { name: 'rename chat' });
      await rename.getByLabel('Chat name').fill('Launch research');
      await rename.getByRole('button', { name: 'Save', exact: true }).click();
      await chatAction('Launch research', 'Pin chat');
      await page.locator('.project-rows').getByLabel('Pinned').waitFor();
      await openNewChat();
      await page.waitForURL((url) => url.pathname.startsWith('/chat/') && url.href !== firstChat);
      await page.getByLabel('Conversation options', { exact: true }).click();
      await page.getByRole('link', { name: 'Open project', exact: true }).click();
      await page.getByLabel('Search conversations in this project').fill('Launch research');
      await page
        .locator('.project-rows')
        .getByRole('link', { name: /Launch research/ })
        .waitFor();
      await page.waitForFunction(() => document.querySelectorAll('.project-rows li').length === 1);
      await page
        .locator('.project-rows')
        .getByRole('link', { name: /Launch research/ })
        .click();
      await page.waitForURL(firstChat);
      await page.getByLabel('Conversation options', { exact: true }).click();
      await page.getByRole('link', { name: 'Open project', exact: true }).click();
      if (process.env.PROJECTS_SMOKE_SCREENSHOT) {
        const toast = page.getByRole('button', { name: 'Dismiss notification' });
        if (await toast.isVisible()) await toast.click();
        await page.screenshot({ path: process.env.PROJECTS_SMOKE_SCREENSHOT });
      }
      await page.getByRole('link', { name: 'All projects' }).click();
      const targetProject = await createProject('Launch archive');
      await page.goto(sourceProject);
      await chatAction('Launch research', 'Move to project');
      await page
        .getByRole('dialog', { name: 'move chat' })
        .getByRole('button', { name: 'Launch archive', exact: true })
        .click();
      await page.getByRole('status').filter({ hasText: 'Chat moved' }).waitFor();
      await page.goto(targetProject);
      await chatAction('Launch research', 'Delete chat');
      await page
        .getByRole('dialog', { name: 'delete chat' })
        .getByRole('button', { name: 'Delete chat', exact: true })
        .click();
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
