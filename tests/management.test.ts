import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { linkDesktop } from './linkDesktop.js';
import { randomBytes } from 'node:crypto';
process.env.WAITLIST_ENABLED = 'false';
Object.assign(process.env, {
  DATABASE_PATH: ':memory:',
  AUTH_BACKEND: 'local',
  LOCAL_MODE: 'false',
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  INITIAL_CREDITS: '250',
});
delete process.env.OPENAI_API_KEY;
const { app } = await import('../server/app.js');
const { run, db, one } = await import('../server/db.js');
const { credential, policy } = await import('../server/policy.js');
const admin = request.agent(app),
  member = request.agent(app),
  route = '/api/admin/management';
const identity = {
  name: 'Reader',
  email: 'reader@example.test',
  password: 'long-enough-test-password',
};
let uid: string, projectId: string, chatId: string;
const change = (body: object) => admin.post(route).send(body);
before(async () => {
  const a = (
    await admin
      .post('/api/auth/register')
      .send({ ...identity, email: 'owner@example.test' })
      .expect(201)
  ).body;
  run("UPDATE users SET role='admin' WHERE id=?", a.id);
  uid = (await member.post('/api/auth/register').send(identity).expect(201)).body.id;
  await linkDesktop(admin);
  await linkDesktop(member);
  projectId = (await member.post('/api/projects').send({ name: 'Design', kind: 'app' })).body.id;
  chatId = (await member.post('/api/chats').send({ projectId })).body.id;
});
after(() => db.close());
test('administration is server restricted and cannot mint local sessions outside local mode', async () => {
  await member.get(route).expect(403);
  await member.post(route).send({ action: 'revoke', id: uid }).expect(403);
  await member.post('/api/auth/local').send({}).expect(404);
  await member.get('/api/admin/subscription/' + uid).expect(403);
  await admin.get('/api/admin/subscription/' + uid).expect(409);
  await change({ action: 'account', id: uid, role: 'admin', suspended: false, limit: 0 }).expect(
    400,
  );
});
test('preview and source stay bound to their chat, including after moving it', async () => {
  const c = '/api/chats/' + chatId,
    other = (await member.post('/api/chats').send({ projectId })).body.id;
  await member
    .put(c + '/files')
    .send({ path: 'index.html', content: '<h1>Chat only</h1>' })
    .expect(200);
  await member.get('/api/projects/' + projectId + '/preview').expect(404);
  await member
    .post('/api/projects/' + projectId + '/jobs')
    .send({ kind: 'agent', prompt: 'build' })
    .expect(409);
  await member.get('/api/chats/' + other + '/preview').expect(404);
  assert.deepEqual((await member.get('/api/chats/' + other + '/files')).body, []);
  await admin.get(c + '/files').expect(404);
  const destination = (await member.post('/api/projects').send({ kind: 'app', name: 'Moved' })).body
    .id;
  await member
    .post(c + '/move')
    .send({ projectId: destination })
    .expect(200);
  await member.get(c + '/preview').expect(200, /<h1>Chat only/);
  for (const archived of [true, false]) {
    await change({ action: 'archive', kind: 'chat', id: chatId, archived }).expect(200);
    assert.equal((await member.get(c)).body.archived, Number(archived));
  }
});
test('deployment settings alone control credentials, selection and routing', async () => {
  const secret = randomBytes(20).toString('hex');
  const original = process.env.OPENAI_API_KEY;
  const { selectModel } = await import('../server/registry.js');
  try {
    process.env.OPENAI_API_KEY = secret;
    process.env.RUNLY_OPENAI_BILLING_VERIFIED = 'true';
    run("UPDATE users SET plan='starter' WHERE id=?", uid);
    process.env.RUNLY_CHAT_MODEL = 'balanced';
    for (const action of [
      { action: 'credential', provider: 'openai', secret },
      { action: 'credential', provider: 'openai', secret: null },
      { action: 'route', kind: 'chat', id: 'quick' },
      { action: 'model', id: 'balanced', enabled: false },
    ])
      await change(action).expect(400);
    assert.equal(credential('OPENAI_API_KEY'), secret);
    assert.equal(selectModel('auto', 'chat', 'starter').id, 'sol');
    const settings = await admin.get(route).expect(200);
    for (const field of ['preferred', 'vault', 'models', 'providers'])
      assert.equal(settings.body[field], undefined);
    for (const response of [
      settings,
      await member.get('/api/config'),
      await admin.get('/api/admin'),
    ])
      assert.ok(!response.text.includes(secret));
    process.env.RUNLY_DISABLED_MODELS = 'sol';
    assert.equal(selectModel('auto', 'chat', 'starter').id, 'luna');
    assert.throws(() => selectModel('sol', 'chat', 'starter'), { status: 503 });
    await change({ action: 'account', id: uid, suspended: false, limit: 0 }).expect(200);
    await member
      .post('/api/chats/' + chatId + '/jobs')
      .send({ kind: 'chat', prompt: 'test', config: { model: 'quick' } })
      .expect(429);
    assert.equal(one('SELECT credits FROM users WHERE id=?', uid)!.credits, 250);
  } finally {
    if (original === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = original;
    delete process.env.RUNLY_CHAT_MODEL;
    delete process.env.RUNLY_DISABLED_MODELS;
  }
});
test('flags, registration and maintenance gate member actions while retaining admin recovery', async () => {
  const saved = policy();
  await change({
    action: 'system',
    policy: {
      ...saved,
      builds: false,
      media: false,
      registration: false,
      announcement: 'Maintenance soon',
    },
  }).expect(200);
  await member.post('/api/auth/register').send(identity).expect(403);
  for (const kind of ['agent', 'image'])
    await member
      .post('/api/chats/' + chatId + '/jobs')
      .send({ kind, prompt: 'test' })
      .expect(403);
  assert.equal((await member.get('/api/config')).body.announcement, 'Maintenance soon');
  await change({ action: 'system', policy: { ...saved, maintenance: true } }).expect(200);
  await member.get('/api/chats').expect(503);
  await admin.get(route).expect(200);
  await change({ action: 'system', policy: saved }).expect(200);
  await member.get('/api/chats').expect(200);
});
test('suspension and revocation void old sessions, restoration requires a fresh login', async () => {
  const login = () => member.post('/api/auth/login').send(identity);
  for (const suspended of [true, false]) {
    await change({ action: 'account', id: uid, suspended, limit: null }).expect(200);
    await member.get('/api/projects').expect(401);
    await login().expect(suspended ? 403 : 200);
  }
  await change({ action: 'revoke', id: uid }).expect(200);
  await member.get('/api/projects').expect(401);
  await login().expect(200);
  await member.post('/api/auth/logout').send({}).expect(200);
  assert.equal((await member.get('/api/session')).body.user, null);
});

test('Stripe renewal controls cover both Max and legacy Studio prices and record confirmations', async (t) => {
  const { stripeClient } = await import('../server/billing.js');
  process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder';
  process.env.STRIPE_RUNLY_MAX_PRICE_ID = 'price_test';
  process.env.STRIPE_STUDIO_PRICE_ID = 'price_legacy';
  run("UPDATE users SET stripe_customer='cus_test', plan='studio' WHERE id=?", uid);
  const prototype = Object.getPrototypeOf(stripeClient().subscriptions);
  let cancelled = false;
  t.mock.method(
    prototype,
    'list',
    async ({ customer, price }: { customer: string; price: string }) => {
      assert.equal(customer, 'cus_test');
      if (price === (cancelled ? 'price_test' : 'price_legacy')) return { data: [] };
      assert.equal(price, cancelled ? 'price_legacy' : 'price_test');
      return { data: [{ id: 'sub_test', cancel_at_period_end: cancelled, status: 'active' }] };
    },
  );
  t.mock.method(prototype, 'update', async (id: string, b: { cancel_at_period_end: boolean }) => {
    assert.equal(id, 'sub_test');
    cancelled = b.cancel_at_period_end;
    return { cancel_at_period_end: cancelled };
  });
  const path = '/api/admin/subscription/' + uid;
  for (const cancel of [true, false]) {
    await admin.post(path).send({ cancel }).expect(200);
    assert.equal((await admin.get(path)).body.cancelling, cancel);
    await admin.post(path).send({ cancel }).expect(409);
  }
  assert.equal(
    one("SELECT count(*) n FROM audit WHERE action LIKE 'admin.billing.%.confirmed'")!.n,
    2,
  );
});
