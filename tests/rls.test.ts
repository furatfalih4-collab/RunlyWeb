import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
after(() => db.close());
test('Supabase migration executes and RLS isolates users, messages, runs, files and privileged tables', async () => {
  await db.exec(
    `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`,
  );
  await db.exec(
    await readFile(
      new URL('../supabase/migrations/202612070001_workspace.sql', import.meta.url),
      'utf8',
    ),
  );
  const a = '11111111-1111-4111-8111-111111111111',
    b = '22222222-2222-4222-8222-222222222222',
    p = '33333333-3333-4333-8333-333333333333',
    c = '44444444-4444-4444-8444-444444444444',
    job = '55555555-5555-4555-8555-555555555555';
  await db.query('INSERT INTO auth.users VALUES($1),($2)', [a, b]);
  await db.query('INSERT INTO public.runly_projects(id,owner_id,name) VALUES($1,$2,$3)', [
    p,
    a,
    'Private project',
  ]);
  await db.query(
    'INSERT INTO public.runly_chats(id,project_id,owner_id,name) VALUES($1,$2,$3,$4)',
    [c, p, a, 'Private chat'],
  );
  await db.query(
    "INSERT INTO public.runly_messages(chat_id,role,content) VALUES($1,'assistant','Private result')",
    [c],
  );
  await db.query("INSERT INTO public.runly_files VALUES($1,'brief.md','Private context',now())", [
    p,
  ]);
  await db.query(
    "INSERT INTO public.runly_runs(id,chat_id,user_id,status,prompt) VALUES($1,$2,$3,'completed','Private prompt')",
    [job, c, a],
  );
  await db.query(
    "INSERT INTO public.runly_run_events(run_id,type,payload) VALUES($1,'tool','{}')",
    [job],
  );
  await db.exec(`set role authenticated;set request.jwt.claim.sub='${b}';`);
  for (const table of [
    'runly_projects',
    'runly_chats',
    'runly_messages',
    'runly_files',
    'runly_runs',
    'runly_run_events',
  ])
    assert.equal(
      (await db.query('SELECT * FROM public.' + table)).rows.length,
      0,
      table + ' leaked another user’s data',
    );
  await assert.rejects(
    () =>
      db.query(
        "INSERT INTO public.runly_files(project_id,path,content) VALUES($1,'attack.txt','no')",
        [p],
      ),
    /row-level security/,
  );
  await assert.rejects(
    () => db.query('SELECT * FROM runly_private.connections'),
    /permission denied/,
  );
  await assert.rejects(
    () => db.query('INSERT INTO runly_private.admins(user_id) VALUES($1)', [b]),
    /permission denied/,
  );
  await db.exec(`set request.jwt.claim.sub='${a}';`);
  assert.equal((await db.query('SELECT * FROM public.runly_messages')).rows.length, 1);
  await assert.rejects(
    () =>
      db.query(
        "INSERT INTO public.runly_messages(chat_id,role,content) VALUES($1,'assistant','Spoof')",
        [c],
      ),
    /row-level security|permission denied/,
  );
  await db.query("INSERT INTO public.runly_members VALUES($1,$2,'viewer')", [p, b]);
  await db.exec(`set request.jwt.claim.sub='${b}';`);
  assert.equal((await db.query('SELECT * FROM public.runly_files')).rows.length, 1);
  const blockedUpdate=await db.query("UPDATE public.runly_files SET content='Attack' WHERE project_id=$1 RETURNING *",[p]);
  assert.equal(blockedUpdate.rows.length,0,'Viewer cannot update files');
  await db.exec(`reset role;`);
  await db.query(
    "UPDATE public.runly_members SET role='editor' WHERE project_id=$1 AND user_id=$2",
    [p, b],
  );
  await db.exec(`set role authenticated;set request.jwt.claim.sub='${b}';`);
  const changed = await db.query(
    "UPDATE public.runly_files SET content='Authorized edit' WHERE project_id=$1 RETURNING *",
    [p],
  );
  assert.equal(changed.rows.length, 1);
  await db.exec('reset role;');
  await db.query('DELETE FROM public.runly_members WHERE project_id=$1 AND user_id=$2', [p, b]);
  await db.exec(`set role authenticated;set request.jwt.claim.sub='${b}';`);
  assert.equal((await db.query('SELECT * FROM public.runly_files')).rows.length, 0);
  await db.exec('reset role;set role anon;');
  await assert.rejects(() => db.query('SELECT * FROM public.runly_projects'), /permission denied/);
  await db.exec('reset role;');
});
