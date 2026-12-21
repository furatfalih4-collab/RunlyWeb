import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { linkDesktop } from './linkDesktop.js';
import { rate, subscriptions, intervals } from '../shared/subscriptions.js';
import Stripe from 'stripe';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { renderDemoPage } from '../shared/fieldwork.js';
const mediaDirectory = await mkdtemp(join(tmpdir(), 'runly-test-'));
process.env.MEDIA_PATH = mediaDirectory;
process.env.WAITLIST_ENABLED = 'false';
process.env.DATABASE_PATH = ':memory:';
process.env.LOCAL_MODE = 'false';
process.env.ADMIN_EMAIL = 'owner@example.test';
process.env.INITIAL_CREDITS = '200';
for (const key of [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
  'RUNWAYML_API_SECRET',
  'E2B_API_KEY',
])
  delete process.env[key];
const { app } = await import('../server/app.js');
const { all, db, one, run, safePath } = await import('../server/db.js');
const { enqueue, cancelJob } = await import('../server/jobs.js');
const owner = request.agent(app),
  other = request.agent(app);
let projectId: string;
before(async () => {
  await owner
    .post('/api/auth/register')
    .send({ name: 'Owner', email: 'owner@example.test', password: 'a secure testing password' })
    .expect(201);
  await other
    .post('/api/auth/register')
    .send({ name: 'Other', email: 'other@example.test', password: 'a different secure password' })
    .expect(201);
  await linkDesktop(owner);
  await linkDesktop(other);
  const account = one('SELECT role FROM users WHERE email=?', 'owner@example.test')!;
  assert.equal(
    account.role,
    'member',
    'Public registration must never grant administrator access from an unverified email',
  );
  run('UPDATE users SET role=? WHERE email=?', 'admin', 'owner@example.test');
});
after(async () => {
  db.close();
  assert.ok(mediaDirectory.startsWith(join(tmpdir(), 'runly-test-')));
  await rm(mediaDirectory, { recursive: true, force: true });
});
test('protected APIs require a session', async () => {
  await request(app).get('/api/projects').expect(401);
  await request(app).get('/api/feedback').expect(401);
});
test('project folders preserve private knowledge and move chat history without moving shared files', async () => {
  const create = (name: string) =>
    owner
      .post('/api/projects')
      .send({ name, kind: 'app', icon: 'book', instructions: 'Answer in short paragraphs' })
      .expect(201);
  const source = (await create('Project source')).body;
  const target = (await create('Project destination')).body;
  const list = (id: string, q = '') =>
    owner.get('/api/chats').query({ projectId: id, q }).expect(200);
  assert.equal((await list(source.id)).body.length, 0);
  assert.equal((await owner.get('/api/projects/' + source.id)).body.icon, 'book');
  const root = '/api/projects/' + source.id + '/knowledge';
  await owner
    .post(root)
    .send({ name: 'reference.md', content: 'Project source knowledge' })
    .expect(201);
  await owner.post(root).send({ name: 'reference.md', content: 'Duplicate data' }).expect(409);
  await owner.post(root).send({ name: '../private.md', content: 'bad path' }).expect(400);
  await other.get(root).expect(404);
  await other.post(root).send({ name: 'bad.md', content: 'forbidden' }).expect(404);
  const downloaded = await owner
    .get(root + '/download')
    .query({ name: 'reference.md' })
    .expect(200);
  assert.equal(downloaded.text, 'Project source knowledge');
  await other
    .get(root + '/download')
    .query({ name: 'reference.md' })
    .expect(404);
  const chat = (
    await owner.post('/api/chats').send({ projectId: source.id, name: 'Research' }).expect(201)
  ).body;
  const sibling = (
    await owner.post('/api/chats').send({ projectId: source.id, name: 'Draft' }).expect(201)
  ).body;
  run(
    'INSERT INTO messages(id,project_id,chat_id,role,content,created_at) VALUES(?,?,?,?,?,?)',
    randomUUID(),
    source.id,
    chat.id,
    'assistant',
    'A searchable conversation result',
    Date.now(),
  );
  const jobId = randomUUID();
  run(
    'INSERT INTO jobs(id,project_id,chat_id,user_id,kind,status,prompt,created_at) VALUES(?,?,?,?,?,?,?,?)',
    jobId,
    source.id,
    chat.id,
    chat.owner_id,
    'chat',
    'queued',
    'Run history',
    Date.now(),
  );
  assert.equal((await list(source.id, 'searchable conversation')).body[0].id, chat.id);
  assert.equal((await owner.get('/api/chats/' + sibling.id + '/messages')).body.length, 0);
  await owner
    .patch('/api/chats/' + chat.id)
    .send({ pinned: true, name: 'Research notes' })
    .expect(200);
  assert.equal((await list(source.id)).body[0].id, chat.id);
  const move = '/api/chats/' + chat.id + '/move';
  await other.post(move).send({ projectId: target.id }).expect(404);
  await owner.post(move).send({ projectId: target.id }).expect(409);
  run("UPDATE jobs SET status='completed' WHERE id=?", jobId);
  await owner.post(move).send({ projectId: target.id }).expect(200);
  assert.deepEqual(
    (await list(source.id)).body.map((c: any) => c.id),
    [sibling.id],
  );
  assert.equal((await list(target.id, 'searchable conversation')).body[0].pinned, 1);
  assert.equal((await owner.get('/api/projects/' + target.id + '/knowledge')).body.length, 0);
  await owner
    .delete('/api/projects/' + source.id)
    .send({})
    .expect(200);
  assert.equal(
    (await owner.get('/api/chats/' + chat.id + '/messages')).body[0].content,
    'A searchable conversation result',
  );
  assert.equal((await owner.get('/api/chats/' + chat.id + '/jobs')).body[0].project_id, target.id);
  await owner
    .delete('/api/chats/' + chat.id)
    .send({})
    .expect(200);
  assert.equal((await list(target.id)).body.length, 0);
  await owner
    .delete('/api/projects/' + target.id)
    .send({})
    .expect(200);
});
test('signup and workspace funnel events are deduplicated and contain no signup details', async () => {
  const account = one('SELECT * FROM users WHERE email=?', 'owner@example.test')!;
  await owner.get('/api/config').expect(200);
  await owner.get('/api/config').expect(200);
  const signup = one(
    'SELECT COUNT(*) n FROM product_events WHERE user_id=? AND event=?',
    account.id,
    'signup_completed',
  )!;
  const onboarding = one(
    'SELECT COUNT(*) n FROM product_events WHERE user_id=? AND event=?',
    account.id,
    'workspace_ready',
  )!;
  assert.equal(signup.n, 1);
  assert.equal(onboarding.n, 1);
  const telemetry = all("SELECT properties FROM product_events WHERE event LIKE 'signup_%'")
    .map(({ properties }) => properties)
    .join(',');
  assert.doesNotMatch(telemetry, /owner@example\.test|a secure testing password/);
  const launch = await request(app).get('/api/public/launch-config').expect(200);
  assert.equal(launch.body.welcomeAvailable, false);
  assert.equal(launch.body.LOOPS_API_KEY, undefined);
});
test('feedback entries can be searched and voted on once without disclosing accounts', async () => {
  const created = (
    await owner
      .post('/api/feedback')
      .send({
        category: 'feature',
        title: 'Select files to export',
        description: 'Choose the project files included in an export.',
      })
      .expect(201)
  ).body;
  const path = '/api/feedback/' + created.id;
  assert.equal(created.own, 1);
  assert.equal(created.author_id, undefined);
  const board = (
    await other.get('/api/feedback').query({ category: 'feature', q: 'select files' }).expect(200)
  ).body;
  assert.equal(board.items[0].id, created.id);
  assert.equal(board.items[0].own, 0);
  assert.equal(board.items[0].email, undefined);
  assert.equal(
    (await other.get('/api/feedback').query({ category: 'bug' }).expect(200)).body.items.length,
    0,
  );
  await other.delete(path).send({}).expect(404);
  for (const active of [true, true, false, false]) {
    const vote = (
      await other
        .put(path + '/vote')
        .send({ active })
        .expect(200)
    ).body;
    assert.equal(vote.votes, Number(active));
    assert.equal(vote.voted, Number(active));
  }
  await owner.delete(path).send({}).expect(200);
  await other
    .put(path + '/vote')
    .send({ active: true })
    .expect(404);
});
test('anonymous demo exports match the preview source and use a safe attachment name', async () => {
  const title = 'Piñon & <Ash> "Studio"';
  for (const edition of ['paper', 'ink'] as const) {
    const result = await request(app)
      .get('/api/public/demo/download')
      .query({ title, edition })
      .expect('Content-Disposition', /^attachment; filename="?index\.html"?$/)
      .expect('Content-Type', 'text/html; charset=utf-8')
      .expect('Cache-Control', 'no-store')
      .expect(200);
    assert.equal(result.text, renderDemoPage(title, edition));
    assert.match(result.text, /<h1>Piñon &amp; &lt;Ash&gt; &quot;Studio&quot;<\/h1>/);
  }
  for (const query of [
    { title: '<script>', edition: 'invalid' },
    { title: 'x'.repeat(73), edition: 'ink' },
    { title: '   ', edition: 'paper' },
  ])
    await request(app).get('/api/public/demo/download').query(query).expect(400);
});
test('session cookies are HttpOnly and SameSite', async () => {
  const r = await request(app)
    .post('/api/auth/login')
    .send({ email: 'owner@example.test', password: 'a secure testing password' })
    .expect(200);
  const cookie = r.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
});
test('rejects weak registration and invalid login', async () => {
  await request(app)
    .post('/api/auth/register')
    .send({ name: 'x', email: 'bad@example.test', password: 'short' })
    .expect(400);
  await request(app)
    .post('/api/auth/login')
    .send({ email: 'owner@example.test', password: 'wrong' })
    .expect(401);
});
test('rejects cross-origin mutations and unsafe content types', async () => {
  await owner
    .post('/api/projects')
    .set('Origin', 'https://untrusted.example')
    .send({ name: 'bad', kind: 'app' })
    .expect(403);
  await owner.post('/api/projects').type('form').send({ name: 'bad', kind: 'app' }).expect(415);
});
test('creates an actual template and stores its source', async () => {
  const p = await owner
    .post('/api/projects')
    .send({ name: 'Portfolio', kind: 'app', templateId: 'portfolio' })
    .expect(201);
  projectId = p.body.id;
  const files = await owner.get(`/api/projects/${projectId}/files`).expect(200);
  assert.equal(files.body[0].path, 'index.html');
  assert.match(files.body[0].content, /Objects with intention/);
});
test('another account cannot read or mutate a private project', async () => {
  await other.get('/api/projects/' + projectId).expect(404);
  await other.get(`/api/projects/${projectId}/files`).expect(404);
  await other
    .put(`/api/projects/${projectId}/files`)
    .send({ path: 'attack.txt', content: 'no' })
    .expect(404);
  await other
    .post(`/api/projects/${projectId}/jobs`)
    .send({ kind: 'chat', prompt: 'read private files' })
    .expect(404);
});
test('files persist and unsafe paths are rejected', async () => {
  await owner
    .put(`/api/projects/${projectId}/files`)
    .send({ path: 'src/test.ts', content: 'export const answer = 42;' })
    .expect(200);
  const files = await owner.get(`/api/projects/${projectId}/files`).expect(200);
  assert.equal(
    files.body.find((f: any) => f.path === 'src/test.ts').content,
    'export const answer = 42;',
  );
  for (const path of ['../secret', '.env', '/etc/passwd', 'C:\\file', 'src/../../file', 'x\u0000'])
    assert.throws(() => safePath(path));
});
test('missing provider fails before credits or jobs change', async () => {
  const before = await owner.get('/api/usage');
  await owner
    .post(`/api/projects/${projectId}/jobs`)
    .send({ kind: 'chat', prompt: 'Hello' })
    .expect(503);
  const after = await owner.get('/api/usage');
  assert.equal(after.body.balance, before.body.balance);
  const jobs = await owner.get(`/api/projects/${projectId}/jobs`);
  assert.equal(jobs.body.length, 0);
});
test('viewer permissions prevent writes; editors can save; revocation takes effect', async () => {
  await owner
    .post(`/api/projects/${projectId}/members`)
    .send({ email: 'other@example.test', role: 'viewer' })
    .expect(200);
  await other.get(`/api/projects/${projectId}/files`).expect(200);
  await other.put(`/api/projects/${projectId}/files`).send({ path: 'x', content: 'x' }).expect(403);
  await owner
    .post(`/api/projects/${projectId}/members`)
    .send({ email: 'other@example.test', role: 'editor' })
    .expect(200);
  await other
    .put(`/api/projects/${projectId}/files`)
    .send({ path: 'shared.md', content: 'Shared work' })
    .expect(200);
  await other.delete(`/api/projects/${projectId}`).send({}).expect(403);
  const user = one('SELECT id FROM users WHERE email=?', 'other@example.test')!;
  await owner.delete(`/api/projects/${projectId}/members/${user.id}`).send({}).expect(200);
  await other.get(`/api/projects/${projectId}`).expect(404);
});
test('credit reservations are atomic and queued refunds are idempotent', () => {
  process.env.OPENAI_API_KEY = 'test-only-not-a-real-key';
  process.env.RUNLY_OPENAI_BILLING_VERIFIED='true';
  run("UPDATE users SET plan='starter' WHERE email='owner@example.test'");
  const user = one('SELECT * FROM users WHERE email=?', 'owner@example.test')!;
  const before = user.credits;
  const job = enqueue(user, projectId, 'chat', 'test', { model: 'balanced' });
  assert.equal(one('SELECT credits FROM users WHERE id=?', user.id)!.credits, before - 10);
  assert.throws(
    () => enqueue(user, projectId, 'chat', 'duplicate', { model: 'balanced' }),
    /active run/,
  );
  cancelJob(job);
  cancelJob(job);
  assert.equal(one('SELECT credits FROM users WHERE id=?', user.id)!.credits, before);
  run('UPDATE users SET credits=0 WHERE id=?', user.id);
  assert.throws(
    () => enqueue(user, projectId, 'chat', 'no balance', { model: 'balanced' }),
    /exceeds your available allowance/,
  );
  run('UPDATE users SET credits=? WHERE id=?', before, user.id);
  delete process.env.OPENAI_API_KEY;
});
test('only administrators can grant credits', async () => {
  const user = one('SELECT id FROM users WHERE email=?', 'other@example.test')!;
  await other
    .post('/api/admin/credits')
    .send({ userId: user.id, amount: 50, reason: 'test' })
    .expect(403);
  await owner
    .post('/api/admin/credits')
    .send({ userId: user.id, amount: 50, reason: 'Testing allowance' })
    .expect(200);
  assert.equal(one('SELECT credits FROM users WHERE id=?', user.id)!.credits, 250);
  await owner
    .post('/api/admin/credits')
    .send({ userId: user.id, amount: -50, reason: 'test' })
    .expect(400);
});
test('billing webhook rejects unsigned payloads without side effects', async () => {
  await request(app).post('/api/billing/webhook').send({ type: 'invoice.paid' }).expect(503);
});
test('password changes revoke previous sessions', async () => {
  const old = request.agent(app);
  await old
    .post('/api/auth/login')
    .send({ email: 'other@example.test', password: 'a different secure password' })
    .expect(200);
  await other
    .post('/api/me/password')
    .send({ current: 'a different secure password', password: 'replacement secure password' })
    .expect(200);
  await old.get('/api/me').expect(401);
  await other.get('/api/me').expect(200);
  await linkDesktop(other);
});
test('archive and restore preserve project files', async () => {
  await owner
    .patch('/api/projects/' + projectId)
    .send({ archived: true })
    .expect(200);
  assert.equal((await owner.get('/api/projects')).body.length, 0);
  assert.equal((await owner.get('/api/projects?archived=true')).body.length, 1);
  await owner
    .patch('/api/projects/' + projectId)
    .send({ archived: false })
    .expect(200);
  assert.ok((await owner.get(`/api/projects/${projectId}/files`)).body.length > 0);
});
test('HTML preview is authorized and remains sandboxed even when opened directly', async () => {
  await owner.get('/api/projects/' + projectId + '/preview').expect(404);
  const chat = (await owner.get('/api/chats?projectId=' + projectId)).body.find(
    (c: any) => c.name === 'Portfolio',
  );
  const response = await owner.get('/api/chats/' + chat.id + '/preview').expect(200);
  assert.match(response.headers['content-security-policy'], /sandbox allow-scripts/);
  assert.match(response.headers['content-security-policy'], /connect-src 'none'/);
  assert.doesNotMatch(response.headers['content-security-policy'], /allow-same-origin/);
  await other.get('/api/chats/' + chat.id + '/preview').expect(404);
  const base = '/api/chats/' + chat.id;
  await owner
    .put(base + '/files')
    .send({ path: 'about.html', content: '<h1>Team</h1>' })
    .expect(200);
  const selected = await owner.get(base + '/preview?path=about.html').expect(200);
  assert.equal(selected.text, '<h1>Team</h1>');
  assert.equal(
    selected.headers['content-security-policy'],
    response.headers['content-security-policy'],
  );
  await other.get(base + '/preview?path=about.html').expect(404);
  await owner.get(base + '/preview?path=missing.html').expect(404);
  await owner.get(base + '/preview?path=notes.txt').expect(400);
});
test('PNG reference upload is private and rejects other file formats', async () => {
  await owner
    .post(`/api/projects/${projectId}/reference`)
    .send({ name: 'invalid.png', base64: Buffer.from('not a png').toString('base64') })
    .expect(400);
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=';
  const result = await owner
    .post(`/api/projects/${projectId}/reference`)
    .send({ name: 'reference.png', base64: png })
    .expect(201);
  await owner.get('/api/media/' + result.body.id).expect(200);
  await other.get('/api/media/' + result.body.id).expect(404);
  const job = one('SELECT result FROM jobs WHERE id=?', result.body.id)!;
  assert.equal(JSON.parse(job.result).source, 'upload');
});
test('daily generation cap prevents reservations without taking credits', () => {
  process.env.OPENAI_API_KEY = 'test-only';
  process.env.RUNLY_OPENAI_BILLING_VERIFIED='true';
  run("UPDATE users SET plan='starter' WHERE email='owner@example.test'");
  process.env.DAILY_CREDIT_LIMIT = '1';
  const user = one('SELECT * FROM users WHERE email=?', 'owner@example.test')!;
  assert.throws(
    () => enqueue(user, projectId, 'chat', 'test', { model: 'balanced' }),
    /daily generation limit/,
  );
  assert.equal(one('SELECT credits FROM users WHERE id=?', user.id)!.credits, user.credits);
  delete process.env.OPENAI_API_KEY;
  delete process.env.DAILY_CREDIT_LIMIT;
});
test('monthly, quarterly and annual USD totals are exact', async () => {
  assert.deepEqual(
    subscriptions.map((p) => intervals.map((i) => rate(p.dollars, i).total)),
    [
      [2000, 5400, 19200],
      [8000, 21600, 76800],
      [12000, 32400, 115200],
    ],
  );
  await owner
    .post('/api/billing/checkout')
    .send({ plan: 'starter', interval: 'unknown' })
    .expect(400);
});
test('publication snapshots stay private, enforce membership and expire on a project move', async () => {
  const create = async (name: string) =>
    (await owner.post('/api/projects').send({ name, kind: 'app' }).expect(201)).body;
  const source = await create('Publication test'),
    target = await create('Destination');
  const chat = (
    await owner.post('/api/chats').send({ projectId: source.id, name: 'Publish' }).expect(201)
  ).body;
  const root = '/api/chats/' + chat.id;
  const endpoint = root + '/publication';
  const save = (content: string) =>
    owner
      .put(root + '/files')
      .send({ path: 'index.html', content })
      .expect(200);
  await save('<h1>First</h1>');
  await owner.put(endpoint).send({ path: 'config.txt' }).expect(400);
  await owner.put(endpoint).send({ path: 'missing.html' }).expect(404);
  const release = (await owner.put(endpoint).send({ path: 'index.html' }).expect(200)).body;
  const url = '/api/published/' + release.id;
  await save('<h1>Second</h1>');
  await request(app).get(url).expect(401);
  await other.get(url).expect(404);
  await other.get(endpoint).expect(404);
  await other.get(root + '/snapshot').expect(404);
  const snapshot = (await owner.get(root + '/snapshot').expect(200)).body;
  assert.equal(snapshot.chat.id, chat.id);
  assert.equal(snapshot.files[0].content, '<h1>Second</h1>');
  const members = '/api/projects/' + source.id + '/members';
  await owner.post(members).send({ email: 'other@example.test', role: 'viewer' }).expect(200);
  await other
    .get(url)
    .expect('Content-Security-Policy', /sandbox/)
    .expect(200, '<h1>First</h1>');
  await other.put(endpoint).send({ path: 'index.html' }).expect(403);
  await owner.post(members).send({ email: 'other@example.test', role: 'editor' }).expect(200);
  await other.delete(endpoint).expect(403);
  await other.put(endpoint).send({ path: 'index.html' }).expect(403);
  assert.equal((await owner.get(endpoint)).body.views, 1);
  await owner.put(endpoint).send({ path: 'index.html' }).expect(200);
  assert.equal((await owner.get(endpoint)).body.views, 0);
  await owner.get(url).expect(200, '<h1>Second</h1>');
  await owner
    .delete(members + '/' + one('SELECT id FROM users WHERE email=?', 'other@example.test')!.id)
    .expect(200);
  await other.get(url).expect(404);
  await owner
    .post(root + '/move')
    .send({ projectId: target.id })
    .expect(200);
  await owner.get(url).expect(404);
  for (const p of [source, target]) await owner.delete('/api/projects/' + p.id).expect(200);
});
test('signed Stripe invoice is applied once and cancellation removes premium access', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_not_a_real_key';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_only';
  process.env.STRIPE_STUDIO_PRICE_ID = 'price_studio';
  const user = one('SELECT * FROM users WHERE email=?', 'owner@example.test')!;
  run('UPDATE users SET stripe_customer=? WHERE id=?', 'cus_test', user.id);
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const send = async (body: unknown) => {
    const payload = JSON.stringify(body);
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });
    return request(app)
      .post('/api/billing/webhook')
      .set('content-type', 'application/json')
      .set('stripe-signature', signature)
      .send(payload);
  };
  const invoice = {
    id: 'evt_paid',
    type: 'invoice.paid',
    data: {
      object: {
        id: 'in_test',
        customer: 'cus_test',
        amount_paid: 6000,
        lines: { data: [{ pricing: { price_details: { price: 'price_studio' } } }] },
      },
    },
  };
  assert.equal((await send(invoice)).status, 200);
  assert.equal((await send(invoice)).status, 200);
  assert.equal(one('SELECT credits FROM users WHERE id=?', user.id)!.credits, user.credits + 5000);
  assert.equal(one('SELECT plan FROM users WHERE id=?', user.id)!.plan, 'studio');
  await request(app).post('/api/billing/webhook').send(invoice).expect(400);
  for (const [plan, amount] of [
    ['starter', 3000],
    ['pro', 10000],
  ] as const) {
    const key = 'STRIPE_' + plan.toUpperCase() + '_PRICE_ID';
    process.env[key] = 'price_' + plan;
    const paid = structuredClone(invoice);
    paid.id += '_' + plan;
    paid.data.object.id += '_' + plan;
    paid.data.object.amount_paid = amount;
    paid.data.object.lines.data[0].pricing.price_details.price = 'price_' + plan;
    assert.equal((await send(paid)).status, 200);
    assert.equal(one('SELECT plan FROM users WHERE id=?', user.id)!.plan, plan);
    delete process.env[key];
  }
  for (const [cycle, , amount] of [
    ['QUARTERLY', 3, 16200],
    ['ANNUAL', 12, 57600],
  ] as const) {
    const key = 'STRIPE_STUDIO_' + cycle + '_PRICE_ID';
    process.env[key] = 'price_' + cycle;
    const prior = user.credits;
    const paid = structuredClone(invoice);
    paid.id += cycle;
    paid.data.object.id += cycle;
    paid.data.object.amount_paid = amount;
    paid.data.object.lines.data[0].pricing.price_details.price = 'price_' + cycle;
    assert.equal((await send(paid)).status, 200);
    paid.id += '_retry';
    assert.equal((await send(paid)).status, 200);
    assert.equal(one('SELECT credits FROM users WHERE id=?', user.id)!.credits, prior + 5000);
    delete process.env[key];
  }
  assert.equal(
    (
      await send({
        id: 'evt_deleted',
        type: 'customer.subscription.deleted',
        data: { object: { customer: 'cus_test' } },
      })
    ).status,
    200,
  );
  assert.equal(one('SELECT plan FROM users WHERE id=?', user.id)!.plan, 'free');
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_STUDIO_PRICE_ID;
});
test('visitors can inspect session status and centralized credit costs without signing in', async () => {
  const session = await request(app).get('/api/session').expect(200);
  assert.equal(session.body.user, null);
  assert.match(session.headers['cache-control'], /no-store/);
  const account = await owner.get('/api/session').expect(200);
  assert.equal(account.body.user.email, 'owner@example.test');
  assert.equal(account.body.user.password, undefined);
  const config = await request(app).get('/api/public/config').expect(200);
  assert.equal(config.body.operationCredits.agent, 120);
  assert.equal(config.body.providers, undefined);
});
test('landing prompt handoff requires authentication and preserves the exact brief on setup failure', async () => {
  const body = {
    requestId: randomUUID(),
    prompt:
      'Build a booking portal for my studio.\nInclude workshop capacity and cancellation rules.',
    kind: 'app',
  };
  await request(app).post('/api/projects/start').send(body).expect(401);
  const before = await owner.get('/api/usage');
  const first = await owner.post('/api/projects/start').send(body).expect(201);
  assert.equal(first.body.project.description, body.prompt);
  assert.match(first.body.runError, /AI model is unavailable/);
  assert.equal(first.body.jobId, null);
  const retry = await owner.post('/api/projects/start').send(body).expect(200);
  assert.equal(retry.body.project.id, first.body.project.id);
  await owner
    .post('/api/projects/start')
    .send({ ...body, prompt: 'A different brief' })
    .expect(409);
  const after = await owner.get('/api/usage');
  assert.equal(after.body.balance, before.body.balance);
  await other.get('/api/projects/' + first.body.project.id).expect(404);
  await owner
    .post('/api/projects/start')
    .send({ ...body, requestId: randomUUID(), prompt: ' ' })
    .expect(400);
});
test('authenticated landing handoff queues one real run and charges once across retries', async () => {
  process.env.OPENAI_API_KEY = 'test-only';
  process.env.RUNLY_OPENAI_BILLING_VERIFIED='true';
  run("UPDATE users SET plan='starter' WHERE email='owner@example.test'");
  try {
    const body = {
      requestId: randomUUID(),
      prompt: 'Create a CSV validation script with tests',
      kind: 'automation',
    };
    const before = (await owner.get('/api/usage')).body.balance;
    const first = await owner.post('/api/projects/start').send(body).expect(201);
    assert.ok(first.body.jobId);
    assert.equal(first.body.project.kind, 'automation');
    assert.equal(first.body.runError, null);
    const retry = await owner.post('/api/projects/start').send(body).expect(200);
    assert.equal(retry.body.jobId, first.body.jobId);
    assert.equal((await owner.get('/api/usage')).body.balance, before - 120);
    const jobs = await owner.get('/api/projects/' + first.body.project.id + '/jobs');
    assert.equal(jobs.body.length, 1);
    assert.equal(jobs.body[0].prompt, body.prompt);
    cancelJob(one('SELECT * FROM jobs WHERE id=?', first.body.jobId));
  } finally {
    delete process.env.OPENAI_API_KEY;
  }
});
