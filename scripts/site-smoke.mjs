import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

// These fixtures are confined to this smoke script and never part of production output.
const output = resolve('dist/site');
const publicRoutes = [
  '/',
  '/product',
  '/software',
  '/features',
  '/announcement',
  '/pricing',
  '/download',
  '/support',
  '/docs',
  '/docs/afterburn',
];
for (const route of publicRoutes) {
  const html = await readFile(resolve(output, '.' + route, 'index.html'), 'utf8');
  assert(html.includes(`data-prerendered="${route}"`));
  assert(html.includes('<h1'));
}
for (const route of ['/login', '/register', '/account', '/account/admin', '/account/usage']) {
  const html = await readFile(resolve(output, '.' + route, 'index.html'), 'utf8');
  assert(html.includes('<div id="root"></div>'));
  assert(!html.includes('data-prerendered'));
}

const account = {
  id: 'admin-test',
  email: 'site-test@example.test',
  name: 'Test Account',
  plan_id: 'free',
  role: 'admin',
  credits_available: 125,
  credits_reserved: 10,
  economy_credits_available: 125,
  paid_credits_available: 0,
};
const plans = [
  {
    id: 'free',
    name: 'Free',
    description: 'Economy models',
    monthly_price_cents: 0,
    currency: 'usd',
    monthly_credits: 0,
    features: ['Local editing'],
  },
  {
    id: 'starter',
    name: 'Pro',
    description: 'Paid models',
    monthly_price_cents: 2000,
    currency: 'usd',
    monthly_credits: 17000000,
    features: ['AI model access'],
  },
];
const devices = [{ id: 'device-test', name: 'Fixture PC', last_seen: '2026-12-01T09:00:00Z' }];
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  try {
    if (request.method !== 'GET') {
      response.writeHead(405).end();
      return;
    }
    let file = resolve(output, '.' + decodeURIComponent(url.pathname));
    if (file !== output && !file.startsWith(output + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    } catch {
      file = resolve(output, 'spa.html');
    }
    response.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end();
  }
});
let browser;
try {
  await new Promise((ready, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', ready);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    ...(process.env.RUNLY_TEST_BROWSER ? { channel: process.env.RUNLY_TEST_BROWSER } : {}),
    headless: true,
  });
  const noScript = await browser.newPage({ javaScriptEnabled: false });
  await noScript.goto(origin);
  await noScript.getByRole('heading', { name: 'A studio for every idea.' }).waitFor();
  await noScript.getByRole('link', { name: 'View announcement' }).click();
  await noScript.getByRole('heading', { name: 'Introducing Runly for Windows' }).waitFor();
  await noScript.goto(origin + '/pricing');
  const published = noScript.locator('.plan-card');
  assert.deepEqual(await published.locator('h3').allTextContents(), [
    'Free',
    'Pro',
    'Max',
    'Ultra',
  ]);
  assert.deepEqual(
    await published.locator('.price').allTextContents(),
    ['$0', '$20', '$80', '$120'].map((p) => p + '/ month'),
  );
  assert.deepEqual(await published.locator('.plan-credit').allTextContents(), [
    'No card required',
    '17 million credits a month',
    '70 million credits a month',
    '108 million credits a month',
  ]);
  // Allowances are only ever described in credits.
  assert(!(await noScript.locator('main').innerText()).includes('AI usage'));
  await noScript.close();
  // The studio and product pages remain useful without client JavaScript.
  for (const width of [390, 1440]) {
    const sky = await browser.newPage({
      viewport: { width, height: 850 },
      reducedMotion: 'reduce',
    });
    await sky.route('**/assets/*.js', (route) => route.abort());
    await sky.goto(origin);
    for (const item of ['.workspace-art:visible', '.deck', '.hero-actions', '#freely h2']) {
      const rect = await sky.locator(item).boundingBox();
      assert(rect && rect.x >= -1 && rect.width > 0 && rect.x + rect.width <= width + 1);
    }
    assert(await sky.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert(
      await sky.evaluate(
        () =>
          document.querySelector('#freely h2').getBoundingClientRect().top -
            document.querySelector('#editor-view').getBoundingClientRect().bottom >
          innerHeight / 4,
      ),
    );
    await sky.close();
  }
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  // The cookie question is already answered. waitlist-smoke.mjs covers it.
  await page.context().addCookies([{ name: 'runly_consent', value: 'all', url: origin }]);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('Hydration'))
      errors.push(message.text());
  });
  let validToken = false;
  let adminUpdate;
  let chatReason;
  let pairingRequest = 0;
  let failPlans = false;
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const reply = (json, status = 200) => route.fulfill({ status, json });
    const noContent = () => route.fulfill({ status: 204 });
    if (method !== 'GET') assert(request.headers()['idempotency-key']);
    if (path === '/v1/plans')
      return failPlans
        ? reply({ error: { code: 'unavailable', message: 'Plans temporarily unavailable' } }, 503)
        : reply({ plans });
    if (path === '/v1/downloads')
      return reply({
        releases: [
          {
            version: '1.0.0-test',
            platform: 'Windows',
            architecture: 'x64',
            url: 'https://downloads.example.test/runly.exe',
            sha256: 'a'.repeat(64),
          },
        ],
      });
    if (path === '/v1/auth/login' || path === '/v1/auth/register') {
      validToken = true;
      return reply({ access_token: 'site-fixture-token', user: account });
    }
    if (!validToken || request.headers().authorization !== 'Bearer site-fixture-token')
      return reply({ error: { code: 'unauthorized', message: 'Sign in again' } }, 401);
    if (path === '/v1/account' && method === 'GET') return reply(account);
    if (path === '/v1/account' && method === 'PATCH') {
      account.name = request.postDataJSON().name;
      return reply(account);
    }
    if (path === '/v1/usage')
      return reply({
        ...account,
        entries: [
          {
            id: 'entry-1',
            kind: 'grant',
            amount: 125,
            reference: 'test-fixture',
            created_at: '2026-12-01T08:00:00Z',
          },
        ],
      });
    if (path === '/v1/devices' && method === 'GET') return reply({ devices });
    if (path === '/v1/devices/link') {
      pairingRequest++;
      return reply({
        code: 'A1B2C3D4E5',
        expires_at: new Date(Date.now() + 120_000).toISOString(),
      });
    }
    if (path === '/v1/devices/device-test' && method === 'DELETE') {
      devices.length = 0;
      return noContent();
    }
    if (path === '/v1/admin/accounts' && method === 'GET')
      return reply({
        accounts: [
          {
            ...account,
            daily_limit_credits: null,
            disabled: false,
          },
          {
            ...account,
            id: 'target-test',
            email: 'other@example.test',
            name: 'Other Account',
            role: 'user',
            disabled: false,
            daily_limit_credits: 20,
          },
        ],
      });
    if (path === '/v1/admin/accounts/target-test' && method === 'PATCH') {
      adminUpdate = request.postDataJSON();
      return noContent();
    }
    if (path === '/v1/admin/monitor')
      return reply({
        ai_paused: false,
        hours: [{ at: new Date().toISOString(), requests: 12, errors: 1, credits: 900 }],
        median_ms: 1500,
        active_accounts: 2,
        models: [],
        running: [],
        alerts: [],
      });
    if (path === '/v1/admin/chats')
      return reply({
        chats: [
          {
            id: 'chat-test',
            title: 'Fixture chat',
            account: { id: 'target-test', name: 'Other Account', email: 'other@example.test' },
            model: 'Fixture model',
            messages: 1,
            credits: 10,
            status: 'done',
            flag: null,
            updated_at: new Date().toISOString(),
          },
        ],
      });
    if (path === '/v1/admin/chats/chat-test/open') {
      chatReason = request.postDataJSON().reason;
      return reply({
        messages: [
          {
            id: 'message-test',
            role: 'user',
            text: 'Fixture message',
            created_at: new Date().toISOString(),
          },
        ],
      });
    }
    if (path === '/v1/billing/checkout')
      return reply({ url: 'https://checkout.stripe.com/c/pay/test_fixture' });
    if (path === '/v1/auth/logout' || path === '/v1/account/password') {
      validToken = false;
      return noContent();
    }
    return reply({ error: { code: 'not_found', message: 'Fixture endpoint missing' } }, 404);
  });
  // Never contact Stripe. The browser observes a locally fulfilled test navigation.
  await page.route('https://checkout.stripe.com/**', (route) =>
    route.fulfill({ body: 'Isolated checkout fixture' }),
  );
  await page.goto(origin);
  await page.getByRole('heading', { name: 'A studio for every idea.' }).waitFor();
  const hero = page.locator('.hero');
  assert.equal(await hero.locator('#workspace img:visible').count(), 1);
  assert.equal(await hero.getByRole('slider').count(), 0);
  assert.equal(await hero.locator('video[autoplay], .build-landscape').count(), 0);
  assert.equal(
    await hero.getByRole('link', { name: 'Download Runly' }).getAttribute('href'),
    '/download',
  );
  assert.equal(
    await hero.getByRole('link', { name: 'View announcement' }).getAttribute('href'),
    '/announcement',
  );
  const workspace = hero.locator('.workspace-art:visible');
  await workspace.evaluate((image) => image.decode());
  assert.equal(await workspace.evaluate((image) => image.naturalWidth > 0), true);
  assert.equal(await hero.locator('video, .tour-play').count(), 0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await hero.getByRole('link', { name: 'Explore Runly' }).click();
  await page.waitForURL(/\/product$/);
  assert.equal(await page.locator('video').count(), 0);
  const navLinks = page.locator('#product-nav a');
  assert.deepEqual(
    await navLinks.evaluateAll((links) => links.map((l) => l.getAttribute('href'))),
    ['/product', '/software', '/pricing', '/download', '/docs', '/support'],
  );
  await page.getByRole('link', { name: 'Runly home' }).click();
  await page.waitForURL(origin + '/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  assert.equal(await nav.getByRole('link', { name: 'Pricing' }).getAttribute('href'), '/pricing');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open menu' }).click();
  const product = nav.getByRole('link', { name: 'Product' });
  await product.waitFor();
  await page.keyboard.press('Tab');
  assert(await product.evaluate((link) => document.activeElement === link));
  await page.keyboard.press('Escape');
  await nav.waitFor({ state: 'hidden' });
  // Previews are plain pictures: there is nothing to enlarge or open.
  assert.equal(await page.getByRole('button', { name: /Enlarge|Zoom/ }).count(), 0);
  assert.equal(await page.locator('a[href^="/studios/"]').count(), 0);
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.getByRole('heading', { name: 'The best, all in one place.' }).waitFor();
  await page.getByText(/Claude and ChatGPT/).waitFor();
  await page.getByRole('tab', { name: 'Runtime' }).press('ArrowRight');
  const activeStudio = page.locator('.studio-preview[data-active="true"] img:visible');
  assert.equal(await activeStudio.getAttribute('src'), '/studios/app-afterburn-dark.webp');
  await activeStudio.evaluate((image) => image.decode());
  await page.getByRole('tab', { name: 'Prism' }).click();
  await page.getByRole('img', { name: /^Runly Prism/ }).waitFor();
  await page.getByRole('heading', { name: 'All In One Professional Studio' }).waitFor();
  // Freely: the coin and the switch below it show the same basic model.
  const freely = page.locator('#freely');
  await freely.getByRole('button', { name: 'Flip the Chip to Freely Code' }).click();
  await freely.getByText('Explain a snippet').waitFor();
  const chatModel = freely.getByRole('button', { name: 'Freely Chat', exact: true });
  assert.equal(await chatModel.getAttribute('aria-pressed'), 'false');
  await chatModel.click();
  await freely.getByText('Draft a message').waitFor();
  const extension = freely.locator('.extension-action');
  if (await extension.getAttribute('href'))
    assert.match(await extension.getAttribute('href'), /^https:/);
  else assert((await extension.innerText()).includes('Coming soon'));
  await page.getByRole('link', { name: 'View announcement' }).click();
  await page.getByRole('heading', { name: 'Introducing Runly for Windows' }).waitFor();
  await page.getByRole('link', { name: 'Compare plans' }).click();
  await page.getByRole('heading', { name: 'Pro', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Choose Pro' }).click();
  await page.waitForURL(/\/login\?next=/);
  await page.getByLabel('Email address').fill(account.email);
  await page.getByRole('button', { name: 'Show password' }).click();
  assert.equal(await page.locator('#auth-password').getAttribute('type'), 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  assert.equal(await page.locator('#auth-password').getAttribute('type'), 'password');
  assert.equal(await page.getByLabel('Email address').inputValue(), account.email);
  failPlans = true;
  await page.getByLabel('Password', { exact: true }).fill('site-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: 'Plans & billing', exact: true }).waitFor();
  const reconnect = page.getByRole('button', { name: 'Reconnect to change plans' });
  await reconnect.waitFor();
  assert(await page.getByRole('button', { name: 'Choose Pro' }).isDisabled());
  failPlans = false;
  await reconnect.click();
  await page.getByRole('button', { name: 'Choose Pro' }).click();
  await page.waitForURL('https://checkout.stripe.com/**');
  await page.goBack();
  await page.getByRole('link', { name: 'Usage', exact: true }).click();
  await page.getByText('test-fixture', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Devices', exact: true }).click();
  await page.getByRole('button', { name: 'Generate code' }).click();
  await page.getByText('A1B2C3D4E5', { exact: true }).waitFor();
  assert.equal(pairingRequest, 1);
  await page.getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('button', { name: 'Sign out device' }).click();
  await page.getByText('No linked devices').waitFor();
  await page.getByRole('link', { name: 'Administration' }).click();
  await page.getByRole('heading', { name: 'AI is running' }).waitFor();
  await page.getByRole('button', { name: 'Chats', exact: true }).click();
  await page.getByRole('button', { name: 'Fixture chat' }).click();
  const openChat = page.getByRole('button', { name: 'Open chat' });
  assert(await openChat.isDisabled(), 'A chat must not open without a reason');
  assert.equal(await page.getByText('Fixture message').count(), 0);
  await page.getByLabel('Support request').check();
  await openChat.click();
  await page.getByText('Fixture message').waitFor();
  assert.equal(chatReason, 'Support request');
  await page.getByRole('button', { name: 'Close chat' }).click();
  await page.getByRole('button', { name: 'Accounts', exact: true }).click();
  await page.getByRole('button', { name: 'Manage other@example.test' }).click();
  await page.getByLabel('Daily spending limit (credits)').fill('50');
  await page.getByRole('button', { name: 'Save account changes' }).click();
  await page.getByLabel('Manage other@example.test', { exact: true }).waitFor({ state: 'hidden' });
  assert.deepEqual(adminUpdate, { daily_limit_credits: 50 });
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Display name').fill('Updated Account');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Profile updated.').waitFor();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('runly.web.session.v1')), null);
  await page.goto(origin + '/software');
  assert.equal(await page.getByRole('group', { name: 'Workspace features' }).count(), 0);
  const position = page.getByRole('slider', { name: 'Preview position' });
  await page.getByRole('button', { name: 'Play sequence' }).click();
  await page.waitForFunction(() => document.querySelector('.strip input').valueAsNumber > 5.3);
  await page.getByRole('button', { name: 'Pause sequence' }).click();
  await position.press('Home');
  assert.equal(await position.inputValue(), '0');
  const tint = page.getByRole('slider', { name: 'Color temperature' });
  await tint.press('End');
  assert.equal(await tint.inputValue(), '100');

  for (const editor of ['Runtime', 'Afterburn', 'Prism'])
    await page.getByRole('heading', { name: editor, exact: true }).waitFor();
  assert.equal(await page.locator('a[href^="/studios/"]').count(), 0);

  await page.goto(origin + '/product');
  await page.getByRole('button', { name: 'Finish the cover.' }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('.highlight')[2].dataset.active === 'true',
  );
  assert.equal(await page.getByRole('button', { name: 'Play highlights' }).count(), 1);
  const part = page.getByRole('button', { name: 'Preview', exact: true });
  // Opening one part closes another by the same amount, so the panel never changes size.
  const heights = await part.evaluate(async (button) => {
    const stage = button.closest('.look-stage');
    const seen = [stage.offsetHeight];
    button.click();
    for (const end = performance.now() + 900; performance.now() < end;) {
      await new Promise(requestAnimationFrame);
      seen.push(stage.offsetHeight);
    }
    return seen;
  });
  assert(Math.max(...heights) - Math.min(...heights) <= 2, 'closer look changed size');
  assert.equal(await part.getAttribute('aria-expanded'), 'true');
  await page.getByText('The work itself, beside the chat.').waitFor();

  // The night theme applies at once, survives a reload and can be turned off.
  const night = page.getByRole('button', { name: 'Night theme' });
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  assert.equal(await theme(), 'light');
  await night.click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.reload();
  assert.equal(await theme(), 'dark');
  assert.equal(await night.getAttribute('aria-pressed'), 'true');
  await night.click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');

  await page.goto(origin + '/download');
  await page.getByRole('heading', { name: 'Runly for Windows' }).waitFor();
  assert.equal(await page.locator('#editors').count(), 0);
  await page.locator('.release-main a').waitFor();
  assert.equal(await page.locator('.platform button:disabled').count(), 2);
  await page.locator('.installer summary').click();
  await page.getByText('a'.repeat(64)).waitFor();
  assert.equal(
    await page
      .locator('.release-main')
      .getByRole('link', { name: 'Download', exact: true })
      .getAttribute('href'),
    'https://downloads.example.test/runly.exe',
  );
  failPlans = true;
  await page.goto(origin + '/pricing', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.plan-card').count(), 4);
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.equal(
    await page.getByRole('link', { name: 'Download free' }).getAttribute('href'),
    '/download',
  );
  for (const [tier, id] of [
    ['Pro', 'starter'],
    ['Max', 'studio'],
    ['Ultra', 'pro'],
  ]) {
    assert.equal(
      await page.getByRole('link', { name: 'Choose ' + tier }).getAttribute('href'),
      '/account/billing?plan=' + id,
    );
  }
  // The help center searches its questions and the guides together.
  const help = await browser.newPage();
  await help.context().addCookies([{ name: 'runly_consent', value: 'necessary', url: origin }]);
  await help.goto(origin + '/support');
  await help.getByLabel('Search help').fill('blend');
  await help.getByRole('link', { name: /Work in layers/ }).click();
  await help.getByRole('heading', { name: 'Prism for images' }).waitFor();
  assert.equal(new URL(help.url()).hash, '#work-in-layers');
  assert.deepEqual(
    await help
      .locator('.public-footer .social-icons a')
      .evaluateAll((links) => links.map((link) => new URL(link.href).hostname)),
    ['discord.gg', 'x.com', 'www.instagram.com', 'www.youtube.com'],
  );
  await help.close();
  // Sizes change the price, the credits, the link and the comparison together.
  const pro = page.locator('.plan-card').nth(1);
  await pro.getByRole('button', { name: 'Pro x2, $40 a month' }).click();
  await pro.getByRole('heading', { name: 'Pro x2', exact: true }).waitFor();
  await pro.getByText('34 million credits a month').waitFor();
  assert.equal(
    await pro.getByRole('link', { name: 'Choose Pro x2' }).getAttribute('href'),
    '/account/billing?plan=starter_x2',
  );
  await page.getByRole('columnheader', { name: 'Pro x2' }).waitFor();
  // The badge goes to the plan with the most credits per dollar, and only to that one.
  assert.equal(await page.locator('.best-value').count(), 1);
  await page.locator('.plan-card').nth(3).getByText('Best value').waitFor();
  await page
    .getByRole('link', { name: '38 million more credits with Ultra, for $40 more' })
    .waitFor();
  // The credit slider sits below the plans and recommends one of them.
  const slider = page.getByRole('slider', { name: /How many credits/ });
  for (const [amount, plan] of [
    ['0', 'Free'],
    ['17', 'Pro'],
    ['18', 'Pro x2'],
    ['35', 'Max'],
    ['108', 'Ultra'],
    ['109', 'Ultra x2'],
  ]) {
    await slider.fill(amount);
    await page.locator('.jar-fit').getByText(plan, { exact: true }).waitFor();
  }
  assert(
    await page.evaluate(
      () =>
        document.querySelector('.credit-jar').getBoundingClientRect().top >
        document.querySelector('.plans-grid').getBoundingClientRect().bottom,
    ),
  );
  failPlans = false;
  await page.reload();
  await page.getByText('AI model access', { exact: true }).waitFor();
  assert.equal(await page.locator('.plan-card').count(), 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin);
  await page.getByRole('link', { name: 'Compare plans', exact: true }).click();
  await page.getByRole('heading', { name: 'Pro', exact: true }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'Static page, hydration, responsive navigation, authentication, billing redirect, usage, device, admin, profile and error-state fixture checks passed.',
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
