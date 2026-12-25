import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { after, before } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import {
  compose,
  deliver,
  type Mailer,
  type Message,
} from '../supabase/functions/waitlist-mail/mail';

// The real migration on a real Postgres engine, with the few parts of Supabase it leans on.
const db = await PGlite.create();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const policy = '2026-12-25';
type Caller = number | 'anon' | 'service_role';

async function as<T = unknown>(caller: Caller, sql: string, values: unknown[] = []) {
  const role = typeof caller === 'number' ? 'authenticated' : caller;
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [
      typeof caller === 'number' ? id(caller) : '',
    ]);
    await tx.exec('set local role ' + role);
    return (await tx.query<{ value: T }>(sql, values)).rows[0]?.value;
  });
}
const state = () =>
  as<{ active: boolean; joined: number; access_revision: number }>(
    'anon',
    'select to_jsonb(s) as value from public.waitlist_state s',
  );
const join = (who: number, name = 'Person ' + who) =>
  as<{ entry: { number: number; ahead: number; approved: boolean; name: string } }>(
    who,
    'select public.waitlist_join($1,$2) as value',
    [name, policy],
  );
const me = (who: number) =>
  as<{ admin: boolean; entry: { approved: boolean; ahead: number } | null }>(
    who,
    'select public.waitlist_me() as value',
  );

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, service_role;
    create publication supabase_realtime;
    -- Supabase grants these to every new table and function by default.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  for (const name of ['202612250001_waitlist', '202612250002_waitlist_invites'])
    await db.exec(
      await readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8'),
    );
  for (let n = 1; n <= 9; n++)
    await db.query('insert into auth.users values($1,$2,$3)', [
      id(n),
      n === 1 ? 'Admin@example.test' : `p${n}@example.test`,
      n === 9 ? null : new Date(),
    ]);
  await db.query("insert into runly_private.waitlist_admins(email) values('admin@example.test')");
});
after(() => db.close());

test('joining needs a confirmed email, a plain name and the terms', async () => {
  await assert.rejects(join(9), /Confirm your email/);
  await assert.rejects(as('anon', "select public.waitlist_join('A','2026-12-25') as value"));
  for (const name of ['', '   ', 'a@b.test', '<b>x</b>', 'see https://x.test', 'x'.repeat(61)])
    await assert.rejects(join(2, name), /Enter a name/);
  await assert.rejects(as(2, "select public.waitlist_join('Two', '') as value"), /terms/);

  const first = await join(2, '  Two   People ');
  assert.equal(first!.entry.name, 'Two People');
  assert.equal(first!.entry.ahead, 0);
  const second = await join(3);
  assert.equal(second!.entry.ahead, 1);
  const again = await join(3, 'Changed');
  assert.equal(again!.entry.number, second!.entry.number);
  const next = await join(4);
  assert.equal(next!.entry.number, second!.entry.number + 1, 'repeat visits use up no number');
  assert.equal((await state())!.joined, 3);
});

test('nobody can read or change the list directly', async () => {
  for (const caller of ['anon', 2] as Caller[]) {
    for (const table of ['waitlist', 'waitlist_admins', 'waitlist_mail', 'waitlist_log'])
      await assert.rejects(as(caller, `select 1 as value from runly_private.${table}`));
    await assert.rejects(as(caller, 'update public.waitlist_state set active=false'));
    await assert.rejects(as(caller, 'delete from public.waitlist_state'));
    await assert.rejects(as(caller, 'select public.waitlist_mail_claim() as value'));
    await assert.rejects(as(caller, "select public.waitlist_mail_finish('{1}') as value"));
  }
});

test('only admins can use the desk', async () => {
  for (const call of [
    'waitlist_admin_overview()',
    'waitlist_admin_people()',
    "waitlist_admin_access('{1}', true)",
    'waitlist_admin_next(1)',
    'waitlist_admin_switch(false)',
    'waitlist_admin_retry_mail()',
  ]) {
    await assert.rejects(as(2, `select public.${call} as value`), /Administrator access/);
    await assert.rejects(as('anon', `select public.${call} as value`), /permission denied/);
  }
  assert.equal((await me(1))!.admin, true);
  assert.equal((await me(2))!.admin, false);
  assert.equal((await state())!.active, true);
});

test('admins find people, let them in and take it back', async () => {
  const found = await as<{ total: number; people: Array<{ number: number; email: string }> }>(
    1,
    "select public.waitlist_admin_people('P3@') as value",
  );
  assert.deepEqual([found!.total, found!.people[0].email], [1, 'p3@example.test']);
  const before = (await state())!.access_revision;
  const { number } = found!.people[0];
  const set = (approve: boolean) =>
    as<number>(1, 'select public.waitlist_admin_access($1,$2) as value', [[number], approve]);
  assert.equal(await set(true), 1);
  assert.equal(await set(true), 0);
  assert.equal((await me(3))!.entry!.approved, true);
  assert.equal((await me(4))!.entry!.ahead, 1, 'approved people no longer count as ahead');
  assert.equal((await state())!.access_revision, before + 1);
  assert.equal(await set(false), 1);
  assert.equal((await me(3))!.entry!.approved, false);
  assert.equal(await as(1, 'select public.waitlist_admin_next(1) as value'), 1);
  assert.equal((await me(2))!.entry!.approved, true, 'next in line is the lowest number');
});

test('stopping the waitlist queues one launch email for everyone waiting', async () => {
  const flip = (on: boolean) =>
    as(1, 'select public.waitlist_admin_switch($1,true) as value', [on]);
  await flip(false);
  assert.equal((await state())!.active, false);
  await flip(false);
  const claimed = await as<Message[]>(
    'service_role',
    'select public.waitlist_mail_claim() as value',
  );
  assert.deepEqual(
    claimed!.map(({ kind, email }) => [kind, email]),
    [
      ['access', 'p2@example.test'],
      ['launch', 'p3@example.test'],
      ['launch', 'p4@example.test'],
    ],
  );
  const again = await as('service_role', 'select public.waitlist_mail_claim() as value');
  assert.deepEqual(again, [], 'a claimed message is not handed out twice');
  await as('service_role', 'select public.waitlist_mail_finish($1) as value', [
    claimed!.map((message) => message.id),
  ]);
  await flip(true);
  assert.equal((await state())!.active, true);
  await flip(false);
  assert.deepEqual(await as('service_role', 'select public.waitlist_mail_claim() as value'), []);
  const desk = await as<{ mail: { sent: number }; log: unknown[]; days: unknown[] }>(
    1,
    'select public.waitlist_admin_overview() as value',
  );
  assert.equal(desk!.mail.sent, 3);
  assert.equal(desk!.days.length, 14);
  assert.equal(desk!.log.length, 6);
});

test('friends move you ahead, once per inbox, and leaving takes it back', async () => {
  type Mine = { entry: { invite_code: string; invites: number; ahead: number } };
  const add = async (n: number, email: string, invite?: string) => {
    await db.query('insert into auth.users values($1,$2,now())', [id(n), email]);
    return as<Mine>(n, 'select public.waitlist_join($1,$2,$3) as value', [
      'Friend',
      policy,
      invite,
    ]);
  };
  const [early, late] = [await add(20, 'early@example.test'), await add(21, 'late@example.test')];
  assert.equal(late!.entry.ahead, early!.entry.ahead + 1);
  const code = late!.entry.invite_code;
  const before = (await state())!.access_revision;
  await add(22, 'friend@gmail.com', ' ' + code.toUpperCase());
  assert.equal((await state())!.access_revision, before + 1);
  await add(23, 'f.riend+2@gmail.com', code);
  await add(24, 'late+me@example.test', code);
  await add(25, 'lost@example.test', 'no-such-code');
  const now = (await me(21)) as unknown as Mine;
  assert.deepEqual([now.entry.invites, now.entry.ahead], [1, 0], 'one inbox counts once');
  assert.equal(await as(1, 'select public.waitlist_admin_next(1) as value'), 1);
  assert.equal((await me(21))!.entry!.approved, true, 'the most invites goes first');
  await as(22, 'select public.waitlist_leave() as value');
  assert.equal(((await me(21)) as unknown as Mine).entry.invites, 0);
});

test('people can change only their own name, by the same rules', async () => {
  const rename = (name: string) =>
    as<{ entry: { name: string } }>(3, 'select public.waitlist_rename($1) as value', [name]);
  assert.equal((await rename(' New  Name '))!.entry.name, 'New Name');
  await assert.rejects(rename('www.spam.test'), /Enter a name/);
});

test('leaving removes the record', async () => {
  const { joined } = (await state())!;
  await as(4, 'select public.waitlist_leave() as value');
  assert.equal((await me(4))!.entry, null);
  assert.equal((await state())!.joined, joined - 1);
});

test('emails escape names, link to the site and stop on trouble', async () => {
  const message: Message = { id: 1, kind: 'access', name: '<b>Ann</b>', email: 'ann@example.test' };
  const mail = compose(message, 'Runly <hello@example.test>', 'https://runly.test/anything');
  assert.match(mail.html, /&lt;b&gt;Ann/);
  assert.match(mail.html, /href="https:\/\/runly\.test\/enter"/);
  const queue = [[message, { ...message, id: 2 }], [{ ...message, id: 3 }]];
  const done: unknown[] = [];
  const mailer: Mailer = {
    claim: async () => queue.shift() ?? [],
    finish: async (ids, problem) => void done.push([ids, problem]),
    send: async (emails) => {
      if (emails.length === 1) throw new Error('refused');
    },
    pause: async () => {},
  };
  assert.deepEqual(await deliver(mailer, 'a@b.test', 'https://runly.test'), {
    sent: 2,
    more: false,
    problem: 'refused',
  });
  assert.deepEqual(done, [
    [[1, 2], undefined],
    [[3], 'refused'],
  ]);
});
