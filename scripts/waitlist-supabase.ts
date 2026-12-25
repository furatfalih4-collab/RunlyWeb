/**
 * Runs the waitlist against a real local Supabase: email codes, database rules
 * and live updates. The staging workflow starts one and calls this.
 */
import assert from 'node:assert/strict';
import { supabaseWaitlist } from '../site/waitlist-supabase';
import type { Waitlist, WaitlistState } from '../site/waitlist-types';

const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key, MAILPIT_URL: mail } = process.env;
assert(url && key && mail, 'SUPABASE_URL, SUPABASE_ANON_KEY and MAILPIT_URL are required');
assert(['127.0.0.1', 'localhost'].includes(new URL(url).hostname), 'Local Supabase only');
// The browser gives the client a page address. Any allowed one will do here.
Object.assign(globalThis, { location: new URL('http://127.0.0.1:3000') });

async function until<T>(what: string, look: () => Promise<T | undefined> | T | undefined) {
  for (let tries = 0; tries < 60; tries++) {
    const found = await look();
    if (found !== undefined) return found;
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error('Timed out waiting for ' + what);
}
const used = new Set<string>();
let lastWithout = '';
async function codeFor(email: string) {
  const id = await until('an email to ' + email, async () => {
    const { messages } = await (await fetch(mail + '/api/v1/messages')).json();
    return messages.find(
      (message: { ID: string; To: Array<{ Address: string }> }) =>
        message.To[0].Address === email && !used.has(message.ID),
    )?.ID as string | undefined;
  });
  used.add(id);
  const { Subject, Text, HTML } = await (await fetch(`${mail}/api/v1/message/${id}`)).json();
  const code = /\b\d{6,10}\b/.exec(Text || HTML)?.[0];
  if (!code) lastWithout = `${Subject}: ${(Text || HTML).slice(0, 300)}`;
  return code;
}
async function enter(email: string, name?: string) {
  const client = supabaseWaitlist(url!, key!);
  await client.sendCode(email, name);
  const code = await codeFor(email);
  assert(code, 'The email has no code. Its template must include {{ .Token }}. Got ' + lastWithout);
  await client.checkCode(email, code);
  return client;
}
const refused = (action: Promise<unknown>) => assert.rejects(action, /Administrator access/);

// A fresh Auth server fetches our template in the background and sends its own until then.
for (let tries = 0; ; tries++) {
  const email = `warmup${tries}@example.test`;
  await supabaseWaitlist(url, key).sendCode(email, 'Warm Up');
  if (await codeFor(email)) break;
  assert(tries < 8, 'Our email template never loaded. Got ' + lastWithout);
  console.log('Waiting for the email template.');
  await new Promise((done) => setTimeout(done, 4000));
}

const visitor = supabaseWaitlist(url, key);
assert.deepEqual(await visitor.state(), { active: true, joined: 0, revision: 0 });
await assert.rejects(visitor.me());
await assert.rejects(visitor.people('', 'all', 0));

const seen: WaitlistState[] = [];
const stop = visitor.watch((state) => state && seen.push(state));
await new Promise((done) => setTimeout(done, 4000));

const rider: Waitlist = await enter('rider@example.test', 'Rider One');
assert.equal((await rider.pending()).name, 'Rider One');
const joined = await rider.join('Rider One', '2026-12-25', '');
assert.equal(joined.entry?.ahead, 0);
assert.equal(joined.entry?.approved, false);
await until('the live count', () => seen.find((state) => state.joined === 1));
await refused(rider.overview());
await refused(rider.setActive(false, false));

const friend = await enter('friend@example.test', 'Friend');
await friend.join('Friend', '2026-12-25', joined.entry!.invite_code);
assert.equal((await rider.me()).entry?.invites, 1);
await until('the live move ahead', () => seen.find((state) => state.revision === 1));

const wrong = supabaseWaitlist(url, key);
await wrong.sendCode('nobody@example.test');
await assert.rejects(wrong.checkCode('nobody@example.test', '000000'), /wrong or has expired/);

// The workflow made this address an admin in the database. It never joined.
const admin = await enter('admin@example.test');
assert.equal((await admin.me()).admin, true);
assert.equal((await admin.people('rider', 'waiting', 0)).people[0].email, 'rider@example.test');
assert.equal(await admin.letInNext(1), 1);
await until('the live access change', () => seen.find((state) => state.revision === 2));
assert.equal((await rider.me()).entry?.approved, true);
assert.equal((await admin.overview()).mail.waiting, 1);
await admin.setActive(false, true);
await until('the live switch', () => seen.find((state) => !state.active));
await admin.setActive(true, false);
await rider.leave();
await friend.leave();
assert.equal((await rider.me()).entry, null);
assert.equal((await visitor.state()).joined, 0);
stop();
console.log('Waitlist verified against Supabase Auth, the database and Realtime.');
process.exit(0);
