import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
process.env.DATABASE_PATH = ':memory:';
process.env.LOCAL_MODE = 'false';
process.env.AUTH_BACKEND = 'supabase';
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
  if (url.endsWith('/logout?scope=local')) {
    revoked = true;
    return new Response(null, { status: 204 });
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
