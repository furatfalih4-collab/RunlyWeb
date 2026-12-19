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
    WAITLIST_ENABLED: 'true',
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
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const shot = async (name) => {
    await page.waitForTimeout(700);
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

  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error('Server failed to start');
    if (
      await fetch(origin + '/api/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  await go('/projects', '.night-primary');
  await page.waitForURL('/');
  assert.equal(await page.locator('.theme-trigger,.cookie-choice,dialog[open]').count(), 0);
  const notice = page.locator('.cookie-notice');
  await notice.waitFor();
  assert.ok((await notice.boundingBox()).height < 160);
  assert.equal(
    (await page.context().cookies()).some((c) => c.name === 'runly_preferences_v1'),
    false,
  );
  const checkButton = async (el) => {
    await el.hover();
    await page.waitForTimeout(310);
    const { style, inverted } = await el.evaluate((el) => ({
      style: [getComputedStyle(el).backgroundColor, getComputedStyle(el).color],
      inverted: !!el.closest('.night[data-theme="dark"] .night-bar[data-scrolled]'),
    }));
    if (inverted) {
      assert.deepEqual(style, ['rgb(231, 231, 235)', 'rgb(21, 21, 23)']);
      return;
    }
    assert.ok(
      style[0].startsWith('rgb(') &&
        Number.parseInt(style[0].slice(4)) < 60 &&
        style[1] === 'rgb(255, 255, 255)',
      style.join(' / '),
    );
  };
  await shot('sky-day');
  assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), '/brand/runly-tab.svg');
  await notice.getByText('Accept all').click();
  assert.equal(await notice.count(), 0);
  assert.ok(
    (await page.context().cookies()).some(
      (c) => c.name === 'runly_preferences_v1' && c.value === 'optional',
    ),
  );
  await checkButton(page.locator('.night-pill'));
  await checkButton(page.locator('.night-primary'));
  await checkButton(button('How it works'));
  await page.reload();
  await page.locator('.invitation').waitFor();
  assert.equal(await page.locator('.cookie-choice,.cookie-notice').count(), 0);
  await button('Cookies').click();
  await page.getByText('Essential cookies', { exact: true }).waitFor();
  await page.waitForURL('/cookies');
  await page.getByText('runly_session').waitFor();
  await shot('sky-policy');
  assert.equal(await page.locator('dialog .consent-buttons').count(), 0);
  await button('Cookie settings').click();
  await page.getByLabel('Optional analytics and error reports').uncheck();
  await go('/', '.invitation');
  assert.ok(
    (await page.context().cookies()).some(
      (c) => c.name === 'runly_preferences_v1' && c.value === 'essential',
    ),
  );
  const closeDialog = async () => {
    await button('Close dialog').click();
    await page.locator('dialog').waitFor({ state: 'detached' });
  };
  await page.locator('.center-nav a[href="/pricing"]').waitFor();
  assert.equal(await page.getByText('Opening workspace').count(), 0);
  for (const item of await page.locator('.sky-links button').all()) {
    await item.hover();
    assert.equal(
      await item.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgba(0, 0, 0, 0)',
    );
  }
  assert.equal(await button('Focus timer').count(), 0);
  const clouds = page.locator('.cloud-layer');
  const drift = () =>
    clouds.evaluateAll((nodes) => nodes.map((el) => getComputedStyle(el).transform));
  // The footer check above scrolled the sky out of view. Verify both the idle and live states.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(
    () => document.querySelector('.sky').getBoundingClientRect().bottom < 0,
  );
  await page.waitForTimeout(160);
  const pausedSky = await drift();
  await page.waitForTimeout(300);
  assert.deepEqual(await drift(), pausedSky, 'Offscreen clouds pause');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => window.scrollY === 0);
  const early = await drift();
  await page.waitForTimeout(650);
  const later = await drift();
  assert.equal(later.length, 4);
  assert.ok(early.every((value, i) => value !== later[i]));
  await page.mouse.move(80, 610);
  await page.waitForTimeout(90);
  assert.ok(
    await clouds.evaluateAll((nodes) =>
      nodes.every((el) => getComputedStyle(el).translate === 'none'),
    ),
  );
  const mark = page.locator('.night-logo');
  assert.equal(await page.locator('.invite-copy .sky-signature').count(), 0);
  await page.getByLabel('Describe your idea').waitFor();
  const markBox = await mark.boundingBox();
  await page.mouse.move(markBox.x + 16, markBox.y + 16);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(350);
  assert.deepEqual(await mark.boundingBox(), markBox);
  assert.equal(await page.locator('.invitation canvas').count(), 0);
  if (await page.locator('.holiday-bar').count()) {
    await page.locator('.holiday-bar').click();
    await page.locator('dialog [data-avatar=evergreen]').waitFor();
    await closeDialog();
  }
  await button('How it works').click();
  await page.locator('.tour button').last().click();
  await page.getByText('Mobile review').waitFor();
  await button('60 min').click();
  await page.getByText('10:00 – 11:00').waitFor();
  await shot('sky-tour');
  await page.goBack();
  await button('Settings').click();
  await page.getByLabel('Plain background').check();
  await page.goBack();
  await page.reload();
  await page.waitForSelector('.night[data-plain="true"]');
  assert.equal(await page.locator('.sky').evaluate((el) => getComputedStyle(el).opacity), '0');
  await shot('sky-plain');
  assert.equal(await page.locator('.cloud-sign,.cloud-layer').count(), 0);
  await button('Settings').click();
  await page.getByLabel('Plain background').uncheck();
  const animate = page.getByLabel('Moving clouds');
  await animate.uncheck();
  const position = () => page.locator('.layer-2').evaluate((el) => getComputedStyle(el).transform);
  await page.goBack();
  const frozen = await position();
  await page.waitForTimeout(220);
  assert.equal(await position(), frozen);
  await button('Settings').click();
  await animate.check();
  await page.goBack();
  await page.waitForTimeout(500);
  assert.notEqual(await position(), frozen);
  await button('Settings').click();
  await button('Night').click();
  await page.goBack();
  const nightClouds = page.locator('.sky[data-sky="night"] .cloud-layer');
  await nightClouds.first().waitFor();
  assert.equal(await nightClouds.count(), 4);
  assert.equal(await page.locator('.starlight,.stars').count(), 0);
  const before = await position();
  await page.waitForTimeout(450);
  await shot('night');
  await mark.waitFor();
  assert.equal(await mark.evaluate((el) => getComputedStyle(el).transform), 'none');
  await checkButton(page.locator('.night-primary'));
  await checkButton(page.locator('.night-pill'));
  assert.notEqual(await position(), before, 'Night clouds drift while animation is enabled');
  await button('Settings').click();
  await button('Light').click();
  await page.goBack();
  await page.setViewportSize({ width: 768, height: 1024 });
  await fits();
  await shot('night-tablet');
  await page.setViewportSize({ width: 1280, height: 800 });
  await button('Help').click();
  await page.waitForURL('/help');
  await page.locator('.help-links').waitFor();
  assert.equal(await page.locator('.help-links a').count(), 4);
  assert.equal(
    await page.locator('.help-links a[href="https://discord.gg/gzq6wqXT36"] svg').count(),
    1,
  );
  await go('/', '.invitation');
  for (const title of ['Terms of Service', 'Privacy Policy', 'Refund Policy']) {
    await button(title).click();
    await page.locator('.policy-copy').waitFor();
    assert.equal(await page.locator('.policy-copy form').count(), 0);
    await page.goBack();
  }
  await page.evaluate(() => localStorage.setItem('runly-theme', 'light'));
  const guest = await browser.newPage({ baseURL: origin, viewport: { width: 390, height: 844 } });
  await guest.goto('/');
  await guest.locator('.cookie-notice').waitFor();
  await guest.waitForTimeout(640);
  await guest.screenshot({ path: 'test-results/cookie-phone.png' });
  const size = await guest.locator('.cookie-notice').boundingBox();
  assert.ok(size.height < 175 && size.y + size.height < 844);
  await guest.locator('.cookie-notice').getByText('Details').click();
  await guest.waitForURL('/cookies');
  await guest.goBack();
  await guest.getByText('Reject optional').click();
  await guest.reload();
  await guest.locator('.invitation').waitFor();
  assert.equal(await guest.locator('.cookie-notice').count(), 0);
  assert.ok(
    (await guest.context().cookies()).some(
      (c) => c.name === 'runly_preferences_v1' && c.value === 'essential',
    ),
  );
  await guest.close();
  await page.setViewportSize({ width: 390, height: 844 });
  await go('/', '.night-primary');
  await fits();
  await shot('night-mobile');
  const mobilePanel = async (title) => {
    await button('Open menu').click();
    await page
      .locator('dialog.phone-menu')
      .getByRole('button', { name: title, exact: true })
      .click();
    await page.locator('dialog.phone-menu').waitFor({ state: 'detached' });
  };
  await button('Open menu').click();
  await button('Close menu').waitFor();
  await shot('sky-phone-menu');
  const box = await page.locator('.phone-menu').boundingBox();
  assert.ok(
    box.x === 0 && box.y === 0 && box.width === 390 && box.height === 844,
    JSON.stringify(box),
  );
  await button('Close menu').click();
  await page.locator('.phone-menu').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 586, height: 898 });
  await button('Open menu').click();
  await shot('phone-reference');
  await button('Close menu').click();
  await page.locator('.phone-menu').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 390, height: 844 });
  await fits();
  await page.getByLabel('Email address').fill('nora@example.test');
  await button('Join waitlist').click();
  assert.equal(await page.locator('input[type=email]').inputValue(), 'nora@example.test');
  await page.locator('input[name=name]').fill('Nora');
  await page.locator('input[type=email]').fill('nora@example.test');
  const password = randomBytes(16).toString('hex');
  await page.locator('input[type=password]').fill(password);
  await button('Show password').click();
  assert.equal(await page.locator('input[name=password][type=text]').inputValue(), password);
  await button('Hide password').click();
  assert.equal(await page.locator('input[type=password]').inputValue(), password);
  await page.locator('.consent-line').getByText('Refund Policy').click();
  await button('Close dialog').click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.ok(await page.locator('input[type=checkbox]').evaluate((el) => !el.validity.valid));
  await page.locator('input[type=checkbox]').check();
  await fits();
  await shot('night-form');
  await button('Reserve my spot').click();
  await page.locator('.night-rank').waitFor();
  assert.equal(await page.locator('.night-rank').textContent(), '#1');
  await page.locator('.arrival').waitFor({ state: 'attached' });
  await shot('sky-arrive');
  await mobilePanel('Settings');
  const privacy = page.getByLabel('Keep my name private');
  assert.ok(await privacy.isChecked());
  await privacy.uncheck();
  await page.getByText('Your name is visible to other waitlist members.').waitFor();
  await button('Choose dawn').click();
  await page.getByLabel('Display name').fill('Nora B');
  await button('Save').click();
  await page.getByLabel('Display name').waitFor();
  await page.getByLabel('Compact rows').check();
  await page.getByLabel('Show join dates').uncheck();
  await page.setViewportSize({ width: 390, height: 478 });
  await page.locator('.sky-settings').scrollIntoViewIfNeeded();
  await fits();
  await shot('scroll-fixed');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('settings-day');
  await page.goBack();
  await page.locator('.queue-list').getByText('Nora B').waitFor();
  for (const name of ['Liam', 'Ava']) {
    const c = await browser.newContext({ baseURL: origin });
    const r = await c.request.post('/api/auth/register', {
      data: { name, email: name + '@example.test', password, acceptedPolicies: '2026-12-12' },
    });
    assert.ok(r.ok());
    if (name === 'Liam')
      assert.ok(
        (await c.request.post('/api/waitlist/visibility', { data: { visible: true } })).ok(),
      );
    await c.close();
  }
  await page.getByText('Liam').waitFor();
  await page.locator('.count-roll small').waitFor();
  await shot('sky-live');
  await page.reload();
  await page.getByText('Liam').waitFor();
  await page.locator('.queue-list [data-avatar=dawn]').waitFor();
  assert.equal(await page.locator('.arrival').count(), 0);
  await page
    .locator('.queue-list [data-position="3"] bdi')
    .filter({ hasText: /^[A-Z][a-z]+ [A-Z][a-z]+$/ })
    .waitFor();
  assert.equal(await page.locator('.queue-list time').count(), 0);
  assert.equal(await page.locator('.queue-list li').count(), 3);
  await shot('night-joined');
  await mobilePanel('Settings');
  await button('Night').click();
  await page.goBack();
  await shot('sky-joined-dark');
  await button('Open menu').click();
  await shot('phone-dark');
  await page.keyboard.press('Escape');
  await page.locator('.phone-menu').waitFor({ state: 'detached' });
  await mobilePanel('Settings');
  await button('Light').click();
  await page.goBack();
  for (let i = 0; i < 8; i++) {
    const c = await browser.newContext({ baseURL: origin });
    const r = await c.request.post('/api/auth/register', {
      data: {
        name: 'Test ' + i,
        email: 'visitor' + i + '@example.test',
        password,
        acceptedPolicies: '2026-12-12',
      },
    });
    assert.ok(r.ok());
    await c.close();
  }
  await page.reload();
  await page.locator('.queue-list li').last().waitFor();
  const wheel = page.locator('.queue-list ol');
  await wheel.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.waitForFunction(
    () =>
      parseFloat(
        document.querySelector('.queue-list li:last-child').style.getPropertyValue('--depth'),
      ) <= 1,
  );
  await shot('sky-queue');
  await button('Waitlist activity').click();
  await page.getByText('11 people joined').waitFor();
  await shot('sky-activity');
  await closeDialog();
  await wheel.evaluate((el) => (el.scrollTop = 0));
  await mobilePanel('Help');
  assert.equal(
    await page.locator('.support-page textarea').evaluate((el) => getComputedStyle(el).resize),
    'none',
  );
  await page.locator('.support-page textarea').fill('How do I change my name?');
  await checkButton(button('Submit request'));
  await button('Submit request').click();
  await page.getByText('Your request was sent to the Runly administrators.').waitFor();
  await go('/', '.night-rank');
  for (const path of [
    '/discover',
    '/automations',
    '/schedule',
    '/admin',
    '/project/123',
    '/chat/123',
    '/settings',
    '/workspace',
  ]) {
    await go(path, '.night-rank');
    await page.waitForURL('/');
    assert.ok(await button('Waiting for approval').isDisabled());
  }
  const admin = await browser.newPage({ baseURL: origin });
  admin.setDefaultTimeout(6500);
  assert.ok((await admin.request.post('/api/auth/local', { data: {} })).ok());
  await admin.goto('/admin');
  await admin.getByRole('button', { name: 'Waitlist', exact: true }).click();
  await admin.locator('.queue-list').getByText('Nora B').waitFor();
  await admin.getByText('How do I change my name?').waitFor();

  const member = admin.locator('.queue-list li').filter({ hasText: 'nora@example.test' });
  await member.getByRole('button', { name: 'Approve' }).click();
  await admin.getByText('Confirm', { exact: true }).click();
  await member.getByRole('button', { name: 'Revoke' }).waitFor();
  await button('Try Runly').click();
  await page.waitForURL('/workspace');
  await page.locator('textarea').first().waitFor();
  await page.setViewportSize({ width: 1280, height: 940 });
  await go('/pricing', '.plan-page');
  await shot('sky-pricing');
  for (const [name, values] of [
    ['Annual', [288, 576, 960]],
    ['Monthly', [30, 60, 100]],
    ['Quarterly', [81, 162, 270]],
  ]) {
    await button(name).click();
    assert.deepEqual(
      await page
        .locator('.plan-amount p')
        .allTextContents()
        .then((lines) => lines.map((line) => Number(line.match(/[0-9]+/)[0]))),
      values,
    );
  }
  await button('Solutions').click();
  await page.getByRole('link', { name: /Creators/ }).click();
  await page.waitForURL('/solutions/creators');
  assert.match(await page.getByLabel('Try this brief').inputValue(), /portfolio for a ceramicist/);
  await button('Resources').click();
  await shot('sky-resources');
  await page.getByRole('link', { name: 'Blog', exact: true }).click();
  await button('Building').click();
  assert.equal(await page.locator('.post-grid button').count(), 2);
  await shot('sky-blog');
  await page.locator('.post-grid button').first().click();
  await button('All posts').click();
  await page.goBack();
  await button('Security').click();
  await button('Report a security issue').click();
  await page.locator('summary').first().click();
  await shot('sky-help');
  await go('/pricing', '.plan-page');
  const product = button('Product');
  await product.hover();
  const productMenu = page.locator('.sky-menu');
  await productMenu.waitFor();
  assert.equal(
    await productMenu.locator('[data-preview="true"]').count(),
    0,
    'No example is selected on open',
  );
  const triggerBox = await product.boundingBox();
  const menuBox = await productMenu.boundingBox();
  const pointerX = triggerBox.x + triggerBox.width / 2;
  await page.mouse.move(pointerX, menuBox.y + 8, { steps: 10 });
  await page.waitForTimeout(225);
  assert.equal(await product.getAttribute('aria-expanded'), 'true');
  await shot('sky-menu');
  const automationExample = page.getByRole('link', { name: /Automations/ });
  await automationExample.hover();
  assert.equal(await automationExample.getAttribute('data-preview'), 'true');
  await automationExample.click();
  await page.waitForURL('/product/automations');
  assert.match(
    await page.getByLabel('Try this brief').inputValue(),
    /Make a tool that turns my opening hours/,
  );
  await page.goBack();
  for (const width of [761, 768, 820, 910, 1031, 1101, 1190, 1231]) {
    await page.setViewportSize({ width, height: 800 });
    const blog = await button('Security').boundingBox();
    const help = await button('Help').boundingBox();
    assert.ok(help.width > 0 && blog.x + blog.width <= help.x, 'Nav collision at ' + width);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await fits();
  await shot('sky-pricing-mobile');
  await button('Open menu').click();
  await button('Product').click();
  await page.locator('.phone-sub a').filter({ hasText: 'Websites' }).click();
  await page.waitForURL('/product/websites');
  assert.match(
    await page.getByLabel('Try this brief').inputValue(),
    /Build a photography portfolio/,
  );
  await button('Open menu').click();
  await button('Resources').click();
  await button('Blog').click();
  await page.locator('.post-grid').waitFor();
  await page.goBack();

  await admin
    .locator('.queue-list li')
    .filter({ hasText: 'nora@example.test' })
    .getByRole('button', { name: 'Revoke' })
    .click();
  await admin.getByText('Confirm', { exact: true }).click();
  await member.getByRole('button', { name: 'Approve' }).waitFor();
  await go('/projects', '.night-rank');
  await button('Sign out').click();
  await page.getByRole('button', { name: 'Join waitlist' }).waitFor();
  await button('Open menu').click();
  await page.locator('.phone-bottom').getByText('Log in').click();
  await page.waitForURL('/login');
  await page.locator('.phone-menu').waitFor({ state: 'detached' });
  await page.locator('input[type=email]').fill('nora@example.test');
  await page.locator('input[type=password]').fill(password);
  await button('Show password').click();
  assert.equal(await page.locator('input[name=password][type=text]').inputValue(), password);
  await button('Hide password').click();
  assert.equal(await page.locator('input[type=password]').inputValue(), password);
  const [loginResponse] = await Promise.all([
    page.waitForResponse((r) => r.url() === origin + '/api/auth/login'),
    page.locator('.auth-submit').click(),
  ]);
  assert.equal(loginResponse.status(), 200, 'Member sign-in after closing beta');
  await page.waitForURL('/');
  await page.locator('.night-rank').waitFor();
  await button('Sign out').click();
  await button('Join waitlist').waitFor();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/auth/social', (route) =>
    route.fulfill({ json: { providers: ['google', 'apple', 'github'] } }),
  );
  await go('/login', '.provider');
  await shot('sky-social-test');
  await button('Continue with Google').click();
  await page.locator('dialog .consent-line').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  // Exercise the unconfirmed state without contacting a mail provider.
  const pending = (route) =>
    route.fulfill({
      status: 202,
      json: { verificationRequired: true, resendToken: 'pending-signup' },
    });
  await page.route('**/api/auth/login', pending);
  await page.route('**/api/auth/register', pending);
  await page.route('**/api/auth/resend', (route) => {
    assert.deepEqual(route.request().postDataJSON(), { token: 'pending-signup' });
    return route.fulfill({ json: { ok: true } });
  });
  await page.locator('input[type=email]').fill('unconfirmed@example.test');
  await page.locator('input[type=password]').fill(password);
  await page.locator('.auth-submit').click();
  await button('Resend confirmation email').click();
  await page.getByText(/Another confirmation email was requested/).waitFor();
  await button('Back to sign in').click();
  assert.equal(await page.locator('input[type=email]').inputValue(), 'unconfirmed@example.test');
  assert.equal(await page.locator('input[type=password]').inputValue(), '');
  await page.locator('.auth-switch a').click();
  await page.locator('input[name=name]').fill('Alex');
  await page.locator('input[type=password]').fill(password);
  await page.locator('.consent-line input').check();
  await page.locator('.auth-submit').click();
  await page.getByText('Continue to sign in').click();
  await page.waitForURL('/login');
  assert.equal(await page.locator('input[type=email]').inputValue(), 'unconfirmed@example.test');
  const cdp = await page.context().newCDPSession(page);
  for (const zoom of [0.8, 1.25, 2, 4]) {
    const width = Math.floor(1280 / zoom),
      height = Math.floor(800 / zoom);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: zoom,
      mobile: false,
    });
    for (const [path, selector] of [
      ['/', '.invitation'],
      ['/login', '.provider'],
      ['/signup', '.consent-line'],
    ]) {
      await go(path, selector);
      await fits();
      if (width <= 760) {
        await button('Open menu').click();
        await page.locator('.phone-menu').waitFor();
        assert.ok(await page.locator('.phone-top').evaluate((el) => el.scrollWidth <= innerWidth));
        await page.keyboard.press('Escape');
        await page.locator('.phone-menu').waitFor({ state: 'detached' });
      }
      assert.ok(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              '.night-bar>a, nav>button, .auth-submit,.night-primary,.sky-links button,.provider',
            ),
          ].every((el) => {
            const r = el.getBoundingClientRect();
            return r.left >= -1 && r.right <= innerWidth + 1;
          }),
        ),
        path + ' controls overflow at ' + zoom,
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log('Waitlist browser audit passed');
} finally {
  await browser?.close();
  child.kill();
}
