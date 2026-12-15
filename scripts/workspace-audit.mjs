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
  if (process.argv.includes('--phone')) {
    await post('auth/local', {});
    const profile = await page.request.patch('/api/me', {
      data: { name: 'Account', avatar: 'evergreen' },
    });
    assert.ok(profile.ok(), await profile.text());
    const chat = await post('chats', { name: 'Studio journal' });
    const base = '/api/chats/' + chat.id;
    await page.setViewportSize({ width: 425, height: 816 });
    await go('/workspace', '.phone-dock');
    const avatar = button('Account menu');
    await avatar.locator('[data-avatar=evergreen]').waitFor({ state: 'attached' });
    assert.deepEqual(
      await avatar.evaluate((el) => {
        const style = getComputedStyle(el);
        const picture = el.querySelector('.sky-avatar');
        return [
          style.backgroundColor,
          style.borderTopWidth,
          el.offsetWidth,
          el.offsetHeight,
          picture.offsetWidth,
          picture.offsetHeight,
        ];
      }),
      ['rgba(0, 0, 0, 0)', '0px', 44, 44, 40, 40],
    );
    await page.setViewportSize({ width: 320, height: 568 });
    const composer = await page.locator('.welcome-composer').boundingBox();
    const dockBounds = await page.locator('.phone-dock').boundingBox();
    assert.ok(composer && dockBounds && composer.y + composer.height < dockBounds.y);
    await fits();
    await page.setViewportSize({ width: 425, height: 816 });
    await avatar.click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('link', { name: /Usage & billing/ }).click();
    await page.getByRole('heading', { name: 'Usage & billing' }).waitFor();
    const openNav = button('Open navigation');
    const closeNav = button('Close navigation');
    await openNav.press('Enter');
    await closeNav.waitFor();
    const sidebar = page.getByRole('complementary', { name: 'Workspace navigation' });
    assert.equal(await closeNav.evaluate((el) => el === document.activeElement), true);
    assert.equal(await sidebar.getByRole('link', { name: 'Manage projects' }).count(), 1);
    assert.equal(await sidebar.locator('.side-nav a[href="/projects"]').count(), 0);
    assert.ok(
      await sidebar.evaluate((el) => {
        const sample = document.createElement('span');
        sample.style.backgroundColor = 'var(--sidebar)';
        el.append(sample);
        const matches =
          getComputedStyle(el).backgroundColor === getComputedStyle(sample).backgroundColor;
        sample.remove();
        return matches;
      }),
      'The drawer must cover the page behind it',
    );
    await page.keyboard.press('Escape');
    assert.equal(await openNav.evaluate((el) => el === document.activeElement), true);
    await openNav.click();
    await closeNav.click();
    assert.equal(await openNav.getAttribute('aria-expanded'), 'false');
    await page.setViewportSize({ width: 320, height: 568 });
    assert.equal(await page.locator('.app-quick,.studio-switch,.side-brand .mark').count(), 0);
    await fits();
    await page.setViewportSize({ width: 425, height: 816 });
    await go('/workspace', '.phone-dock');
    await avatar.click();
    await page.locator('.phone-sheet').getByText('Dark appearance').click();
    await page.keyboard.press('Escape');
    await shot('phone-start');
    const dock = page.locator('.phone-dock');
    await dock.getByLabel('Projects').click();
    await page.locator('.projects-heading').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await dock.getByLabel('Chats').click();
    await page.getByRole('searchbox').fill('journal');
    const row = page.locator('.hub-item a').first();
    await row.click();
    const input = page.getByLabel('Message Runly');
    await input.fill('Draft one');
    await input.press('Shift+Enter');
    await input.pressSequentially('Second line');
    const saved = page.waitForResponse(
      (r) => r.url().endsWith(base) && r.request().method() === 'PATCH',
    );
    await page.getByLabel('Close conversation').click();
    assert.ok((await saved).ok());
    await row.click();
    await input.waitFor();
    assert.equal(await input.inputValue(), 'Draft one\nSecond line');
    await page.getByLabel('Conversation options').click();
    await button('Share project').waitFor();
    await page.keyboard.press('Escape');
    await input.fill('Keep the navigation short');
    // Deterministic event fixture. No model or paid account is contacted.
    let state = 'idle';
    const streamId = 'test-stream';
    await page.route('**' + base + '/jobs', (route) => {
      state = 'running';
      return route.fulfill({ status: 202, json: { id: streamId } });
    });
    await page.route('**' + base + '/snapshot', async (route) => {
      const data = await (await route.fetch()).json();
      if (state !== 'idle') {
        data.chat.draft = '';
        data.messages = [
          {
            id: 'first',
            created_at: Date.now(),
            role: 'user',
            content: 'Keep the navigation short',
          },
        ];
        data.jobs = [{ id: streamId, status: state, kind: 'chat', created_at: Date.now() }];
      }
      return route.fulfill({ json: data });
    });
    await page.addInitScript(() => {
      const Real = window.EventSource;
      window.EventSource = class extends EventTarget {
        constructor(url) {
          super();
          if (!url.includes('test-stream')) return new Real(url);
          window.emitDelta = (text, id) =>
            this.onmessage?.({
              data: JSON.stringify({ id, type: 'delta', payload: JSON.stringify({ text }) }),
            });
        }
        close() {}
      };
    });
    await page.reload();
    await input.fill('Keep the navigation short');
    await button('Send message').click();
    await button('Stop response').waitFor();
    await page.waitForFunction(() => window.emitDelta);
    await page.evaluate(() => {
      window.emitDelta('First paragraph.', 1);
      window.emitDelta('duplicate', 1);
    });
    await page.getByText('First paragraph.', { exact: true }).waitFor();
    await shot('phone-stream');
    await page.evaluate(() => {
      for (let i = 2; i < 150; i++) window.emitDelta('More text in the response.\n', i);
    });
    const scroll = page.locator('.conversation-scroll');
    await page.waitForFunction(
      () => document.querySelector('.conversation-scroll').scrollTop > 800,
    );
    await scroll.evaluate((e) => {
      e.scrollTop = 0;
    });
    await page.waitForTimeout(80);
    await page.evaluate(() => window.emitDelta('Last paragraph.', 150));
    await page.getByText(/Last paragraph/).waitFor();
    assert.equal(await scroll.evaluate((e) => e.scrollTop), 0);
    await page.route('**/api/jobs/test-stream/cancel', (route) => {
      state = 'cancelled';
      return route.fulfill({ json: { ok: true } });
    });
    await button('Stop response').click();
    await button('Stop response').waitFor({ state: 'hidden' });
    await fits();
  } else if (process.argv.includes('--account')) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await go('/', '.sky-prompt');
    await shot('landing-new');
    await page.locator('.example-stage').scrollIntoViewIfNeeded();
    await shot('walk-new');
    await button('Use this brief').click();
    assert.match(await page.getByLabel('Describe your idea').inputValue(), /pottery/);
    await page.locator('.night-bar').getByText('Resources').hover();
    await page.locator('.sky-menu').getByText('Documentation').click();
    await page.waitForURL('**/docs');
    await page.getByLabel('Search documentation').fill('project');
    await shot('docs-new');
    for (const section of ['product', 'solutions']) {
      await go('/' + section, '.guide-directory');
      const routes = await page
        .locator('.guide-directory a')
        .evaluateAll((links) => links.map((a) => a.pathname));
      assert.equal(routes.length, section === 'product' ? 6 : 3);
      for (const route of routes) {
        await go(route, '.feature-guide');
        assert.ok(await page.getByLabel('Try this brief').inputValue());
        assert.equal(await page.locator('dialog[open]').count(), 0);
      }
    }
    assert.equal(await page.locator('.support-page > nav').count(), 0);
    await post('auth/local', {});
    await go('/', '.welcome-composer');
    await page.waitForURL('**/workspace');
    assert.equal(
      await page.locator('.app-quick,.studio-switch,.side-brand .mark,.sky-prompt').count(),
      0,
    );

    const standalone = await post('chats', { name: 'Weekly planner' });
    await go('/chat/' + standalone.id, '.conversation-title');
    await page.getByLabel('Conversation options').click();
    await page.getByRole('link', { name: 'Conversation settings' }).click();
    await page.getByLabel('Conversation name').fill('Studio newsletter');
    await button('Save changes').click();
    await page.locator('.conversation-title h1').getByText('Studio newsletter').waitFor();
    await go('/feedback', '.feedback-submit');
    await page.locator('.feedback-submit .field-trigger').click();
    await page.getByRole('option', { name: 'Bug report', exact: true }).click();
    await page.getByLabel('Title', { exact: true }).fill('Calendar issue');
    await page.getByLabel('Details', { exact: true }).fill('December bookings do not appear');
    await button('Post feedback').click();
    await page.getByText('Your feedback is on the board.').waitFor();
    await page.locator('.feedback-items').getByText('Bug report', { exact: true }).waitFor();
    await page.getByLabel('Feedback type').click();
    await page.getByRole('option', { name: 'Feature requests' }).click();
    await page.locator('.feedback-items').waitFor({ state: 'detached' });
    await page.getByLabel('Feedback type').click();
    await page.getByRole('option', { name: 'Bug reports' }).click();
    await page.getByRole('heading', { name: 'Calendar issue' }).waitFor();
    await go('/workspace', '.welcome-composer');
    await button('New project').click();
    await page.getByLabel('Project name', { exact: true }).fill('Calendar');
    await button('Create project').click();
    await page.getByLabel('Manage Calendar', { exact: true }).click();
    await page.getByRole('button', { name: /^Knowledge/ }).click();
    const picker = page.getByLabel('Choose a knowledge file');
    const upload = button('Upload file');
    assert.ok(await upload.isDisabled());
    assert.equal(await picker.evaluate((el) => getComputedStyle(el).opacity), '0');
    await picker.setInputFiles({
      name: 'calendar.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# Calendar'),
    });
    await upload.click();
    await page.getByRole('link', { name: /calendar\.md/ }).waitFor();
    assert.ok(await upload.isDisabled());
    await page.getByRole('button', { name: 'Remove calendar.md' }).click();
    await page.getByText('No knowledge files yet').waitFor();
    await page.keyboard.press('Escape');
    await button('New chat in Calendar').click();
    await page.locator('.run-composer').waitFor();
    await button('Run mode').click();
    await page.getByRole('option', { name: 'Auto', exact: true }).waitFor();
    await shot('mode-new');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.phone-dock').count(), 0);
    await button('Collapse navigation').click();
    const expand = button('Expand navigation');
    await expand.hover();
    assert.equal(await expand.getAttribute('aria-expanded'), 'false');
    await expand.click();
    await page.locator('.app-sidebar').waitFor();
    assert.equal(
      await button('Collapse navigation').evaluate((el) => el === document.activeElement),
      true,
    );
    await page.locator('.profile-menu summary').click();
    await shot('drawer-new');
    await button('Sign out').click();
    await page.waitForURL('**/login');
    assert.equal((await (await page.request.get('/api/session')).json()).user, null);
    await page.reload();
    await button('Open local workspace').waitFor();
    assert.equal(await page.locator('.runly-app').count(), 0);
    await button('Open local workspace').click();
    await page.locator('.welcome-composer').waitFor();
    await go('/settings', '.account-section');
    const policies = page.getByRole('navigation', { name: 'Help and policies' });
    const signOut = page.locator('.account-section').getByRole('button', { name: 'Sign out' });
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const links = await policies.boundingBox();
      const action = await signOut.boundingBox();
      assert.ok(links && action && action.y >= links.y + links.height);
      assert.ok(action.height <= 48, `Sign out is ${action.height}px tall`);
      await fits();
    }
    await policies.getByRole('link', { name: 'Terms of Service' }).click();
    await page.getByRole('heading', { name: 'Terms of Service' }).waitFor();
    await page.goBack();
    await signOut.waitFor();
    await page.setViewportSize({ width: 1280, height: 800 });
    await signOut.click();
    await page.waitForURL('**/login');
    await go('/signup', 'input[name=name]');
    await page.locator('input[name=name]').fill('Test member');
    await page.locator('input[name=email]').fill('member@example.test');
    await page.locator('input[name=password]').fill('a strong test password');
    await page.locator('#policy-agreement').check();
    await page.locator('.auth-submit').click();
    await page.locator('.welcome-composer').waitFor();
    assert.equal(await page.locator('.side-admin').count(), 0);
    await go('/settings', '.account-section');
    await page.getByLabel('Display name').fill('Updated member');
    await button('evergreen').click();
    await button('Save profile').click();
    await page.getByText('Profile saved').waitFor();
    await page.reload();
    await page.locator('.profile-menu [data-avatar=evergreen] svg').waitFor();
    await shot('avatar-saved');
    assert.equal(await button('evergreen').getAttribute('aria-pressed'), 'true');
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
    await go('/workspace', '.welcome-composer');
    await page.locator('.profile-menu summary').click();
    await button('Dark appearance').click();
    await page.locator('.profile-menu summary').click();
    await button('Light appearance').click();
    await go(folderPath, '.project-row-link');
    await page.reload();
    await page.locator('.project-row-link').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await shot('audit-project');
    await page.locator('.project-tabs').getByText('Settings').click();
    await page.waitForURL((url) => url.searchParams.get('view') === 'settings');
    await page.reload();
    await page.locator('.project-settings textarea[name=instructions]').fill('Use short headings');
    await shot('audit-settings');
    await button('Save changes').click();
    await page.getByText('Project settings saved').waitFor();
    assert.equal(
      (await (await page.request.get('/api/projects/' + folder.id)).json()).instructions,
      'Use short headings',
    );
    await page.locator('.project-row-link').filter({ hasText: 'Launch research' }).click();
    await page.locator('.run-composer').waitFor();
    await page.getByLabel('Run mode').click();
    await page.getByRole('option', { name: 'Build', exact: true }).click();
    assert.equal(
      await page
        .locator('.artifact-panel,.preview-toolbar,[aria-label="Show workspace panel"]')
        .count(),
      0,
    );
    await shot('audit-chat');
    assert.equal(await page.locator('.runly-app .sky .cloud-layer').count(), 4);
    await go('/chat/' + template.chatId, '.preview-toolbar');
    await page.frameLocator('iframe').locator('h1').waitFor();
    await shot('audit-studio-day');
    await go(chatPath, '.run-composer');
    const prompt = page.getByLabel('Message Runly');
    async function composer() {
      const size = () =>
        prompt.evaluate((e) => [
          e.offsetHeight,
          e.scrollHeight,
          e.closest('form,.run-composer').offsetHeight,
        ]);
      const send = page.locator('.composer-send');
      assert.ok(await send.isDisabled());
      await prompt.fill('One');
      assert.ok(await send.isEnabled());
      const small = await size();
      assert.ok(
        small[0] <= 26 &&
          small[2] <=
            (page.viewportSize().width < 761 && page.url().endsWith('/workspace') ? 130 : 96),
        small.join(','),
      );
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
    assert.equal(await page.locator('.runly-app .stars').count(), 1);
    await button('Share project').click();
    await page.getByText('Project access', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await button('Collapse navigation').click();
    await page.setViewportSize({ width: 1600, height: 930 });
    await shot('audit-studio-wide');
    await button('Expand navigation').click();
    await page.locator('.runly-app:not(.tucked)').waitFor();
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
    await page.getByLabel('Preview page').click();
    await page.getByLabel('Search pages').fill('about');
    await button('/about.html').click();
    await page.frameLocator('iframe').getByText('About our studio').waitFor();
    await button('Refresh preview').click();
    await page.frameLocator('iframe').getByText('About our studio').waitFor();
    assert.ok(
      (await page.getByLabel('Open preview in a new tab').getAttribute('href')).endsWith(
        'path=about.html',
      ),
    );
    await page.getByLabel('Preview device size').click();
    await page.getByRole('option', { name: 'Mobile', exact: true }).click();
    await button('Code').click();
    await page.locator('.code-editor').waitFor();
    assert.equal(await page.locator('.code-editor').inputValue(), '<h1>About our studio</h1>');
    await button('Files').click();
    await page.getByLabel('Search files').fill('about');
    await button('Favorite about.html').click();
    await page.locator('.saved-files').click();
    assert.equal(await page.locator('.library-items > div').count(), 1);
    await button('List').click();
    await shot('audit-library');
    await page.locator('.library-items button').first().click();
    await page.locator('.code-editor').waitFor();
    await page.locator('.code-editor').fill('<h1>Studio team</h1>');
    await button('Save').click();
    await page.getByText('File saved', { exact: true }).waitFor();
    await button('Close view').click();
    await page.frameLocator('iframe').getByText('Studio team').waitFor();
    await button('Publish to project').click();
    await button('Publish').click();
    await page.getByLabel('Published link').waitFor();
    const url = await page.getByLabel('Published link').inputValue();
    assert.equal(await (await page.request.get(url)).text(), '<h1>Studio team</h1>');
    await button('Done').click();
    await button('More').click();
    await page.locator('.studio-release strong').filter({ hasText: /^1$/ }).waitFor();
    await button('Unpublish').click();
    await page.getByText('Publish a page to track opens').waitFor();
    assert.equal((await page.request.get(url)).status(), 404);
    await button('Runs').click();
    await page.locator('.run-history').waitFor();
    await button('Preview').click();
    await button('Refresh preview').click();
    await page.locator('.project-chat-parent').click();
    await page.locator('.projects-page').waitFor();
    assert.equal(await page.locator('iframe,.artifact-panel').count(), 0);
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Automations', exact: true }).click();
    await button('New content draft').click();
    await page.locator('textarea[name=content]').fill('Draft for the workspace check');
    await button('Save content').click();
    await page.getByText('Draft for the workspace check', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Connectors', exact: true }).click();
    await page.locator('.connection-grid').waitFor();
    const search = page.getByLabel('Search connectors');
    await search.fill('youtube');
    assert.deepEqual(await page.locator('.connection-card h2').allTextContents(), ['YouTube']);
    await button('Social posts').click();
    await button('Show all connectors').click();
    await button('Photos & video').click();
    assert.deepEqual(await page.locator('.connection-card h2').allTextContents(), [
      'Instagram',
      'YouTube',
    ]);
    await button('Enabled 0').click();
    await page.getByText('No connected accounts yet.').waitFor();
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
    await page.getByText('No workflows submitted in the last 30 days').waitFor();
    assert.equal(await page.locator('.daily-bars button').count(), 0);
    await button('Workflows').click();
    await page.getByLabel('Filter workflows').click();
    await page.getByRole('option', { name: 'failed' }).click();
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
    for (const width of [390, 320, 820]) {
      // Leave room for all requests in a viewport pass, including preview polling.
      const response = await page.request.get('/api/session');
      const limit = response.headers().ratelimit?.match(/r=(\d+);\s*t=(\d+)/);
      if (limit && Number(limit[1]) < 90) {
        await page.waitForTimeout((Number(limit[2]) + 1) * 1000);
      }
      await page.setViewportSize({ width, height: 844 });
      await go('/workspace', '.welcome-composer');
      const context = page.getByLabel('Project context');
      await context.click();
      await page.getByRole('option', { name: 'Studio notes', exact: true }).click();
      assert.match(await context.textContent(), /Studio notes/);
      await fits();
      await context.click();
      await page.getByRole('option', { name: 'No project' }).click();
      await composer();
      await fits();
      await shot('audit-home-' + width);
      await go(chatPath, '.run-composer');
      await composer();
      await fits();
      await shot('audit-chat-' + width);
      await go('/chat/' + template.chatId, '.workspace');
      if (width < 761) await button('Show workspace panel').click();
      await page.locator('.preview-toolbar').waitFor();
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
        await page.getByLabel('Close conversation').click();
        await page.locator('.project-back').waitFor();
      } else {
        const mid = (selector) =>
          page.locator(selector).evaluate((el) => {
            const b = el.getBoundingClientRect();
            return b.y + b.height / 2;
          });
        assert.ok(Math.abs((await mid('.side-brand .side-new')) - (await mid('.side-brand'))) < 2);
      }
      await go(folderPath, '.project-row-link');
      await fits();
      await shot('audit-project-' + width);
      if (width === 820) continue;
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
