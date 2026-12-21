import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { linkDesktop } from './linkDesktop.js';
import { randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  WAITLIST_ENABLED: 'true',
  DATABASE_PATH: ':memory:',
  AUTH_BACKEND: 'local',
  LOCAL_MODE: 'false',
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
});
const { app } = await import('../server/app.js');
const { db, run, one } = await import('../server/db.js');
after(() => db.close());
import { policyVersion } from '../shared/access.js';
const password = 'test-only-password';
const account = (name: string) => ({
  acceptedPolicies: policyVersion,
  name,
  email: name.toLowerCase() + '@example.test',
  password,
});
test('stable positions, private roster, restricted workspace, audited beta transitions and support', async () => {
  const first = request.agent(app),
    second = request.agent(app),
    admin = request.agent(app);
  await request(app).get('/api/waitlist').expect(401);
  await request(app).post('/api/waitlist/name').send({ name: 'Guest' }).expect(401);
  process.env.RUNLY_HELP_EMAILS = 'support@example.test,not-an-email';
  assert.deepEqual((await request(app).get('/api/public/help')).body.emails, [
    'support@example.test',
  ]);
  delete process.env.RUNLY_HELP_EMAILS;
  assert.deepEqual((await request(app).get('/api/public/help')).body.emails, []);
  await request(app).get('/api/public/demo/download').expect(403);
  await request(app).post('/api/auth/local').send({}).expect(404);
  await first
    .post('/api/auth/register')
    .send({ ...account('Nora'), acceptedPolicies: undefined })
    .expect(400);
  await first
    .post('/api/auth/register')
    .send({ ...account('Nora'), acceptedPolicies: 'stale' })
    .expect(400);
  await first.post('/api/auth/register').send(account('Nora')).expect(201);
  assert.equal(one('SELECT name FROM waitlist_aliases WHERE position=1'), undefined);
  assert.equal(one('SELECT version FROM policy_acceptances')?.version, policyVersion);
  const firstSession = (await first.get('/api/session')).body;
  assert.equal(firstSession.waiting, true);
  const firstAlias = firstSession.queue.members[0].name;
  assert.match(firstAlias, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.equal(one('SELECT name FROM waitlist_aliases WHERE position=1')?.name, firstAlias);
  await first.post('/api/auth/logout').send({}).expect(200);
  await first.get('/api/waitlist').expect(401);
  await first.post('/api/auth/login').send(account('Nora')).expect(200);
  await second.post('/api/auth/register').send(account('James')).expect(201);
  const roster = async () => (await second.get('/api/waitlist').expect(200)).body;
  assert.equal((await roster()).position, 2);
  await request(app).get('/api/waitlist/activity').expect(401);
  const activity = (await second.get('/api/waitlist/activity').expect(200)).body;
  assert.equal(activity.length, 7);
  assert.deepEqual(activity.at(-1), {
    day: Math.floor(Date.now() / 86400000) * 86400000,
    joined: 2,
  });
  await second.post('/api/waitlist/name').send({ name: 'Reader', user_id: 'any' }).expect(400);
  await second.post('/api/waitlist/name').send({ name: 'somebody@example.test' }).expect(400);
  await second.post('/api/waitlist/name').send({ name: 'Reader' }).expect(200);
  const profile = (await second.get('/api/session')).body;
  assert.equal(profile.user.name, 'Reader');
  assert.equal(profile.queue.position, 2);
  const [privateFirst, privateSecond] = (await roster()).members;
  assert.equal(privateFirst.name, firstAlias);
  assert.match(privateSecond.name, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.notEqual(privateSecond.name, firstAlias);
  assert.equal(profile.queue.members[1].name, privateSecond.name);
  await first
    .post('/api/waitlist/name')
    .send({ name: 'Nora', avatar: 'http://example.test' })
    .expect(400);
  await first.post('/api/waitlist/name').send({ name: 'Nora', avatar: 'luna' }).expect(200);
  assert.equal((await first.get('/api/waitlist')).body.avatar, 'luna');
  assert.equal((await roster()).members[0].avatar, null);
  assert.equal((await first.get('/api/waitlist')).body.position, 1);
  await first.post('/api/waitlist/visibility').send({ visible: true }).expect(200);
  assert.equal((await roster()).members[0].name, 'Nora');
  assert.equal((await roster()).members[0].avatar, 'luna');
  assert.ok(!JSON.stringify(await roster()).includes('@'));
  await first.post('/api/waitlist/visibility').send({ visible: false }).expect(200);
  assert.equal((await roster()).members[0].name, firstAlias);
  for (const path of [
    'admin',
    'admin/waitlist/requests',
    'projects',
    'config',
    'chats',
    'admin/operations',
    'me',
  ]) {
    assert.equal((await first.get('/api/' + path).expect(403)).body.code, 'WAITLIST');
  }
  await first.post('/api/billing/checkout').send({ plan: 'pro' }).expect(403);
  await first.post('/api/waitlist/enter').send({}).expect(403);
  await first.post('/api/admin/waitlist/release').send({ open: true }).expect(403);
  await first
    .post('/api/waitlist/requests')
    .send({ category: 'Privacy', message: 'Send me my data' })
    .expect(201);
  const owner = (await admin.post('/api/auth/register').send(account('Owner')).expect(201)).body;
  run("UPDATE users SET role='admin' WHERE id=?", owner.id);
  assert.equal((await admin.get('/api/session')).body.waiting, false);
  await linkDesktop(admin);
  await admin.get('/api/projects').expect(200);
  assert.equal((await admin.get('/api/waitlist')).body.members[0].name, 'Nora');
  const inbox = (await admin.get('/api/admin/waitlist/requests').expect(200)).body;
  assert.equal(inbox[0].email, account('Nora').email);
  await admin.post('/api/admin/waitlist/resolve').send({ id: inbox[0].id }).expect(200);
  assert.deepEqual((await admin.get('/api/admin/waitlist/requests')).body, []);
  const access = (approved: boolean) =>
    admin.post('/api/admin/waitlist/access').send({ position: 1, approved }).expect(200);
  await admin.post('/api/admin/waitlist/release').send({ open: true }).expect(404);
  await first.post('/api/admin/waitlist/access').send({ position: 1, approved: true }).expect(403);
  await first.get('/api/config').expect(403);
  run('UPDATE waitlist SET admitted_at=1 WHERE position=1');
  await first.get('/api/projects').expect(403);
  await access(true);
  assert.equal((await roster()).open, false);
  assert.equal((await first.get('/api/waitlist')).body.open, true);
  assert.equal((await roster()).members[0].email, undefined);
  await first.post('/api/waitlist/enter').send({}).expect(200);
  await first.get('/api/projects').expect(403);
  await linkDesktop(first);
  await first.get('/api/projects').expect(200);
  await first.post('/api/auth/logout').send({}).expect(200);
  await first.post('/api/auth/login').send({ email: 'nora@example.test', password }).expect(200);
  const returning = (await first.get('/api/session')).body;
  assert.equal(returning.user.avatar, 'luna');
  assert.equal(returning.user.id, firstSession.user.id);
  assert.equal(returning.waiting, false);
  await linkDesktop(first);
  await first.get('/api/config').expect(200);
  await first.post('/api/admin/waitlist/access').send({ position: 2, approved: true }).expect(403);
  await second.get('/api/projects').expect(403);
  await second.post('/api/waitlist/enter').send({}).expect(403);
  await access(false);
  await first.get('/api/config').expect(403);
  await first.get('/api/projects').expect(403);
  assert.equal((await first.get('/api/waitlist')).body.position, 1);
  assert.equal(one("SELECT COUNT(*) n FROM audit WHERE action LIKE 'admin.beta.%'")!.n, 2);
});

test('local passwords cannot unlock hosted admin access', async () => {
  process.env.RUNLY_ADMIN_EMAILS = 'first@example.test';
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(account('First')).expect(201);
  assert.equal((await agent.get('/api/session')).body.queue.adminAccess, false);
  await agent.post('/api/waitlist/admin-access').send({ code: 'test' }).expect(403);
  delete process.env.RUNLY_ADMIN_EMAILS;
});

test('an admin without a queue entry can opt in, go private and keep admin access', async () => {
  const owner = request.agent(app),
    member = request.agent(app);
  const { body } = await owner.post('/api/auth/register').send(account('OwnerProfile')).expect(201);
  await member.post('/api/auth/register').send(account('ProfileReader')).expect(201);
  run("UPDATE users SET role='admin' WHERE id=?", body.id);
  run('DELETE FROM waitlist WHERE user_id=?', body.id);
  await owner.post('/api/waitlist/visibility').send({ visible: false }).expect(200);
  assert.equal((await owner.get('/api/waitlist')).body.position, null);
  await owner.post('/api/waitlist/visibility').send({ visible: true }).expect(200);
  const position = (await owner.get('/api/waitlist')).body.position;
  const profile = async () =>
    (await member.get('/api/waitlist')).body.members.find(
      (r: { position: number }) => r.position === position,
    );
  assert.equal((await profile()).name, 'OwnerProfile');
  assert.equal((await profile()).email, undefined);
  assert.equal((await owner.get('/api/config')).body.waitlistVisible, 1);
  await owner.post('/api/waitlist/visibility').send({ visible: false }).expect(200);
  assert.notEqual((await profile()).name, 'OwnerProfile');
  await owner.get('/api/admin/operations').expect(200);
});
