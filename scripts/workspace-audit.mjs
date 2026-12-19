import { execFileSync } from 'node:child_process';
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
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: 'test',
    WAITLIST_ENABLED: 'false',
    LOCAL_MODE: 'true',
    AUTH_BACKEND: 'local',
    DATABASE_URL: '',
    DATABASE_PATH: ':memory:',
    MEDIA_PATH: 'test-results/audit-media',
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
  for (let i = 0; i < 250; i++) {
    if (
      await fetch(origin + '/api/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await page.waitForTimeout(100);
  }
  if (process.argv.includes('--composer')) {
    await post('auth/local', {});
    await post('projects', { kind: 'app', name: 'Composer notes' });
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      await go('/workspace', '.welcome-composer-main');
      const prompt = page.getByLabel('Message Runly');
      const mode = page.getByLabel('Conversation mode');
      const send = page.locator('.welcome-composer .composer-send');
      const context = page.getByLabel('Project context');
      await context.click();
      await page.getByRole('option', { name: 'Composer notes', exact: true }).click();
      assert.match(await context.textContent(), /Composer notes/);
      await context.click();
      await page.getByRole('option', { name: 'No project', exact: true }).click();
      assert.ok(await send.isDisabled());
      await prompt.fill('One line');
      assert.ok(await send.isEnabled());
      const single = await prompt.evaluate((el) => el.offsetHeight);
      const compact = await page.locator('.welcome-composer-main').boundingBox();
      assert.ok(single <= 26 && compact.height <= 64, 'The first line stays compact');
      await prompt.press('Shift+Enter');
      await prompt.pressSequentially('Second line');
      assert.ok(
        (await prompt.evaluate((el) => el.offsetHeight)) > single,
        'The input expands for another line',
      );
      await prompt.fill('');
      await button('Create an image').click();
      assert.match(await mode.textContent(), /Image/);
      assert.equal(await prompt.getAttribute('placeholder'), 'Describe an image…');
      await button('Explore a topic').click();
      assert.match(await mode.textContent(), /Chat/);
      assert.match(await prompt.inputValue(), /learn/);
      await button('Write or edit').click();
      assert.match(await prompt.inputValue(), /revise/);
      await page.getByLabel('Attach a text file or picture').setInputFiles({
        name: 'brief.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test brief'),
      });
      await page.locator('.attachment-chip').getByText('brief.txt').waitFor();
      await button('Remove attachment').click();
      await page.locator('.attachment-chip').waitFor({ state: 'detached' });
      await prompt.fill('');
      await mode.click();
      await page.getByRole('option', { name: 'Auto', exact: true }).click();
      await fits();
      await shot('composer-home-' + width);
      if (width <= 760) {
        const form = await page.locator('.welcome-composer-main').boundingBox();
        const dock = await page.locator('.phone-dock').boundingBox();
        assert.ok(form.y + form.height < dock.y, 'Composer clears the mobile dock');
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await go('/workspace', '.welcome-composer-main');
    await page.getByLabel('Conversation mode').click();
    await page.getByRole('option', { name: 'Chat', exact: true }).click();
    const message = 'Help me explore a simple idea';
    await page.getByLabel('Message Runly').fill(message);
    await button('Send message').click();
    await page.waitForURL('**/chat/*');
    const id = new URL(page.url()).pathname.split('/').at(-1);
    const saved = await page.request.get('/api/chats/' + id);
    assert.ok(saved.ok());
    assert.equal((await saved.json()).name, message);
    assert.deepEqual(errors, []);
    console.log('Compact composer, prompt starters, context and attachments verified');
  } else if (process.argv.includes('--tools')) {
    await post('auth/local', {});
    await go('/workspace', '.side-nav');
    const nav = page.locator('.side-nav');
    const more = nav.getByRole('button', { name: 'More', exact: true });
    await nav.getByRole('link', { name: 'Library', exact: true }).click();
    await page.getByRole('heading', { name: 'Library', exact: true }).waitFor();
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await more.click();
    await nav.getByRole('link', { name: 'Video editor', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await nav.getByRole('link', { name: 'New chat', exact: true }).click();
    const menu = page.locator('.profile-menu summary');
    await menu.click();
    await page.locator('.account-balance').waitFor();
    await shot('tools-account');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Search chats' }).click();
    await page.getByRole('searchbox').waitFor();
    assert.ok(await page.getByRole('searchbox').evaluate((el) => document.activeElement === el));
    await more.click();
    await nav.getByRole('link', { name: 'Automations', exact: true }).click();
    await page.locator('.studio-coming').waitFor();
    await shot('tools-automations');
    await go('/schedule', '.connection-card');
    assert.ok(page.url().endsWith('/connect'));
    await button('New content draft').click();
    await page.getByLabel('Post', { exact: true }).fill('Private draft');
    await button('Save draft').click();
    await page.locator('.content-posts').waitFor();
    await more.click();
    await nav.getByRole('link', { name: 'Connectors', exact: true }).click();
    await page.locator('.connection-card').first().waitFor();
    await shot('tools-connect');
    await page.getByLabel('Search connectors').fill('drive');
    assert.equal(await page.locator('.connection-card').count(), 1);
    await nav.getByText('Plugins').click();
    await page.locator('.plugin-card').first().waitFor();
    await shot('tools-plugins');
    const toggle = page.locator('.plugin-controls button').first();
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') await toggle.click();
    await page.getByText('Try in chat').first().click();
    await page.locator('.welcome-composer').waitFor();
    assert.ok(await page.locator('.welcome-composer textarea').inputValue());
    await menu.click();
    await button('Dark appearance').click();
    await shot('tools-dark');
    const sizes = [
      [960, 580],
      [820, 800],
      [390, 844],
      [320, 568],
    ];
    for (const [path, marker] of [
      ['connect', '.connection-card'],
      ['plugins', '.plugin-card'],
      ['automations', '.studio-coming'],
      ['assets', '.asset-page'],
    ]) {
      await go('/' + path, marker);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        await fits();
        if (width === 390 || width === 820) await shot('tools-' + path + width);
      }
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      if (width <= 760) await button('Open navigation').click();
      await page.waitForTimeout(350);
      assert.ok(
        await nav.evaluate((el) => {
          const rect = el.closest('aside').getBoundingClientRect();
          return (
            Math.abs(rect.left) < 1 &&
            rect.top === 0 &&
            Math.abs(rect.bottom - innerHeight) < 1 &&
            [...el.children].every((a) => a.scrollWidth <= a.clientWidth + 1)
          );
        }),
        'Sidebar fills the left edge with no clipped labels at ' + width,
      );
      await menu.click();
      await page.locator('.account-balance').waitFor();
      await shot('tools-menu' + width);
      assert.ok(
        await page.locator('.profile-popover').evaluate((el) => {
          const rect = el.getBoundingClientRect(),
            side = el.closest('aside').getBoundingClientRect();
          return (
            rect.left >= side.left &&
            rect.right <= side.right &&
            rect.top >= 0 &&
            rect.bottom <= innerHeight &&
            el.scrollWidth <= el.clientWidth + 1
          );
        }),
      );
      await page.keyboard.press('Escape');
      if (width <= 760 && (await button('Close navigation').isVisible()))
        await button('Close navigation').click();
    }
    console.log('Workspace tools verified');
  } else if (process.argv.includes('--preview')) {
    await post('auth/local', {});
    const chat = await post('chats', { name: 'Preview check' });
    for (const [path, content] of Object.entries({
      'index.html':
        '<!doctype html><link rel="stylesheet" href="style.css"><script defer src="./counter.js"></script><button>Count</button><a href="about.html">About</a>',
      'about.html': '<h1>About</h1>',
      'style.css': 'button{color:rgb(55, 46, 88)}',
      'counter.js': "document.querySelector('button').onclick=e=>e.target.textContent='Clicked'",
    })) {
      const saved = await page.request.put('/api/chats/' + chat.id + '/files', {
        data: { path, content },
      });
      assert.ok(saved.ok(), await saved.text());
    }
    await page.route('**/landing/cirrus-2.webp*', (r) => r.abort());
    await go('/chat/' + chat.id, '.preview-toolbar');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.cloud-layer[data-retry]').length === 2 &&
        [...document.querySelectorAll('.cloud-layer')].every((i) => i.naturalWidth === 960),
      null,
      { timeout: 4000 },
    );
    await shot('daylight-build');
    await page.locator('.profile-menu summary').click();
    await page.locator('.profile-menu summary').click();
    for (const tab of ['More', 'Files', 'Code']) {
      await button(tab).click();
      await page.waitForTimeout(320);
      const bar = page.locator('.preview-toolbar');
      assert.equal(await bar.locator('.view-title').count(), 0);
      assert.equal(await bar.locator('button[aria-pressed=true]').count(), 1);
      if (tab === 'More') await shot('light-more');
    }
    await button('Preview').click();
    await button('More').click();
    for (const width of [390, 320, 760, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(350);
      const bar = page.locator('.preview-toolbar');
      assert.ok(
        await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        'light toolbar overflow at ' + width,
      );
      if (width === 390) await shot('light-more-phone');
    }
    await button('Preview').click();
    await page.locator('.profile-menu summary').click();
    await button('Dark appearance').click();
    const screen = page.frameLocator('iframe');
    const count = screen.getByText('Count', { exact: true });
    assert.equal(await count.evaluate((b) => getComputedStyle(b).color), 'rgb(55, 46, 88)');
    await page.locator('iframe[data-loaded=yes]').waitFor();
    await shot('starting-preview');
    await button('Select element').click();
    await count.click();
    const note = page.getByLabel('Element comment');
    await note.waitFor({ timeout: 4000 });
    assert.equal(await count.count(), 1);
    await note.fill('Give this button a rounded border');
    await shot('visual-comment');
    const endpoint = '**/api/chats/' + chat.id + '/jobs';
    await page.route(endpoint, (route) =>
      route.fulfill({ status: 503, json: { error: 'Test provider is offline' } }),
    );
    const request = page.waitForRequest(endpoint);
    await button('Ask Runly').click();
    const edit = (await request).postDataJSON();
    assert.equal(edit.kind, 'agent');
    assert.equal(edit.config.allowExecution, false);
    assert.equal(edit.config.target.path, 'index.html');
    assert.equal(edit.config.target.text, 'Count');
    assert.match(edit.config.target.selector, /button/);
    assert.equal(edit.prompt, 'Give this button a rounded border');
    await page.getByText('Test provider is offline').waitFor({ timeout: 4000 });
    await page.unroute(endpoint);
    await button('Select parent').click();
    await page
      .locator('.visual-comment strong')
      .filter({ hasText: 'body' })
      .waitFor({ timeout: 4000 });
    await button('Cancel comment').click();
    await count.click();
    await screen.getByText('Clicked').waitFor();
    await screen.getByText('About').click();
    await screen.locator('h1').waitFor();
    await page.getByLabel('Preview page').click();
    await button('/').click();
    await count.waitFor();
    const panel = page.locator('.artifact-panel');
    const rect = await page.locator('.studio-divider').boundingBox();
    const before = (await panel.boundingBox()).width;
    await page.mouse.move(rect.x + 5, rect.y + 80);
    await page.mouse.down();
    await page.mouse.move(rect.x - 90, rect.y + 80, { steps: 12 });
    await page.mouse.up();
    await shot('split-view');
    const after = (await panel.boundingBox()).width;
    assert.ok(after > before + 40, 'Resize failed ' + before + ' -> ' + after);
    await button('Expand preview').click();
    await shot('wide-preview');
    assert.ok((await panel.boundingBox()).width > after + 100, 'Expansion failed');
    await page.getByLabel('Preview device size').click();
    await page.getByRole('option', { name: 'Mobile', exact: true }).click();
    await page.waitForTimeout(420);
    assert.ok(Math.abs((await page.locator('iframe').boundingBox()).width - 390) < 1);
    await page.keyboard.press('Escape');
    await button('Code').click();
    await page.locator('.code-editor').waitFor();
    await button('Preview').click();
    await button('Refresh preview').click();
    await count.click();
    for (const width of [1640, 1260, 1040, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 840 });
      await page.waitForTimeout(420);
      await fits();
      const dims = await page
        .locator('.preview-toolbar')
        .evaluate((b) => [b.clientWidth, b.scrollWidth]);
      assert.ok(dims[1] <= dims[0] + 1, 'Toolbar overflow at ' + width + ' ' + dims);
      if (width === 390) {
        await shot('phone-preview');
        await button('Select element').click();
        await screen.getByText('About').click();
        await page.getByLabel('Element comment').waitFor({ timeout: 4000 });
        await shot('phone-comment');
        await button('Cancel comment').click();
      }
    }
    assert.deepEqual(errors, []);
    const empty = await post('chats', { name: 'Empty preview' });
    const put = await page.request.put('/api/chats/' + empty.id + '/files', {
      data: { path: 'style.css', content: 'body{color:black}' },
    });
    assert.ok(put.ok());
    await page.setViewportSize({ width: 1440, height: 840 });
    await go('/chat/' + empty.id, '.tip-stage');
    await shot('preview-guide');
    await button('Work with your files').click();
    await page.getByRole('heading', { name: 'Work with your files' }).waitFor();
    console.log('Preview behavior and responsive layout verified');
  } else if (process.argv.includes('--layers')) {
    await post('auth/local', {});
    await go('/editor', '.film-drop');
    const paths = ['test-results/layer-base.mp4', 'test-results/layer-overlay.mp4'];
    for (const [i, path] of paths.entries())
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          i ? 'color=c=blue:s=320x180:d=2:r=30' : 'color=c=red:s=320x180:d=3:r=30',
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          path,
        ],
        { windowsHide: true },
      );
    await page.getByLabel('Import MP4').setInputFiles(paths);
    await button('Add layer-base.mp4 to timeline').click();
    await button('Add layer-overlay.mp4 as video layer').click();
    await page.locator('.video-layer-track button').first().click();
    const controls = page.locator('.video-layer-controls');
    await controls.locator('select').selectOption('3');
    await controls.locator('select').selectOption('0');
    await controls.locator('input').first().fill('1');
    await controls.locator('input').nth(1).fill('1');
    await shot('film-layer-controls');
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 90000 }),
      button('Export MP4').click(),
    ]);
    const exported = 'test-results/layered-edit.mp4';
    await download.saveAs(exported);
    const pixel = (at) =>
      execFileSync(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-ss',
          at,
          '-i',
          exported,
          '-vf',
          'scale=320:180,format=rgb24,crop=1:1:260:130',
          '-frames:v',
          '1',
          '-f',
          'rawvideo',
          '-',
        ],
        { windowsHide: true },
      );
    const before = pixel('0.5'),
      during = pixel('1.5'),
      after = pixel('2.5');
    assert.ok(before[0] > before[2] + 80);
    assert.ok(during[2] > during[0] + 80);
    assert.ok(after[0] > after[2] + 80);
    await go('/assets', '.asset-card');
    await page.getByRole('heading', { name: 'layer-base.mp4', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'layer-overlay.mp4', exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log('Video overlays, timing, export, and workspace assets verified');
  } else if (process.argv.includes('--multi')) {
    await post('auth/local', {});
    await go('/editor', '.film-drop');
    const paths = ['test-results/first.mp4', 'test-results/second.mp4'];
    for (const [i, path] of paths.entries())
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          i ? 'color=c=blue:s=180x320:d=2:r=30' : 'color=c=red:s=320x180:d=2:r=30',
          ...(i ? [] : ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2']),
          '-c:v',
          'libx264',
          path,
        ],
        { windowsHide: true },
      );
    await page.getByLabel('Import MP4').setInputFiles(paths);
    await page.locator('.bin-item').nth(1).waitFor();
    assert.equal(await page.locator('.film-clip').count(), 0);
    await page.locator('.bin-preview').first().dragTo(page.locator('.film-track'));
    await page.locator('.film-clip').waitFor();
    await page.getByLabel('Editing instructions').fill('add clip 2 then apply Cinema');
    await button('Apply edits').click();
    await page.locator('.film-clip:enabled').nth(1).waitFor();
    const b = await page.locator('.film-track').boundingBox();
    await page.mouse.move(b.x + b.width * 0.25, b.y + 24);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.85, b.y + 28, { steps: 9 });
    await shot('marquee');
    await page.mouse.up();
    await button('Delete selection').click();
    assert.equal(await page.locator('.film-clip').count(), 0);
    await button('Undo').click();
    await page.locator('.film-clip').nth(1).waitFor();
    await button('Objects').click();
    await button('Add Star').click();
    await button('Voiceover').click();
    await page.getByLabel('Voiceover script').fill('The mountains are calling.');
    await button('Generate voiceover').click();
    await page.locator('.narration audio').waitFor();
    await shot('film-voice');
    page.on('response', async (r) => {
      if (r.url().includes('/editor/export') && !r.ok()) console.log(await r.text());
    });
    const [file] = await Promise.all([
      page.waitForEvent('download', { timeout: 25000 }),
      button('Export MP4').click(),
    ]);
    await file.saveAs('test-results/multi.mp4');
    console.log(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'csv=p=0',
          'test-results/multi.mp4',
        ],
        { windowsHide: true },
      ).toString(),
    );
    await page.getByLabel('Project name').fill('Original edit');
    await button('Editor home').click();
    await shot('film-home');
    await button('Assets').click();
    await button('Preview first.mp4').click();
    await button('Play video').click();
    await button('Pause video').click();
    await shot('film-assets');
    await button('Templates').click();
    await page.locator('.film-home [data-look="Noir"]').click();
    await page.locator('.film-home').waitFor({ state: 'detached' });
    assert.equal(await page.getByLabel('Project name').inputValue(), 'Noir');
    assert.equal(await page.locator('.film-clip').count(), 0);
    await button('Editor home').click();
    await page.locator('.film-home article').filter({ hasText: 'Original edit' }).first().waitFor();
    await page.reload();
    await page
      .locator('.film-home article')
      .filter({ hasText: 'Original edit' })
      .first()
      .locator('button')
      .first()
      .click();
    assert.equal(await page.locator('.film-clip').count(), 2);
    console.log('Multi-track editor verified');
  } else if (process.argv.includes('--editor')) {
    await post('auth/local', {});
    const path = 'test-results/editor-source.mp4';
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=s=640x360:r=30:d=4',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=4',
        '-af',
        "volume=enable='between(t,1,2)':volume=0",
        '-c:v',
        'libx264',
        '-c:a',
        'aac',
        path,
      ],
      { windowsHide: true },
    );
    await go('/editor', '.film-drop');
    await page.setViewportSize({ width: 1884, height: 843 });
    const logo = page.locator('.film-agent .mark');
    await logo.evaluate((img) => img.decode());
    assert.equal(await logo.evaluate((img) => getComputedStyle(img).mixBlendMode), 'screen');
    await shot('editor-empty');
    assert.equal(
      await page
        .locator('.film-header')
        .getByText(/budget|publish/i)
        .count(),
      0,
    );
    await page.getByLabel('Canvas format').click();
    const menu = page.getByRole('listbox', { name: 'Canvas format' });
    assert.equal(
      await menu.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(39, 39, 41)',
    );
    await shot('film-format');
    await page.keyboard.press('Escape');
    await page.getByLabel('Import MP4').setInputFiles(path);
    await button('Add editor-source.mp4 to timeline').click();
    await page.locator('.film-player').waitFor();
    await button('Remove pauses').click();
    await page
      .waitForFunction(() => document.querySelector('.film-track')?.children.length === 3, null, {
        timeout: 10000,
      })
      .catch(async (e) => {
        console.log(await page.locator('.film').innerText());
        throw e;
      });
    await button('Subtitles').click();
    await page.getByPlaceholder('Caption for selected range').fill('A real edit');
    await button('Add caption').click();
    await shot('editor');
    await page.getByLabel('Editing instructions').fill('split at 0.5s then mute');
    await button('Apply edits').click();
    await page.locator('.film-pointer').waitFor();
    await page
      .locator('.film-pointer span')
      .filter({ hasText: 'Select clip' })
      .waitFor({ timeout: 2500 });
    await page.waitForTimeout(275);
    await page.screenshot({ path: 'test-results/editor-action.png' });
    await page.getByText('Local · Split · Volume applied').waitFor();
    assert.equal(await page.locator('.film-clip').count(), 3);
    await button('Undo').click();
    assert.equal(await page.locator('.film-clip').count(), 2);
    await button('Undo').click();
    await button('Redo').click();
    await button('Expand canvas').click();
    await shot('editor-wide');
    await button('Restore panels').click();
    assert.equal(await page.locator('.film-export-options').count(), 0);
    await button('Trim').click();
    for (const label of ['In', 'Timeline zoom']) {
      const control = page.getByLabel(label, { exact: true });
      await control.click();
      assert.equal(await control.evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
    }
    const handle = page.getByTitle('Drag range start');
    const b = await handle.boundingBox();
    await page.mouse.move(b.x + 5, b.y + 20);
    await page.mouse.down();
    await page.mouse.move(b.x + 90, b.y + 20, { steps: 7 });
    await page.mouse.up();
    assert.ok(Number(await page.getByLabel('In', { exact: true }).inputValue()) > 0);
    await page.getByLabel('In', { exact: true }).fill('0');
    await button('Motion').click();
    await page.getByTitle('Go to start').click();
    await button('Add keyframe').click();
    await page.getByTitle('Go to end').click();
    await button('Add keyframe').click({ timeout: 3500 });
    await page.getByLabel('Scale', { exact: true }).press('ArrowRight');
    await page.getByLabel('Rotation', { exact: true }).press('ArrowRight');
    assert.equal(await page.locator('.fx-key').count(), 2);
    await button('Flip X').click();
    await button('Color').click();
    await button('Vivid').click();
    await page.getByLabel('Blur', { exact: true }).press('ArrowRight');
    await shot('manual-color');
    await button('Audio').click();
    await page.getByLabel('Fade in', { exact: true }).press('ArrowRight');
    await button('Layers').click();
    await button('Box').click();
    await button('Title').click();
    await page.getByLabel('Title text').fill('Runly % 100');
    await button('Rise').click();
    await page.getByTitle('Go to end').click();
    const title = page.locator('[data-overlay="1"]');
    const box = await title.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 44, box.y + box.height / 2 - 25, { steps: 7 });
    await page.mouse.up();
    assert.ok(
      parseFloat(await title.evaluate((el) => el.style.left)) > 50,
      'Canvas title did not move',
    );
    await button('Undo').click();
    assert.equal(await title.evaluate((el) => el.style.left), '50%');
    await page.getByTitle('Go to end').click();
    await shot('manual-layers');
    assert.equal(await page.locator('.fx-track').count(), 2);
    page.on('response', async (r) => {
      if (r.url().includes('/editor/export') && !r.ok())
        console.log('export failed', r.status(), await r.text());
    });
    const dl = page.waitForEvent('download', { timeout: 15000 });
    await button('Export MP4').click();
    const file = await dl;
    await file.saveAs('test-results/editor-result.mp4');
    const seconds = Number(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'csv=p=0',
          'test-results/editor-result.mp4',
        ],
        { windowsHide: true },
      ).toString(),
    );
    assert.ok(seconds > 3 && seconds < 3.6, 'unexpected duration ' + seconds);
    await fits();
    await page.setViewportSize({ width: 390, height: 850 });
    await fits();
    await shot('editor-mobile');
    for (const width of [320, 375, 430, 840, 900, 1201, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      const h = page.locator('.film-header');
      const layout = await h.evaluate((el) => {
        const items = [...el.children]
          .map((n) => n.getBoundingClientRect())
          .filter((r) => r.width > 0);
        return items.every((r, i) => r.right <= innerWidth && (!i || r.left >= items[i - 1].right));
      });
      assert.ok(layout, 'editor toolbar collision at ' + width);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const target = await post('chats', { name: 'Edit destination' });
    await page.getByLabel('Canvas format').click();
    await page.getByRole('option', { name: '9:16', exact: true }).click();
    await button('Library').click();
    await button('Save to conversation').click();
    await page.getByLabel('Save in conversation').click();
    await page.getByRole('option', { name: 'Edit destination' }).click();
    await shot('save-dialog');
    await button('Save MP4').click();
    await page.getByText('Review in Connectors').waitFor({ timeout: 20000 });
    const jobs = await (await page.request.get('/api/chats/' + target.id + '/jobs')).json();
    assert.equal(jobs[0].kind, 'video');
    await go('/chat/' + target.id, '.runly-player');
    await button('Play video').click();
    await button('Pause video').click();
    assert.ok(
      await page
        .locator('.run-composer')
        .evaluate((el) => innerHeight - el.getBoundingClientRect().bottom >= 14),
    );
    await shot('video-player');
    await page
      .getByLabel('Attach project text file or picture')
      .setInputFiles('public/landing/frost-grain.png');
    await page.locator('.image-open img').waitFor();
    assert.equal(await page.locator('.build-name').count(), 0);
    await button('Enlarge Reference: frost-grain.png').click();
    await button('Close picture').click();
    await shot('video-result');
    await go('/workspace', '.activity-toggle');
    assert.equal(await page.locator('.home-tools nav').count(), 0);
    const apps = page.getByRole('navigation', { name: 'Studio apps' });
    assert.equal(await apps.locator('a').count(), 12);
    assert.ok(
      await apps.evaluate(
        (nav) =>
          nav.closest('.app-sidebar') &&
          [...nav.children].every(
            (link) =>
              link.scrollWidth <= link.clientWidth &&
              link.getBoundingClientRect().bottom <= nav.getBoundingClientRect().bottom,
          ),
      ),
    );
    await button('Activity').click();
    await shot('workspace-clouds');
    const size = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height',
        '-of',
        'csv=p=0',
        'test-results/audit-media/' + jobs[0].id + '.mp4',
      ],
      { windowsHide: true },
    ).toString();
    assert.equal(size.trim(), '720,1280');
    await go('/editor', '.film-clip');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Back to workspace' }).click();
    await page.waitForURL('**/workspace');
    await go('/connect', '.connection-grid');
    await fits();
    await button('Connect Higgsfield').click();
    await page.getByLabel('Key ID and secret').waitFor();
    await fits();
    assert.deepEqual(errors, []);
    console.log('Editor verified, exported seconds', seconds);
  } else if (process.argv.includes('--budget')) {
    await post('auth/local', {});
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 850 });
      await go('/usage', '.budget-pot');
      await page.getByText('$10.00', { exact: true }).first().waitFor();
      await button('Balance changes').click();
      await fits();
      await button('Model usage').click();
      await shot('budget-' + width);
      await go('/admin', '.operations-metrics');
      await button('Usage').click();
      await page.getByText('Estimated margin', { exact: true }).waitFor();
      await fits();
      await shot('admin-budget-' + width);
    }
    assert.deepEqual(errors, []);
    console.log('Budget views verified');
  } else if (process.argv.includes('--history')) {
    await post('auth/local', {});
    const a = await post('projects', { kind: 'app', name: 'First folder' });
    const second = await post('projects', { kind: 'app', name: 'Second folder' });
    const chat = await post('chats', { name: 'Recipe ideas', projectId: a.id });
    const solo = await post('chats', { name: 'Standalone' });
    await go('/chat/' + chat.id, '.conversation-title');
    const menu = page.locator('.history-panel');
    const option = (name) => menu.getByRole('menuitem', { name, exact: true });
    const row = (name) => page.locator('.app-sidebar .history-chat').filter({ hasText: name });
    const chatOptions = async (name) =>
      page
        .locator('.app-sidebar')
        .getByRole('button', { name: 'Options for ' + name, exact: true })
        .first()
        .click();
    await chatOptions('Recipe ideas');
    await option('Rename chat').waitFor();
    await shot('history-chat');
    await option('Rename chat').click();
    await menu.getByLabel('Chat name').fill('Sourdough');
    await menu.getByRole('button', { name: 'Save' }).click();
    await row('Sourdough').waitFor();
    await page.locator('.conversation-title').getByText('Sourdough').waitFor();
    await chatOptions('Sourdough');
    await option('Pin chat').click();
    await page.locator('.history-row .history-chat svg').waitFor();
    await chatOptions('Sourdough');
    await option('Move to project').click();
    await menu.getByRole('button', { name: 'Second folder' }).click();
    await page.getByRole('status').filter({ hasText: 'Chat moved' }).waitFor();
    assert.equal(
      (await (await page.request.get('/api/chats/' + chat.id)).json()).project_id,
      second.id,
    );
    await button('Manage First folder').click();
    await option('Delete project').waitFor();
    await shot('history-project');
    await option('Delete project').click();
    await menu.getByRole('button', { name: 'Cancel' }).click();
    await button('Manage First folder').click();
    await option('Rename project').click();
    await menu.getByLabel('Project name').fill('Baking');
    await menu.getByRole('button', { name: 'Save' }).click();
    await button('Manage Baking').click();
    await option('Delete project').click();
    await menu.getByRole('button', { name: 'Delete project' }).click();
    await button('Manage Baking').waitFor({ state: 'detached' });
    assert.ok(page.url().endsWith('/chat/' + chat.id));
    await chatOptions('Standalone');
    await option('Archive chat').click();
    await row('Standalone').waitFor({ state: 'detached' });
    await go('/chats', '.hub-heading');
    await button('Archived').click();
    await page.locator('.chat-list .history-options').first().click();
    await option('Restore chat').click();
    await go('/chat/' + solo.id, '.conversation-title');
    await page.getByLabel('Conversation options').click();
    await button('Delete chat').click();
    await menu.getByRole('button', { name: 'Delete chat' }).click();
    await page.waitForURL('**/workspace');
    assert.equal((await page.request.get('/api/chats/' + solo.id)).status(), 404);
    await go('/connect', '.content-desk');
    await button('New content draft').click();
    await shot('post-first');
    await page.getByLabel('Post', { exact: true }).fill('Bread is ready');
    await button('Save draft').click();
    await page.locator('.content-posts').getByText('Bread is ready').waitFor();
    await button('Edit draft').click();
    await page.locator('textarea[name=content]').fill('Fresh bread');
    await button('Save draft').click();
    await page.locator('.content-posts').getByText('Fresh bread').waitFor();
    await page.setViewportSize({ width: 375, height: 740 });
    await page.evaluate(() => localStorage.setItem('runly-theme', 'dark'));
    await go('/projects', '.project-rows');
    await page.locator('.project-rows .history-options').first().click();
    await option('Open project').waitFor();
    await shot('history-phone');
    await fits();
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    await go('/chats', '.chat-list');
    await page.locator('.chat-list .history-options').first().click();
    await option('Delete chat').click();
    await menu.getByRole('button', { name: 'Delete chat' }).click();
    await page.getByText('No chats yet').waitFor();
    await go('/connect', '.content-posts');
    await button('New content draft').click();
    await page.locator('textarea[name=content]').waitFor();
    await fits();
    await shot('post-phone');
    // Exercise a connected-account draft without publishing externally.
    const account = {
      id: '66666666-6666-4666-8666-666666666666',
      account_name: 'Test channel',
      provider: 'x',
      status: 'connected',
    };
    await page.route('**/api/connections', (route) =>
      route.fulfill({ json: { accounts: [account], providers: [], posts: [] } }),
    );
    let submitted;
    await page.route('**/api/content', (route) => {
      submitted = route.request().postDataJSON();
      return route.fulfill({ json: { id: 'test-draft' } });
    });
    await go('/connect', '.content-desk');
    await button('New content draft').click();
    await page.getByLabel('Post', { exact: true }).fill('Publishing draft');
    await shot('post-connected');
    await fits();
    await button('Save draft').click();
    await page.getByText('Draft saved', { exact: true }).waitFor();
    assert.equal(submitted.connectionId, account.id);
    assert.equal(submitted.scheduledAt, undefined);
    assert.equal(submitted.content, 'Publishing draft');
  } else if (process.argv.includes('--design')) {
    await go('/', '.sky-prompt');
    await button('Reject optional').click();
    await button('Product').hover();
    const menu = page.locator('.sky-menu');
    await menu.waitFor();
    assert.equal(await menu.locator('[data-preview=true]').count(), 0);
    await shot('design-navigation');
    await menu.getByText('Websites', { exact: true }).hover();
    await menu.locator('[data-preview=true]').waitFor();
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    await button('Product').hover();
    await page.mouse.move(5, 500);
    await menu.waitFor({ state: 'detached' });
    await button('Product').press('ArrowDown');
    await menu.locator('a:focus-visible').waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await button('Product').evaluate((el) => el === document.activeElement));
    for (const width of [1440, 980, 761, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 660));
      const sticky = page.locator('.night-bar[data-scrolled]');
      await sticky.waitFor();
      await shot('scroll-bar-' + width);
      const header = await sticky.boundingBox();
      assert.ok(header && Math.abs(header.y) <= 1, 'Pinned header at ' + width);
      if (width >= 761) {
        for (const label of ['Product', 'Solutions', 'Resources', 'Solutions', 'Product']) {
          await button(label).hover();
          await page.locator('.sky-menu[data-panel="' + label + '"]').waitFor();
          await page.waitForTimeout(85);
        }
        let left;
        for (const label of ['Solutions', 'Resources']) {
          await button(label).hover();
          await shot('scroll-' + label + '-' + width);
          const box = await menu.boundingBox();
          if (left !== undefined) assert.ok(Math.abs(left - box.x) < 1, 'The left edge stays put');
          left = box.x;
          assert.ok(
            box && box.x >= 0 && box.x + box.width <= width && box.y >= header.height - 1,
            'Menu fits at ' + width,
          );
          assert.equal(await menu.locator('a:focus').count(), 0);
        }
        await page.keyboard.press('Escape');
      }
      if (width === 390) {
        await button('Open menu').click();
        await page.locator('dialog.phone-menu[open]').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('dialog.phone-menu[open]').waitFor({ state: 'hidden' });
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await sticky.waitFor({ state: 'detached' });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await go('/solutions/small-businesses', '.brief-add');
    await page.locator('.brief-add').click();
    assert.match(await page.getByLabel('Try this brief').inputValue(), /summary/);
    await shot('design-business');
    assert.equal(
      await page.getByLabel('Try this brief').evaluate((el) => getComputedStyle(el).resize),
      'none',
    );
    await page.clock.setFixedTime(new Date(2026, 11, 18, 12));
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const dir of ['product', 'solutions', 'resources']) {
        await go('/' + dir, '.guide-directory');
        await fits();
        assert.ok(
          await page.locator('.guide-directory a').evaluateAll((links) =>
            links.every((link) => {
              const [icon, copy, arrow] = Array.from(link.children, (el) =>
                el.getBoundingClientRect(),
              );
              return icon.right < copy.left && copy.right < arrow.left;
            }),
          ),
          dir + ' icons never overlap text',
        );
        if (dir === 'product' && width !== 320) await shot('directory' + width);
      }
      for (const doc of ['cookies', 'terms', 'privacy', 'refund']) {
        await go('/' + doc, '.policy-reader');
        await fits();
        assert.equal(
          await page.locator('.policy-layout [aria-current=page]').getAttribute('href'),
          '/' + doc,
        );
        if (doc === 'cookies' && width !== 320) await shot('cookies' + width);
      }
      await go('/preferences', '.sky-settings');
      await fits();
      if (width !== 320) await shot('prefs' + width);
      const snow = page.getByLabel('Christmas snowfall');
      await snow.uncheck();
      await button('Night').click();
      await page.reload();
      await page.locator('.night[data-theme=dark]').waitFor();
      assert.equal(await snow.isChecked(), false);
      const missing = await page.goto('/missing-route');
      assert.equal(missing.status(), 404);
      await page.locator('.lost-route').waitFor();
      assert.equal(await page.locator('.christmas-snow').count(), 0);
      await fits();
      if (width !== 320) await shot('missing' + width);
      await page.getByRole('link', { name: 'Back home' }).click();
      await page.locator('.sky-prompt').waitFor();
      await go('/preferences', '.sky-settings');
      await snow.check();
      await button('Light').click();
      await go('/terms', '.policy-layout');
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarColor),
        'auto',
      );
      assert.equal(
        await page.evaluate(
          () => getComputedStyle(document.documentElement, '::-webkit-scrollbar').width,
        ),
        '10px',
      );
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await go('/about', '.company-page');
    await shot('design-about');
    await go('/blog', '.post-grid');
    await shot('design-blog');
    await post('auth/local', {});
    await go('/plugins', '.plugin-card');
    const searchArt = page.locator('[data-tool="project-search"]');
    for (const part of ['.tool-paper', '.tool-object']) {
      const frame = await searchArt.boundingBox();
      const graphic = await searchArt.locator(part).boundingBox();
      assert.ok(
        frame &&
          graphic &&
          graphic.x > frame.x + frame.width * 0.15 &&
          graphic.x + graphic.width < frame.x + frame.width,
        'Plugin artwork is centered',
      );
    }
    await shot('design-plugins');
    const permission = page.locator('.plugin-card button').first();
    const initial = await permission.getAttribute('aria-pressed');
    await permission.click();
    await page
      .locator('.plugin-card button[aria-pressed="' + (initial !== 'true') + '"]')
      .first()
      .waitFor();
    await page.reload();
    await page.locator('.plugin-card').first().waitFor();
    assert.notEqual(await permission.getAttribute('aria-pressed'), initial);
    await go('/automations', '.studio-coming');
    await shot('new-automations');
    await go('/schedule', '.connection-card');
    assert.ok(page.url().endsWith('/connect'));
    await go('/settings', '#appearance');
    await page.locator('a[href="#appearance"]').click();
    await shot('design-theme');
    await page.locator('.theme-options').getByText('Dark').click();
    await go('/plugins', '.plugin-card');
    await shot('design-plugins-dark');
    const chat = await post('chats', { name: 'New brief' });
    await go('/chat/' + chat.id, '.conversation-title');
    await page.getByLabel('Conversation options').click();
    await shot('design-chat');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await page.locator('.workspace-menu > summary:focus').waitFor();
    await button('Collapse navigation').click();
    await shot('design-collapsed');
    await button('Expand navigation').click();
    await go('/admin', '.operations-metrics');
    await button('Activity log').click();
    const entry = page.locator('.audit-row').first();
    await entry.locator('summary').click();
    await entry.locator('dl').waitFor();
    await shot('design-log');
    for (const width of [1280, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const [path, marker] of [
        ['studio', '#studio-prompt'],
        ['plugins', '.plugin-card'],
        ['assets', '.asset-page'],
        ['automations', '.studio-coming'],
        ['settings', '.settings-layout'],
        ['solutions/creators', '.ceramics'],
        ['about', '.company-page'],
      ]) {
        await go('/' + path, marker);
        await fits();
        if (path === 'solutions/creators') {
          const art = await page.locator('.ceramics').boundingBox();
          assert.ok(art && art.width >= 220 && art.height >= 130, 'Illustration fills the canvas');
        }
        if (path === 'settings') {
          const layout = page.locator('.settings-nav');
          assert.ok(
            await layout.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            'Settings navigation fits',
          );
        }
        if (path === 'studio') {
          await page.locator(marker).fill('A still life');
          await button('Video').click();
          const input = await page.locator(marker).boundingBox();
          const action = await button('Create video project').boundingBox();
          assert.ok(
            input && action && input.y + input.height <= action.y,
            'Studio controls overlap',
          );
        }
        if (width === 390 || (width === 1280 && path === 'studio'))
          await shot('design-' + path.replace('/', '-') + width);
      }
    }
  } else if (process.argv.includes('--phone')) {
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
    await page.getByRole('link', { name: /Plan & token usage/ }).click();
    await page.getByRole('heading', { name: 'Plan & token usage' }).waitFor();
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
    await button('Rename chat').click();
    await page.getByLabel('Chat name').fill('Studio newsletter');
    await button('Save').click();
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
    await page.getByRole('menuitem', { name: 'Open project' }).click();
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
    assert.equal(await page.locator('.runly-app .sky[data-sky=night] .cloud-layer').count(), 4);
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
    await page.getByLabel('Conversation options', { exact: true }).click();
    await page.getByRole('link', { name: 'Open project', exact: true }).click();
    await page.locator('.projects-page').waitFor();
    assert.equal(await page.locator('iframe,.artifact-panel').count(), 0);
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Schedule', exact: true }).click();
    if (!(await page.locator('.first-post').count())) await button('New post').click();
    await page.locator('textarea[name=content]').fill('Draft for the workspace check');
    await button('Save draft').click();
    await page.getByText('Draft for the workspace check', { exact: true }).waitFor();
    await button('Edit draft').click();
    await page.locator('textarea[name=content]').fill('Edited draft for the workspace check');
    await button('Save draft').click();
    await page.getByText('Edited draft for the workspace check', { exact: true }).waitFor();
    await page.reload();
    await page.getByText('Edited draft for the workspace check', { exact: true }).waitFor();
    assert.equal(await page.locator('.content-posts article').count(), 1);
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
        assert.ok(
          Math.abs((await mid('.side-brand .sidebar-wordmark')) - (await mid('.side-brand'))) < 2,
        );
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
