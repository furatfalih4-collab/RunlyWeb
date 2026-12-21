import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { linkDesktop } from './linkDesktop.js';
import { randomBytes } from 'node:crypto';
process.env.WAITLIST_ENABLED = 'false';
process.env.DATABASE_PATH = ':memory:';
process.env.LOCAL_MODE = 'false';
process.env.AUTH_BACKEND = 'supabase';
process.env.APP_ORIGIN = 'http://127.0.0.1:4182';
process.env.SUPABASE_URL = 'https://identity.example.test';
process.env.SUPABASE_ANON_KEY = 'test-public-key';
process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
const original = globalThis.fetch;
const remote = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'retained@example.test',
  email_confirmed_at: '2026-12-01T00:00:00Z',
  aud: 'authenticated',
  role: 'authenticated',
  created_at: '2026-12-01T00:00:00Z',
  app_metadata: {},
  user_metadata: { name: 'Verified member', role: 'admin' },
};
let failure: string | undefined;
let resendRequests = 0;
let autoConfirm = false;
let revoked = false;
let verified = true,
  verificationCalls = 0;
const token = [
  Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
  Buffer.from(
    JSON.stringify({ sub: remote.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString('base64url'),
  'signature',
].join('.');
globalThis.fetch = (async (input: any) => {
  const url = String(input);
  if (url.endsWith('/settings'))
    return Response.json({
      mailer_autoconfirm: autoConfirm,
      external: { google: true, apple: false, github: true },
    });
  if (url.endsWith('/logout?scope=local')) {
    revoked = true;
    return new Response(null, { status: 204 });
  }
  if (url.includes('/signup'))
    return Response.json({ ...remote, identities: [{ provider: 'email' }] });
  if (url.includes('/resend')) {
    resendRequests++;
    return Response.json({});
  }
  if (url.includes('/token') && failure) {
    return Response.json(
      { error_code: failure, msg: 'provider detail' },
      {
        status: failure === 'over_request_rate_limit' ? 429 : 400,
        headers: { 'X-Supabase-Api-Version': '2024-01-01' },
      },
    );
  }
  if (url.includes('/token'))
    return Response.json({
      access_token: token,
      refresh_token: 'private-refresh-token',
      expires_in: 3600,
      token_type: 'bearer',
      user: remote,
    });
  if (url.endsWith('/user')) {
    verificationCalls++;
    return verified
      ? Response.json(remote)
      : Response.json({ msg: 'Invalid JWT' }, { status: 401 });
  }
  throw new Error('Unexpected external request');
}) as typeof fetch;
const { hashPassword } = await import('../server/auth.js');
const key = randomBytes(20).toString('hex');
process.env.RUNLY_ADMIN_KEY_HASH = await hashPassword(key);
const { app } = await import('../server/app.js');
const { run, one, db } = await import('../server/db.js');
after(() => {
  globalThis.fetch = original;
  db.close();
});
test('Supabase identity is verified server-side, preserves existing data and never trusts metadata for admin roles', async () => {
  run(
    'INSERT INTO users(id,email,name,role,credits,created_at) VALUES(?,?,?,?,?,?)',
    'existing-local',
    remote.email,
    'Original account',
    'member',
    250,
    Date.now(),
  );
  run(
    'INSERT INTO projects(id,owner_id,name,kind,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    'existing-project',
    'existing-local',
    'Retained work',
    'app',
    1,
    2,
  );
  const agent = request.agent(app);
  const login = await agent
    .post('/api/auth/login')
    .send({ email: remote.email, password: 'identity password' })
    .expect(200);
  assert.equal(login.body.id, 'existing-local');
  assert.equal(login.body.role, 'member');
  assert.equal(login.body.credits, 250);
  assert.equal(login.body.access_token, undefined);
  assert.equal(
    one('SELECT auth_subject FROM users WHERE id=?', 'existing-local')!.auth_subject,
    remote.id,
  );
  assert.ok(verificationCalls > 0);
  await linkDesktop(agent);
  assert.equal((await agent.get('/api/projects').expect(200)).body[0].id, 'existing-project');
  const stored = one('SELECT encrypted_tokens FROM auth_tokens')!;
  assert.ok(!stored.encrypted_tokens.includes('private-refresh-token'));
  await agent.get('/api/admin/operations').expect(403);
  verified = false;
  await agent.get('/api/projects').expect(401);
  assert.equal((await agent.get('/api/session')).body.user, null);
});

test('logout revokes only the current Supabase session and removes encrypted tokens', async () => {
  verified = true;
  const agent = request.agent(app);
  await agent
    .post('/api/auth/login')
    .send({ email: remote.email, password: 'identity password' })
    .expect(200);
  await agent.post('/api/auth/logout').send({}).expect(200);
  assert.equal(revoked, true);
  assert.equal(one('SELECT * FROM auth_tokens'), undefined);
  await agent.get('/api/chats').expect(401);
});

test('waitlist accepts only verified identities and ignores role metadata', async () => {
  process.env.WAITLIST_ENABLED = 'true';
  const agent = request.agent(app);
  const login = () =>
    agent.post('/api/auth/login').send({ email: remote.email, password: 'identity password' });
  verified = false;
  await login().expect(401);
  assert.equal(one('SELECT * FROM waitlist'), undefined);
  verified = true;
  await login().expect(200);
  assert.equal((await agent.get('/api/session')).body.waiting, true);
  assert.equal((await agent.get('/api/waitlist').expect(200)).body.position, 1);
  await agent.get('/api/projects').expect(403);
  await agent.post('/api/admin/waitlist/release').send({ open: true }).expect(403);
});

test('social auth binds PKCE to the browser, records agreement and keeps the member queued', async () => {
  process.env.APP_ORIGIN = 'https://runly.example.test';
  const agent = request.agent(app);
  const path = '/api/auth/social';
  const acceptedPolicies = '2026-12-12';
  assert.deepEqual((await agent.get(path).expect(200)).body.providers, ['google', 'github']);
  await agent.post(path).send({ provider: 'google' }).expect(400);
  await agent.post(path).send({ provider: 'apple', acceptedPolicies }).expect(503);
  const start = await agent.post(path).send({ provider: 'google', acceptedPolicies }).expect(200);
  const url = new URL(start.body.url);
  assert.equal(url.searchParams.get('provider'), 'google');
  assert.ok(url.searchParams.has('code_challenge'));
  assert.ok(
    url.searchParams.get('redirect_to')?.startsWith(process.env.APP_ORIGIN + path + '/callback'),
  );
  const callback = path + '/callback?code=test-code';
  await request(app).get(callback).expect(303).expect('Location', '/login?signin=retry');
  await agent.get(callback).expect(303).expect('Location', '/');
  assert.equal((await agent.get('/api/session')).body.waiting, true);
  assert.equal(
    one("SELECT method FROM policy_acceptances WHERE user_id='existing-local'")?.method,
    'google',
  );
  await agent.get(callback).expect(303).expect('Location', '/login?signin=retry');
});

test('closed beta requires verified signup and only grants a configured, confirmed subject admin access', async () => {
  process.env.WAITLIST_ENABLED = 'true';
  process.env.RUNLY_ADMIN_EMAILS = 'other@example.test, ' + remote.email.toUpperCase();
  verified = true;
  const agent = request.agent(app);
  const signup = () =>
    agent.post('/api/auth/register').send({
      name: 'New',
      email: 'new@example.test',
      password: 'verified password',
      acceptedPolicies: '2026-12-12',
    });
  autoConfirm = true;
  await signup().expect(503);
  autoConfirm = false;
  assert.equal((await signup().expect(201)).body.verificationRequired, true);
  assert.equal((await agent.get('/api/session')).body.user, null);
  const login = () =>
    agent.post('/api/auth/login').send({ email: remote.email, password: 'identity password' });
  await login().expect(403);
  Object.assign(remote, { confirmation_sent_at: remote.created_at });
  assert.equal((await login().expect(200)).body.role, 'member');
  const endpoint = '/api/waitlist/admin-access';
  assert.equal((await agent.get('/api/session')).body.queue.adminAccess, true);
  await agent.get('/api/admin/operations').expect(403);
  await agent.post(endpoint).send({ code: 'wrong' }).expect(403);
  await agent.post(endpoint).send({ code: key }).expect(200);
  const second = request.agent(app);
  await second
    .post('/api/auth/login')
    .send({ email: remote.email, password: 'identity password' })
    .expect(200);
  await second.get('/api/admin/operations').expect(403);
  assert.equal((await agent.get('/api/session')).body.waiting, false);
  await agent.get('/api/admin/waitlist/requests').expect(200);
  delete process.env.RUNLY_ADMIN_EMAILS;
  await agent.get('/api/admin/waitlist/requests').expect(401);
  assert.equal((await login().expect(200)).body.role, 'member');
  await agent.get('/api/projects').expect(403);
  await agent.post('/api/waitlist/admin-access').send({ code: key }).expect(403);
});

test('an already verified Supabase owner can sign in directly while the queue is closed', async () => {
  const email = 'new-owner@example.test';
  Object.assign(remote, {
    email,
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    confirmation_sent_at: remote.created_at,
  });
  process.env.RUNLY_ADMIN_EMAILS = email;
  const owner = request.agent(app);
  await owner.post('/api/auth/login').send({ email, password: 'owner password' }).expect(200);
  const { body } = await owner.get('/api/session').expect(200);
  assert.equal(body.waiting, true);
  assert.equal(body.user.role, 'member');
  await owner.post('/api/waitlist/admin-access').send({ code: key }).expect(200);
  assert.equal((await owner.get('/api/session')).body.user.role, 'admin');
  await owner.get('/api/admin/waitlist/requests').expect(200);
  remote.email = 'changed@example.test';
  await owner.get('/api/admin/waitlist/requests').expect(401);
  delete process.env.RUNLY_ADMIN_EMAILS;
});
test('credentials, unverified email and throttling produce distinct responses without starting a session', async () => {
  const agent = request.agent(app);
  const login = () =>
    agent.post('/api/auth/login').send({ email: ' test@example.test ', password: 'test password' });
  try {
    failure = 'invalid_credentials';
    const bad = await login().expect(401);
    assert.match(bad.body.error, /don’t match/);
    failure = 'email_not_confirmed';
    const pending = await login().expect(202);
    assert.equal(pending.body.verificationRequired, true);
    assert.equal((await agent.get('/api/session')).body.user, null);
    assert.equal(resendRequests, 0);
    await agent.post('/api/auth/resend').send({ token: 'bad' }).expect(400);
    await agent.post('/api/auth/resend').send({ token: pending.body.resendToken }).expect(200);
    assert.equal(resendRequests, 1);
    failure = 'over_request_rate_limit';
    await login().expect(429);
  } finally {
    failure = undefined;
  }
});

test('a stored admin role follows only its verified Supabase identity across fresh sign-ins', async () => {
  verified = true;
  failure = undefined;
  revoked = false;
  const email = 'admin-role@example.test';
  Object.assign(remote, {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    email,
    email_confirmed_at: remote.created_at,
  });
  run(
    'INSERT INTO users(id,email,name,role,auth_subject,created_at) VALUES(?,?,?,?,?,?)',
    'hosted-admin',
    email,
    'Owner',
    'admin',
    remote.id,
    Date.now(),
  );
  for (let i = 0; i < 2; i++) {
    const { supabaseLogin } = await import('../server/supabase.js');
    let cookie = '';
    const res = {
      cookie: (name: string, value: string) => {
        cookie = name + '=' + value;
      },
    } as unknown as import('express').Response;
    await supabaseLogin(res, email, 'test password');
    assert.ok(cookie);
    assert.equal(
      (await request(app).get('/api/session').set('Cookie', cookie)).body.user.role,
      'admin',
    );
    await request(app).get('/api/admin/operations').set('Cookie', cookie).expect(200);
    if (i === 1) {
      remote.email = 'different@example.test';
      await request(app).get('/api/admin').set('Cookie', cookie).expect(401);
    }
  }
});
