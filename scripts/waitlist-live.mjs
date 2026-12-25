// Two people, two browsers and a real Supabase: one joins and copies their
// link, the other opens it and joins, and the first one's ticket moves ahead
// without a reload. The staging workflow runs this on a disposable stack.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const { SUPABASE_URL, SUPABASE_ANON_KEY, MAILPIT_URL } = process.env;
assert(SUPABASE_URL && SUPABASE_ANON_KEY && MAILPIT_URL, 'Start a local Supabase first');
assert(['127.0.0.1', 'localhost'].includes(new URL(SUPABASE_URL).hostname), 'Local Supabase only');

const output = path.resolve('dist/waitlist-live');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  if (pathname.startsWith('/v1/')) return response.writeHead(401).end('{}');
  let file = path.join(output, path.normalize(pathname));
  if (!file.startsWith(output) || !(await stat(file).catch(() => null))?.isFile())
    file = path.join(output, 'index.html');
  response.setHeader('Content-Type', types[path.extname(file)] ?? 'text/html');
  response.end(await readFile(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const build = spawnSync(
  'npx',
  ['vite', 'build', '--config', 'vite.site.config.ts', '--outDir', output, '--logLevel', 'error'],
  {
    env: {
      ...process.env,
      VITE_SUPABASE_URL: SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: SUPABASE_ANON_KEY,
      VITE_SITE_URL: origin,
    },
    stdio: 'inherit',
  },
);
assert.equal(build.status, 0);

async function codeFor(email) {
  for (let tries = 0; tries < 60; tries++) {
    const { messages } = await (await fetch(MAILPIT_URL + '/api/v1/messages')).json();
    const found = messages.find((message) => message.To[0].Address === email);
    if (found) {
      const { Text, HTML } = await (
        await fetch(`${MAILPIT_URL}/api/v1/message/${found.ID}`)
      ).json();
      return /\b\d{6,10}\b/.exec(Text || HTML)[0];
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error('No email for ' + email);
}
const browser = await chromium.launch();
try {
  const open = async () => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    return page;
  };
  const join = async (page, name, email) => {
    await page.getByRole('button', { name: 'Necessary only' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/I agree/).check();
    await page.getByRole('button', { name: 'Join the waitlist' }).click();
    await page.getByLabel('Code').fill(await codeFor(email));
    await page.getByRole('button', { name: 'Confirm and join' }).click();
    await page.getByRole('heading', { name: /^Your place in line/ }).waitFor();
  };
  const place = (page, number) =>
    page.getByRole('heading', { name: 'Your place in line: No. ' + number, exact: true });

  const early = await open();
  await early.goto(origin);
  await join(early, 'Early Bird', 'early@live.test');
  await place(early, 1).waitFor();

  const inviter = await open();
  await inviter.goto(origin);
  await join(inviter, 'Ina Viter', 'ina@live.test');
  await place(inviter, 2).waitFor();
  const link = await inviter.getByLabel('Your invite link').inputValue();

  // The friend opens the link, wanders off to the blog and comes back to join.
  const friend = await open();
  await friend.goto('http://' + link);
  await friend.getByText('A friend invited you.').waitFor();
  await friend.getByRole('navigation').getByRole('link', { name: 'Blog' }).click();
  await friend.getByRole('link', { name: 'Runly home' }).click();
  await join(friend, 'Fred Friend', 'fred@live.test');

  // Nobody reloads. The inviter passes Early Bird, and Early Bird sees it too.
  await inviter.getByText('A friend joined. You passed 1 person!').waitFor();
  await place(inviter, 1).waitFor();
  await place(early, 2).waitFor();
  await inviter.getByText('1 friend joined with your link.', { exact: false }).waitFor();
  console.log('A friend joined through a real link and moved the inviter ahead, live.');
} finally {
  await browser.close();
  server.close();
}
