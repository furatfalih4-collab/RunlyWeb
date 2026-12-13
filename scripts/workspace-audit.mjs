import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
probe.close();
await once(probe, 'close');
const origin = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, ['dist/server/index.js'], {
  windowsHide: true,
  env: {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: 'test',
    WAITLIST_ENABLED: 'false',
    LOCAL_MODE: 'true',
    AUTH_BACKEND: 'local',
    DATABASE_URL: '',
    DATABASE_PATH: ':memory:',
    TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    APP_ORIGIN: origin,
    PORT: String(port),
    DOTENV_CONFIG_PATH: 'test-results/no-env',
  },
});
child.stderr.pipe(process.stderr);
let browser;
try {
  await mkdir('test-results', { recursive: true });
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 0.75,
  });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const shot = async (name) => {
    await page.waitForTimeout(340);
    await page.screenshot({ path: 'test-results/' + name + '.png' });
  };
  const go = async (path, selector) => {
    await page.goto(path);
    await page.locator(selector).first().waitFor();
  };
  const fits = async () =>
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      page.url() + ' overflow',
    );
  const post = async (path, data) => {
    const response = await page.request.post('/api/' + path, { data });
    assert.ok(response.ok(), await response.text());
    return response.json();
  };
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(origin + '/api/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await page.waitForTimeout(100);
  }
  if (process.argv.includes('--account')) {
    await post('auth/local', {});
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await go('/workspace', '.welcome-composer');
    await button('Collapse navigation').click();
    await page.locator('.profile-menu summary').click();
    await button('Sign out').click();
    await page.waitForURL('**/login');
    assert.equal((await (await page.request.get('/api/session')).json()).user, null);
    await page.reload();
    await button('Open local workspace').waitFor();
    assert.equal(await page.locator('.runly-app').count(), 0);
    await button('Open local workspace').click();
    await page.locator('.welcome-composer').waitFor();
    await go('/settings', '.account-section');
    await page.locator('.account-section').getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/login');
    await go('/signup', 'input[name=name]');
    await page.locator('input[name=name]').fill('Test member');
    await page.locator('input[name=email]').fill('member@example.test');
    await page.locator('input[name=password]').fill('a strong test password');
    await page.locator('.auth-submit').click();
    await page.locator('.welcome-composer').waitFor();
    assert.equal(await page.locator('.side-admin').count(), 0);
    await go('/settings', '.account-section');
    await page.getByLabel('Display name').fill('Updated member');
    await button('Save profile').click();
    await page.getByText('Profile saved').waitFor();
    await page.getByLabel('Current password', { exact: true }).fill('a strong test password');
    await page.getByLabel('New password', { exact: true }).fill('a different strong password');
    await button('Update password').click();
    await page.getByText(/Password updated/).waitFor();
    await page.locator('.account-section').getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/login');
    await page.locator('input[name=email]').fill('member@example.test');
    await page.locator('input[name=password]').fill('a different strong password');
    await page.locator('.auth-submit').click();
    await page.locator('.welcome-composer').waitFor();
    await go('/admin', '.error-notice');
    assert.equal(await page.locator('.admin-nav').count(), 0);
  } else {
    await go('/projects', '.auth-submit');
    await button('Open local workspace').click();
    await page.waitForURL('**/projects');
    const folder = await post('projects', { name: 'Studio notes', kind: 'app' });
    const chat = await post('chats', { projectId: folder.id, name: 'Launch research' });
    await post('chats', { projectId: folder.id, name: 'Draft outline' });
    const template = await post('projects', {
      name: 'Portfolio',
      kind: 'app',
      templateId: 'portfolio',
    });
    const folderPath = '/project/' + folder.id,
      chatPath = '/chat/' + chat.id;
    await go(folderPath, '.project-row-link');
    await button('Switch to light theme').click();
    await page.reload();
    await page.locator('.project-row-link').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await shot('audit-project');
    await page.getByLabel('Project options', { exact: true }).click();
    await button('Project settings').click();
    await shot('audit-dialog');
    await page.keyboard.press('Escape');
    await page.locator('.project-row-link').filter({ hasText: 'Launch research' }).click();
    await page.locator('.run-composer').waitFor();
    await page.getByLabel('Run mode').selectOption('agent');
    assert.equal(
      await page
        .locator('.artifact-panel,.preview-toolbar,[aria-label="Show workspace panel"]')
        .count(),
      0,
    );
    await shot('audit-chat');
    const prompt = page.getByLabel('Message Runly');
    async function composer() {
      const size = () =>
        prompt.evaluate((e) => [
          e.offsetHeight,
          e.scrollHeight,
          e.closest('form,.run-composer').offsetHeight,
        ]);
      const send = button('Send message');
      assert.ok(await send.isDisabled());
      await prompt.fill('One');
      assert.ok(await send.isEnabled());
      const small = await size();
      assert.ok(small[0] <= 26 && small[2] <= 96, small.join(','));
      await prompt.press('Shift+Enter');
      await prompt.pressSequentially('Two');
      assert.equal((await size())[0], 48);
      await prompt.fill('More text\n'.repeat(40));
      const large = await size();
      assert.ok(large[0] <= 192 && large[1] > large[0]);
      await prompt.fill('');
      assert.deepEqual(await size(), small);
      console.log(page.url(), small, large);
    }
    await composer();
    await page.locator('.profile-menu summary').click();
    await button('Dark appearance').click();
    await shot('audit-dark');
    await go('/chat/' + template.chatId, '.preview-toolbar');
    await page.frameLocator('iframe').locator('h1').waitFor();
    await shot('audit-build');
    await button('Collapse navigation').click();
    await page.setViewportSize({ width: 1600, height: 930 });
    await shot('audit-studio-wide');
    await button('Expand navigation').click();
    await page.setViewportSize({ width: 1280, height: 800 });
    const preview = '/api/chats/' + template.chatId + '/preview';
    assert.equal((await page.request.get(preview + '?path=missing.html')).status(), 404);
    assert.equal((await page.request.get(preview + '?path=other.js')).status(), 400);
    assert.ok(
      (
        await page.request.put('/api/chats/' + template.chatId + '/files', {
          data: { path: 'about.html', content: '<h1>About our studio</h1>' },
        })
      ).ok(),
    );
    await page.reload();
    await page.getByLabel('Preview page').selectOption('about.html');
    await page.frameLocator('iframe').getByText('About our studio').waitFor();
    await button('Refresh preview').click();
    await page.frameLocator('iframe').getByText('About our studio').waitFor();
    assert.ok(
      (await page.getByLabel('Open preview in a new tab').getAttribute('href')).endsWith(
        'path=about.html',
      ),
    );
    await page.getByLabel('Preview device size').selectOption('mobile');
    await button('Code').click();
    await page.locator('.code-editor').waitFor();
    assert.equal(await page.locator('.code-editor').inputValue(), '<h1>About our studio</h1>');
    await button('Files').click();
    await page.locator('.file-tree').waitFor();
    await button('Preview').click();
    await button('Refresh preview').click();
    await page.locator('.project-chat-parent').click();
    await page.locator('.projects-page').waitFor();
    assert.equal(await page.locator('iframe,.artifact-panel').count(), 0);
    await page.getByRole('link', { name: 'Automations', exact: true }).click();
    await button('New content draft').click();
    await page.locator('textarea[name=content]').fill('Draft for the workspace check');
    await button('Save content').click();
    await page.getByText('Draft for the workspace check', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Connectors', exact: true }).click();
    await page.locator('.connection-grid').waitFor();
    await go('/admin', '.operations-metrics');
    await shot('audit-admin');
    assert.equal(
      await page
        .locator('.admin-nav')
        .getByText(/keys|routing/i)
        .count(),
      0,
    );
    await button('30 days').click();
    assert.equal(await page.locator('.daily-bars button').count(), 30);
    await button('Workflows').click();
    await page.getByLabel('Filter workflows').selectOption('failed');
    await button('Usage').click();
    await page.getByText('Model performance', { exact: true }).waitFor();
    for (const label of ['Accounts & billing', 'Projects & chats', 'System', 'Activity log']) {
      await button(label).click();
      await page.locator('.admin-section h2').waitFor();
      if (label === 'Accounts & billing') {
        await button('Manage').click();
        await page.getByLabel('24-hour credit limit').fill('600');
        await button('Save account').click();
        await page.getByText(/600 limit/).waitFor();
      }
      if (label === 'System') {
        await page.getByLabel('Workspace announcement').fill('Scheduled maintenance on Friday');
        await button('Save settings').click();
        await page.locator('.announcement').waitFor();
        await shot('audit-system');
      }
    }
    for (const width of [820, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await go('/workspace', '.welcome-composer');
      const context = page.getByLabel('Project context');
      assert.equal(await context.inputValue(), '');
      await context.selectOption(folder.id);
      assert.equal(await context.inputValue(), folder.id);
      await fits();
      await context.selectOption('');
      await composer();
      await fits();
      await shot('audit-home-' + width);
      await go(chatPath, '.run-composer');
      await composer();
      await fits();
      await shot('audit-chat-' + width);
      await go('/chat/' + template.chatId, '.preview-toolbar');
      await fits();
      await shot('audit-preview-' + width);
      assert.ok(
        await page
          .locator('.artifact-panel')
          .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight + 1),
        'preview clipped at ' + width,
      );
      await button('Hide workspace panel').click();
      await prompt.waitFor();
      await button('Show workspace panel').click();
      await page.locator('iframe').waitFor();
      if (width < 761) {
        await button('Open navigation').click();
        await page.waitForTimeout(300);
      }
      const mid = (selector) =>
        page.locator(selector).evaluate((el) => {
          const b = el.getBoundingClientRect();
          return b.y + b.height / 2;
        });
      assert.ok(Math.abs((await mid('.side-brand .brand')) - (await mid('.side-brand'))) < 2);
      if (width < 761) await page.keyboard.press('Escape');
      await go(folderPath, '.project-row-link');
      await fits();
      await shot('audit-project-' + width);
      await go('/admin', '.operations-metrics');
      await fits();
      await shot('audit-admin-' + width);
    }
  }
  assert.deepEqual(errors, []);
  console.log('Workspace audit passed');
} finally {
  await browser?.close();
  child.kill();
}
