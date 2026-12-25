// Builds the site with a pretend Supabase project and checks that the waitlist
// keeps people out, lets them join and opens the door when they are let in.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const supabase = 'https://waitlist.example.test';
const output = path.resolve('dist/waitlist-smoke');
const build = spawnSync(
  'npx',
  ['vite', 'build', '--config', 'vite.site.config.ts', '--outDir', output, '--logLevel', 'error'],
  {
    env: {
      ...process.env,
      VITE_SUPABASE_URL: supabase,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key',
    },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  },
);
assert.equal(build.status, 0);

const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  if (pathname === '/host') {
    response.setHeader('Content-Type', 'text/html');
    response.end(
      `<iframe src="http://127.0.0.1:${server.address().port}/terms" style="width:1000px;height:700px"></iframe>`,
    );
    return;
  }
  let file = path.join(output, path.normalize(pathname));
  if (!file.startsWith(output) || !(await stat(file).catch(() => null))?.isFile())
    file = path.join(output, 'index.html');
  response.setHeader('Content-Type', types[path.extname(file)] ?? 'text/html');
  response.end(await readFile(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

const state = { active: true, joined: 41, access_revision: 0 };
let entry = null;
let admin = false;
const calls = [];
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ reducedMotion: 'reduce', colorScheme: 'light' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await context.route('**/v1/**', (route) =>
    route.request().url().startsWith(origin)
      ? route.fulfill({ status: 401, json: {} })
      : route.fallback(),
  );
  await context.route(supabase + '/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const reply = (json, status = 200) => route.fulfill({ status, json, headers });
    const data = request.postData() ? request.postDataJSON() : null;
    calls.push([pathname, data]);
    if (pathname === '/rest/v1/waitlist_state') return reply(state);
    if (pathname === '/auth/v1/otp') return reply({});
    if (pathname === '/auth/v1/verify') {
      if (data.token !== '246810')
        return reply({ code: 403, error_code: 'otp_expired', msg: 'Expired' }, 403);
      const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const exp = Math.floor(Date.now() / 1000) + 3600;
      return reply({
        access_token: `${part({ alg: 'HS256' })}.${part({ sub: 'user', exp })}.sig`,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
        refresh_token: 'refresh',
        user: { id: 'user', email: data.email, user_metadata: {} },
      });
    }
    if (pathname === '/rest/v1/rpc/waitlist_me') return reply({ admin, entry });
    if (pathname === '/rest/v1/rpc/waitlist_join') {
      entry = {
        name: data.display_name,
        number: 42,
        ahead: 7,
        invite_code: 'mycode',
        invites: 0,
        joined_at: new Date().toISOString(),
        approved: false,
      };
      return reply({ admin, entry });
    }
    return reply({ message: 'Fixture endpoint missing' }, 404);
  });

  // No live connection here, so the page falls back to asking now and then.
  await context.routeWebSocket(/waitlist\.example\.test/, (socket) => socket.close());

  // Every page of the site leads to the waitlist, except the policies.
  for (const route of ['/pricing', '/account/admin', '/download']) {
    await page.goto(origin + route);
    await page.getByRole('heading', { name: 'Save your seat.' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/');
  }
  assert.equal(await page.getByRole('link', { name: 'Pricing' }).count(), 0);
  await page.getByText('41 people in line').waitFor();
  assert.deepEqual(await context.cookies(), [], 'No cookie before a choice');
  await page.getByRole('button', { name: 'Night theme' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('runly-theme')), null);
  await page.getByRole('button', { name: 'Allow all' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('runly-theme')), 'dark');
  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await page.getByRole('switch', { name: 'Preferences' }).click();
  await page.getByRole('button', { name: 'Save choice' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('runly-theme')), null);
  assert.equal((await context.cookies())[0].value, 'necessary');
  await page.reload();
  await page.getByRole('heading', { name: 'Save your seat.' }).waitFor();
  await page.waitForTimeout(500);
  assert.equal(await page.getByRole('button', { name: 'Allow all' }).count(), 0, 'Asked once');
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('heading', { name: 'This browser' }).waitFor();
  assert.equal(await page.getByText('Plans').count(), 0);
  await page.getByRole('link', { name: 'Privacy Policy' }).last().click();
  await page.getByRole('heading', { name: 'Privacy Policy', level: 1 }).waitFor();

  await page.goto(origin + '/pricing?invite=friendcode');
  await page.getByText('A friend invited you.').waitFor();
  await page.getByLabel('Name').fill('Ada Rider');
  await page.getByLabel('Email').fill('ada@example.test');
  await page.getByRole('button', { name: 'Join the waitlist' }).click();
  assert(!calls.some(([route]) => route === '/auth/v1/otp'), 'The terms come first');
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Join the waitlist' }).click();
  await page.getByLabel('Code').fill('111111');
  await page.getByRole('button', { name: 'Confirm and join' }).click();
  await page.getByText('That code is wrong or has expired').waitFor();
  await page.getByLabel('Code').fill('246810');
  await page.getByRole('button', { name: 'Confirm and join' }).click();
  await page.getByRole('heading', { name: 'Your place in line 8' }).waitFor();
  const [, otp] = calls.find(([route]) => route === '/auth/v1/otp');
  assert.equal(otp.data.waitlist_name, 'Ada Rider');
  const [, join] = calls.find(([route]) => route.endsWith('waitlist_join'));
  assert.equal(join.invite, 'friendcode');
  assert.equal(
    await page.getByLabel('Your invite link').inputValue(),
    'runly-ai.xyz/?invite=mycode',
  );
  assert.match(join.agreed_version, /^\d{4}-\d{2}-\d{2}$/);

  // Still waiting after a reload, and inside once someone lets them in.
  await page.goto(origin + '/pricing');
  await page.getByRole('heading', { name: 'Your place in line 8' }).waitFor();
  entry.approved = true;
  await page.goto(origin + '/pricing');
  await page.getByRole('heading', { name: 'Make room for your ideas.' }).waitFor();
  entry.approved = false;
  await page.reload();
  await page.getByRole('heading', { name: 'Your place in line 8' }).waitFor();
  state.active = false;
  await page.goto(origin + '/pricing');
  await page.getByRole('heading', { name: 'Make room for your ideas.' }).waitFor();

  // Some embedded pages may not use cookies or storage at all. The notice still closes.
  await context.route(origin + '/embed', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<iframe sandbox="allow-scripts" src="/terms" style="width:1000px;height:700px"></iframe>`,
    }),
  );
  await context.route(origin + '/assets/**', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'access-control-allow-origin': '*' },
    });
  });
  await page.goto(origin + '/embed');
  const embed = page.frameLocator('iframe');
  await embed.getByRole('button', { name: 'Allow all' }).click();
  await embed.getByRole('button', { name: 'Allow all' }).waitFor({ state: 'detached' });

  // Inside another site's page the browser refuses the cookie. The choice must still last.
  const host = origin.replace('127.0.0.1', 'localhost');
  const guest = await context.newPage();
  await guest.context().clearCookies();
  await guest.goto(host + '/host');
  const inside = guest.frameLocator('iframe');
  await inside.getByRole('button', { name: 'Allow all' }).click();
  await guest.reload();
  await inside.getByRole('heading', { name: 'Terms of Service' }).waitFor();
  await guest.waitForTimeout(500);
  assert.equal(await inside.getByRole('button', { name: 'Allow all' }).count(), 0);
  await guest.close();

  // When Supabase cannot be reached the site stays shut.
  await context.unroute(supabase + '/**');
  await context.route(supabase + '/**', (route) => route.abort());
  await page.goto(origin + '/pricing');
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Make room' }).count(), 0);
  assert.deepEqual(problems, []);
  console.log('Waitlist gate, sign-up, cookie choice, access and offline checks passed.');
} finally {
  await browser.close();
  server.close();
}
