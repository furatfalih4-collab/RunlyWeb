import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { linkDesktop } from './linkDesktop.js';
import { randomBytes } from 'node:crypto';
process.env.WAITLIST_ENABLED = 'false';
process.env.DATABASE_PATH = ':memory:';
process.env.LOCAL_MODE = 'false';
process.env.INITIAL_CREDITS = '3000';
process.env.RUNLY_OPENAI_BILLING_VERIFIED='true';
process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'E2B_API_KEY'])
  delete process.env[key];
const { app } = await import('../server/app.js');
const { one, all, run, db, transaction } = await import('../server/db.js');
const { activateTerm,monthFrom }=await import('../server/budget.js');
const { processNext } = await import('../server/jobs.js');
const { encrypt, decrypt } = await import('../server/vault.js');
const { executePlugin, parseCsv } = await import('../server/plugins.js');
const a = request.agent(app),
  b = request.agent(app),
  originalFetch = globalThis.fetch;
let userId: string, projectId: string, c1: any, c2: any;
const patch = (path: string, body: any) => a.patch('/api' + path).send(body);
before(async () => {
  await a
    .post('/api/auth/register')
    .send({
      name: 'Workspace owner',
      email: 'workspace-owner@example.test',
      password: 'workspace owner password',
    })
    .expect(201);
  await b
    .post('/api/auth/register')
    .send({
      name: 'Other account',
      email: 'other-workspace@example.test',
      password: 'other workspace password',
    })
    .expect(201);
  await linkDesktop(a);
  await linkDesktop(b);
  userId = one('SELECT id FROM users WHERE email=?', 'workspace-owner@example.test')!.id;
  const now=Date.now();
  transaction(()=>activateTerm(userId,'starter',1,'workspace-test-invoice','workspace-test-sub',now,monthFrom(now,1),now));
  projectId = (
    await a
      .post('/api/projects')
      .send({ name: 'Client portal', kind: 'app', description: 'Shared portal context' })
      .expect(201)
  ).body.id;
  c1 = (await a.post('/api/chats').send({ projectId, name: 'Design' }).expect(201)).body;
  c2 = (await a.post('/api/chats').send({ projectId, name: 'API' }).expect(201)).body;
});
after(() => {
  globalThis.fetch = originalFetch;
  db.close();
});
test('multiple conversations share project files but keep separate message histories', async () => {
  assert.notEqual(c1.id, c2.id);
  assert.equal(c1.project_id, c2.project_id);
  await a
    .put('/api/projects/' + projectId + '/files')
    .send({ path: 'brief.md', content: 'Only this project knows the portal context.' })
    .expect(200);
  assert.equal((await a.get('/api/projects/' + projectId + '/files')).body.length, 1);
  run(
    'INSERT INTO messages(id,project_id,chat_id,role,content,created_at) VALUES(?,?,?,?,?,?)',
    'history-one',
    projectId,
    c1.id,
    'user',
    'Private design discussion',
    Date.now(),
  );
  assert.equal((await a.get('/api/chats/' + c1.id + '/messages')).body.length, 1);
  assert.equal((await a.get('/api/chats/' + c2.id + '/messages')).body.length, 0);
});
test('standalone conversations receive independent storage and stay out of Projects', async () => {
  const s1 = (await a.post('/api/chats').send({})).body,
    s2 = (await a.post('/api/chats').send({})).body;
  assert.notEqual(s1.project_id, s2.project_id);
  assert.equal(s1.is_workspace, 1);
  const projects = (await a.get('/api/projects')).body;
  assert.ok(!projects.some((p: any) => p.id === s1.project_id));
  await b.get('/api/chats/' + s1.id).expect(404);
  await b.get('/api/projects/' + s1.project_id + '/files').expect(404);
});
test('chat ownership, draft persistence, renaming, search and archives are enforced', async () => {
  await patch('/chats/' + c1.id, {
    name: 'Portal design',
    draft: 'Continue the design tomorrow',
  }).expect(200);
  assert.equal((await a.get('/api/chats/' + c1.id)).body.draft, 'Continue the design tomorrow');
  assert.ok((await a.get('/api/chats?q=Portal')).body.some((c: any) => c.id === c1.id));
  await b
    .patch('/api/chats/' + c1.id)
    .send({ name: 'Stolen' })
    .expect(404);
  await patch('/chats/' + c1.id, { archived: true }).expect(200);
  assert.ok(!(await a.get('/api/chats')).body.some((c: any) => c.id === c1.id));
  assert.ok((await a.get('/api/chats?archived=true')).body.some((c: any) => c.id === c1.id));
  await patch('/chats/' + c1.id, { archived: false }).expect(200);
});
test('enabled plugins operate on the current project and disabled handlers cannot run', async () => {
  await assert.rejects(
    () =>
      executePlugin('search_project', { query: 'portal' }, { userId, projectId, chatId: c1.id }),
    /not enabled/,
  );
  await patch('/plugins/project-search', { enabled: true }).expect(200);
  const found: any = await executePlugin(
    'search_project',
    { query: 'portal' },
    { userId, projectId, chatId: c1.id },
  );
  assert.equal(found[0].path, 'brief.md');
  assert.equal(
    (await b.get('/api/plugins')).body.find((p: any) => p.id === 'project-search').enabled,
    false,
  );
  await patch('/plugins/data-inspector', { enabled: true });
  await a
    .put('/api/projects/' + projectId + '/files')
    .send({ path: 'sales.csv', content: 'name,amount\n"Studio, Inc",20\nAgency,30' });
  const summary: any = await executePlugin(
    'summarize_csv',
    { path: 'sales.csv' },
    { userId, projectId, chatId: c1.id },
  );
  assert.equal(summary.rows, 2);
  assert.equal(summary.columns[1].sum, 50);
  assert.equal(parseCsv('"a\nb",x\n1,2')[0][0], 'a\nb');
  await patch('/plugins/content-drafts', { enabled: true });
  await executePlugin(
    'save_content_draft',
    { content: 'A draft, never published automatically.' },
    { userId, projectId, chatId: c1.id },
  );
  assert.equal(one('SELECT status FROM social_posts WHERE user_id=?', userId)!.status, 'draft');
  await a.patch('/api/plugins/unknown').send({ enabled: true }).expect(404);
});
test('server streams real deltas and tool activity, saves changes, and isolates context between chats', async () => {
  process.env.OPENAI_API_KEY = 'test-only';
  let turn = 0;
  globalThis.fetch = (async (_url: any, init: any) => {
    if(String(_url).includes('/input_tokens')) return Response.json({input_tokens:20,object:'response.input_tokens'});
    const body = JSON.parse(init.body);
    assert.ok(!JSON.stringify(body.input).includes('Private design discussion'));
    turn++;
    const events =
      turn === 1
        ? [
            {
              type: 'response.output_item.done',
              item: {
                type: 'function_call',
                call_id: 'create-page',
                name: 'write_file',
                arguments: JSON.stringify({ path: 'index.html', content: '<h1>Portal</h1>' }),
              },
            },
          ]
        : [{ type: 'response.output_text.delta', delta: 'The portal page is saved.' }];
    events.push({
      type: 'response.completed',
      response: { usage: { input_tokens: 20, output_tokens: 10 } },
    } as any);
    return new Response(events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join(''), {
      headers: { 'content-type': 'text/event-stream' },
    });
  }) as typeof fetch;
  try {
    const job = (
      await a
        .post('/api/chats/' + c2.id + '/jobs')
        .send({ kind: 'agent', prompt: 'Create the portal page' })
        .expect(202)
    ).body;
    await b.get('/api/jobs/' + job.id + '/activity').expect(404);
    await processNext();
    const activity = (await a.get('/api/jobs/' + job.id + '/activity').expect(200)).body;
    assert.equal(activity.job.status, 'completed');
    assert.ok(activity.events.some((e: any) => e.type === 'delta'));
    assert.ok(
      activity.events.some(
        (e: any) => e.type === 'tool' && JSON.parse(e.payload).status === 'running',
      ),
    );
    assert.equal(activity.changes[0].path, 'index.html');
    assert.equal(activity.changes[0].previous_content, null);
    assert.ok(activity.job.started_at && activity.job.finished_at);
    assert.equal((await a.get('/api/chats/' + c1.id + '/messages')).body.length, 1);
    assert.equal((await a.get('/api/chats/' + c2.id + '/messages')).body.length, 2);
    const stream = await a
      .get('/api/jobs/' + job.id + '/events')
      .buffer(true)
      .parse((res, done) => {
        let text = '';
        res.on('data', (c) => (text += c));
        res.on('end', () => done(null, text));
      })
      .expect(200);
    assert.match(stream.body, /event: end/);
    assert.match(stream.body, /portal page is saved/);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.OPENAI_API_KEY;
  }
});
test('visual comments scope metadata to one authorized, current HTML page and pass it to the edit model', async () => {
  const c = (await a.post('/api/chats').send({ name: 'Visual edits' }).expect(201)).body;
  const base = '/api/chats/' + c.id;
  await a
    .put(base + '/files')
    .send({ path: 'home.html', content: '<button id="go">Start</button>' })
    .expect(200);
  const file = (await a.get(base + '/files')).body[0];
  const target = {
    path: file.path,
    revision: file.updated_at,
    selector: '#go',
    tag: 'button',
    text: 'Start',
    parent: 'body',
    size: '80x30 at 390x844',
    style: 'color: navy',
  };
  const body = { kind: 'agent', prompt: 'Round this button', config: { target } };
  await b
    .post(base + '/jobs')
    .send(body)
    .expect(404);
  await a
    .post(base + '/jobs')
    .send({ ...body, config: { target: { ...target, revision: 0 } } })
    .expect(409);
  await a
    .post(base + '/jobs')
    .send({ ...body, config: { target: { ...target, path: 'other.html' } } })
    .expect(409);
  await a
    .post(base + '/jobs')
    .send({ ...body, config: { target, allowExecution: true } })
    .expect(400);
  await a
    .post(base + '/jobs')
    .send({ ...body, config: { target: { ...target, value: 'private' } } })
    .expect(400);
  assert.doesNotMatch((await a.get(base + '/preview')).text, /runly:picked/);
  assert.match((await a.get(base + '/preview?inspect=1')).text, /runly:picked/);
  let seen = '';
  process.env.OPENAI_API_KEY = 'test-only';
  globalThis.fetch = (async (_url: any, init: any) => {
    if(String(_url).includes('/input_tokens')) return Response.json({input_tokens:20,object:'response.input_tokens'});
    seen = JSON.stringify(JSON.parse(init.body).input);
    const events = [
      { type: 'response.output_text.delta', delta: 'Selected the button.' },
      { type: 'response.completed', response: { usage: { input_tokens: 20, output_tokens: 10 } } },
    ];
    return new Response(events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join(''), {
      headers: { 'content-type': 'text/event-stream' },
    });
  }) as typeof fetch;
  try {
    await a
      .post(base + '/jobs')
      .send(body)
      .expect(202);
    await processNext();
    assert.match(seen, /#go/);
    assert.match(seen, /home.html/);
    assert.match(seen, /Round this button/);
    assert.equal((await a.get(base + '/messages')).body[0].content, body.prompt);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.OPENAI_API_KEY;
  }
});
test('provider configuration is absent from application APIs and ordinary users cannot access operations', async () => {
  const config = (await a.get('/api/config')).body;
  assert.equal(config.providers, undefined);
  assert.ok(!JSON.stringify(config).includes('API_KEY'));
  assert.ok(!config.models.some((m: any) => 'configured' in m));
  await a.get('/api/admin').expect(403);
  await a.get('/api/admin/operations').expect(403);
  run('UPDATE users SET role=? WHERE id=?', 'admin', userId);
  const operations = (await a.get('/api/admin/operations').expect(200)).body;
  assert.equal(operations.totals.users, 2);
  assert.ok(operations.totals.requests >= 1);
  assert.ok(operations.totals.tokens > 0);
  assert.equal(operations.revenue.length, 0);
});
test('OAuth uses one-time bound state and PKCE, stores authenticated tokens encrypted, and never returns secrets', async () => {
  process.env.APP_ORIGIN = 'http://localhost:5173';
  process.env.X_CLIENT_ID = 'test-client';
  process.env.X_CLIENT_SECRET = 'test-secret';
  const r = await a.post('/api/connections/x/authorize').send({}).expect(200);
  const url = new URL(r.body.url);
  assert.equal(url.origin, 'https://x.com');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  const state = url.searchParams.get('state')!;
  await b.get('/api/connections/x/callback?state=' + state + '&code=wrong').expect(302);
  assert.ok(one('SELECT 1 FROM oauth_states WHERE state=?', state));
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return Response.json(
      calls === 1
        ? {
            access_token: 'private-access',
            refresh_token: 'private-refresh',
            expires_in: 3600,
            scope: 'tweet.read users.read tweet.write offline.access',
          }
        : { data: { id: 'account-1', name: 'Connected test account', username: 'test' } },
    );
  }) as typeof fetch;
  try {
    await a.get('/api/connections/x/callback?state=' + state + '&code=valid').expect(302);
    assert.equal(calls, 2);
    assert.equal(one('SELECT 1 FROM oauth_states WHERE state=?', state), undefined);
    const stored = one('SELECT * FROM connections WHERE user_id=?', userId)!;
    assert.ok(!stored.encrypted_tokens.includes('private-access'));
    assert.equal(decrypt(stored.encrypted_tokens).access_token, 'private-access');
    const client = await a.get('/api/connections');
    assert.ok(!JSON.stringify(client.body).includes('private-access'));
    assert.ok(!JSON.stringify(client.body).includes('encrypted_tokens'));
    await a.get('/api/connections/x/callback?state=' + state + '&code=replay').expect(302);
    assert.equal(calls, 2);
    await b
      .delete('/api/connections/' + stored.id)
      .send({})
      .expect(404);
    await a
      .delete('/api/connections/' + stored.id)
      .send({})
      .expect(200);
    assert.equal(one('SELECT id FROM connections WHERE id=?', stored.id), undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('token vault rejects tampering and unavailable account integrations never claim success', async () => {
  const text = encrypt({ access_token: 'secret' });
  assert.equal(decrypt(text).access_token, 'secret');
  const bytes = Buffer.from(text, 'base64');
  bytes[30] ^= 1;
  assert.throws(() => decrypt(bytes.toString('base64')));
  await a.post('/api/connections/instagram/authorize').send({}).expect(503);
  assert.equal((await a.get('/api/connections')).body.accounts.length, 0);
});
test('content drafts remain private and unscheduled drafts do not publish', async () => {
  const created = await a
    .post('/api/content')
    .send({ content: 'A post waiting for review.' })
    .expect(201);
  await b
    .post('/api/content/' + created.body.id + '/publish')
    .send({})
    .expect(404);
  const path = '/api/content/' + created.body.id;
  await b.post(path).send({ content: 'Unauthorized edit' }).expect(404);
  await a
    .post(path)
    .send({ content: 'Cannot schedule', scheduledAt: Date.now() + 120000 })
    .expect(400);
  await a.post(path).send({ content: 'My revised draft' }).expect(200);
  const saved = one('SELECT content,status FROM social_posts WHERE id=?', created.body.id)!;
  assert.equal(saved.status, 'draft');
  assert.equal(saved.content, 'My revised draft');
  await a
    .post('/api/content')
    .send({ content: 'Invalid schedule', scheduledAt: Date.now() + 120000 })
    .expect(400);
  assert.ok(all('SELECT * FROM product_events').length > 0);
});

test(
  'active streaming can be stopped without fabricating a successful assistant response',
  { timeout: 10000 },
  async () => {
    process.env.OPENAI_API_KEY = 'test-only';
    let started!: () => void;
    const connected = new Promise<void>((r) => (started = r));
    globalThis.fetch = (async (_url: any, init: any) =>
      String(_url).includes('/input_tokens') ? Response.json({input_tokens:20,object:'response.input_tokens'}) : new Response(
        new ReadableStream({
          start(controller) {
            started();
            init.signal.addEventListener(
              'abort',
              () => controller.error(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          },
        }),
        { headers: { 'content-type': 'text/event-stream' } },
      )) as typeof fetch;
    try {
      const chat = (await a.post('/api/chats').send({ name: 'Stop verification' })).body;
      const job = (
        await a
          .post('/api/chats/' + chat.id + '/jobs')
          .send({ kind: 'chat', prompt: 'Wait while I stop this request' })
          .expect(202)
      ).body;
      const processing = processNext();
      await connected;
      await a
        .post('/api/jobs/' + job.id + '/cancel')
        .send({})
        .expect(200);
      await processing;
      assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)!.status, 'cancelled');
      assert.equal(
        (await a.get('/api/chats/' + chat.id + '/messages')).body.filter(
          (m: any) => m.role === 'assistant',
        ).length,
        0,
      );
      assert.ok(
        all('SELECT * FROM events WHERE job_id=?', job.id).some(
          (e) => JSON.parse(e.payload).status === 'cancelled',
        ),
      );
    } finally {
      globalThis.fetch = originalFetch;
      delete process.env.OPENAI_API_KEY;
    }
  },
);
test('publishing requires an explicit action, refreshes expired credentials and records provider confirmation once', async () => {
  const accountId = '66666666-6666-4666-8666-666666666666',
    now = Date.now();
  run(
    'INSERT INTO connections VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    accountId,
    userId,
    'x',
    'publishing-account',
    'Publishing account',
    'tweet.write offline.access',
    encrypt({ access_token: 'expired', refresh_token: 'private-refresh' }),
    now - 1000,
    'connected',
    now,
    now,
  );
  process.env.RUNLY_POST_X_USD = '0.025';
  const scheduledAt = Date.now() + 3600000;
  const scheduled = await a
    .post('/api/content')
    .send({ content: 'A scheduled post', connectionId: accountId, scheduledAt })
    .expect(201);
  const saved = one('SELECT status,scheduled_at FROM social_posts WHERE id=?', scheduled.body.id)!;
  assert.equal(saved.status, 'scheduled');
  assert.equal(saved.scheduled_at, scheduledAt);
  await b.delete('/api/content/' + scheduled.body.id).expect(404);
  await a.delete('/api/content/' + scheduled.body.id).expect(200);
  const postId = (
    await a
      .post('/api/content')
      .send({ content: 'Publish this approved text.', connectionId: accountId })
      .expect(201)
  ).body.id;
  let calls = 0;
  globalThis.fetch = (async (url: any, init: any) => {
    calls++;
    if (String(url).endsWith('/oauth2/token'))
      return Response.json({
        access_token: 'refreshed-access',
        refresh_token: 'new-refresh',
        expires_in: 3600,
      });
    assert.equal(String(url), 'https://api.x.com/2/tweets');
    assert.equal(init.headers.Authorization, 'Bearer refreshed-access');
    assert.equal(JSON.parse(init.body).text, 'Publish this approved text.');
    return Response.json({ data: { id: 'provider-post-confirmation' } });
  }) as typeof fetch;
  try {
    assert.equal(calls, 0);
    await a
      .post('/api/content/' + postId + '/publish')
      .send({})
      .expect(200);
    assert.equal(calls, 2);
    assert.equal(
      one('SELECT charged FROM budget_runs WHERE ref=?', 'publish:' + postId)!.charged,
      25000000,
    );
    assert.equal(
      one('SELECT remote_id FROM social_posts WHERE id=?', postId)!.remote_id,
      'provider-post-confirmation',
    );
    await a
      .post('/api/content/' + postId + '/publish')
      .send({})
      .expect(409);
    assert.equal(calls, 2);
    assert.equal(
      decrypt(
        one('SELECT encrypted_tokens FROM connections WHERE id=?', accountId)!.encrypted_tokens,
      ).access_token,
      'refreshed-access',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('recurring drafts are private, isolated, pausable and catch up once after downtime', async () => {
  const { createDueDrafts } = await import('../server/routines.js');
  const start = Date.now() + 120000;
  const body = { title: 'New this week', content: 'Behind the scenes', days: 7, next_at: start };
  await a
    .post('/api/routines')
    .send({ ...body, days: 0 })
    .expect(400);
  const path = '/api/routines/' + (await a.post('/api/routines').send(body).expect(201)).body.id;
  assert.deepEqual((await b.get('/api/routines')).body, []);
  await b.patch(path).send({ active: false }).expect(404);
  await b.delete(path).expect(404);
  await a.patch(path).send({ active: false }).expect(200);
  const drafts = () =>
    all('SELECT * FROM social_posts WHERE user_id=? AND content=?', userId, body.content);
  createDueDrafts(start);
  assert.equal(drafts().length, 0);
  await a.patch(path).send({ active: true }).expect(200);
  const later = start + 18 * 86400000;
  createDueDrafts(later);
  createDueDrafts(later);
  assert.equal(drafts().length, 1);
  assert.equal(drafts()[0].status, 'draft');
  assert.equal(drafts()[0].connection_id, null);
  assert.equal((await a.get('/api/routines')).body[0].next_at, start + 21 * 86400000);
  await a.delete(path).expect(200);
  createDueDrafts(start + 22 * 86400000);
  assert.equal(drafts().length, 1);
});
