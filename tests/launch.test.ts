import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gunzipSync } from 'node:zlib';
import request from 'supertest';

process.env.WAITLIST_ENABLED = 'false';
Object.assign(process.env, {
  DATABASE_PATH: ':memory:',
  LOCAL_MODE: 'false',
  AUTH_BACKEND: 'supabase',
  SUPABASE_URL: 'https://identity.example.test',
  SUPABASE_ANON_KEY: 'test-public-key',
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  POSTHOG_PROJECT_TOKEN: 'test-project-token',
  POSTHOG_HOST: 'https://analytics.example.test',
  LOOPS_WELCOME_ENABLED: 'true',
  LOOPS_API_KEY: 'test-loops-key',
});
delete process.env.LANGFUSE_SECRET_KEY;

const envelopes: string[] = [];
const collector = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  if (req.url?.startsWith('/api/1/envelope/'))
    envelopes.push(
      (req.headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body).toString(),
    );
  res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
});
await new Promise<void>((resolve) => collector.listen(0, '127.0.0.1', resolve));
process.env.SENTRY_DSN =
  'http://0123456789abcdef0123456789abcdef@127.0.0.1:' +
  (collector.address() as AddressInfo).port +
  '/1';
process.env.SENTRY_ENVIRONMENT = 'launch-test';

const { app } = await import('../server/app.js');
const { db, one, run } = await import('../server/db.js');
const { deliverWelcome } = await import('../server/welcome.js');
const { captureError, shutdownTelemetry } = await import('../server/telemetry.js');
const originalFetch = globalThis.fetch;
after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) =>
    collector.close((error) => (error ? reject(error) : resolve())),
  );
  db.close();
});

test('verified opt-in triggers Loops once and the analytics SDK exports the funnel without PII', async () => {
  const identity = {
    id: randomUUID(),
    email: 'welcome-test@example.test',
    email_confirmed_at: new Date().toISOString(),
    user_metadata: { name: 'Test member' },
    identities: [{ id: randomUUID() }],
  };
  const token = () =>
    [
      Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
      Buffer.from(
        JSON.stringify({ sub: identity.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
      ).toString('base64url'),
      'signature',
    ].join('.');
  const outgoing: { path: string; key: string | null; email: string; eventName?: string }[] = [];
  const batch: { event: string; distinct_id: string; properties: Record<string, unknown> }[] = [];
  const password = 'test signup password';
  globalThis.fetch = async (input, options) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === 'identity.example.test') {
      if (url.pathname.endsWith('/signup')) return Response.json(identity);
      if (url.pathname.endsWith('/user')) return Response.json(identity);
      if (url.pathname.endsWith('/token'))
        return Response.json({
          user: identity,
          access_token: token(),
          refresh_token: 'fixture-token',
          token_type: 'bearer',
          expires_in: 3600,
        });
    }
    if (url.hostname === 'app.loops.so') {
      const body = JSON.parse(String(options?.body));
      const key = new Headers(options?.headers).get('Idempotency-Key');
      outgoing.push({ path: url.pathname, key, email: body.email, eventName: body.eventName });
      if (outgoing.length === 2) return Response.json({ success: false }, { status: 429 });
      return Response.json({ success: true });
    }
    if (url.hostname === 'analytics.example.test') {
      if (url.pathname === '/i/v1/analytics/events') {
        const body = options?.body;
        const raw =
          typeof body === 'string' ? body : gunzipSync(Buffer.from(body as Uint8Array)).toString();
        const events: ((typeof batch)[number] & { uuid: string })[] = JSON.parse(raw).batch;
        batch.push(...events);
        return Response.json({
          results: Object.fromEntries(events.map(({ uuid }) => [uuid, { result: 'success' }])),
        });
      }
      return Response.json({ success: true });
    }
    throw new Error('Unexpected integration request');
  };

  const agent = request.agent(app).set('Cookie', 'runly_preferences_v1=optional');
  const registration = await agent
    .post('/api/auth/register')
    .send({
      name: 'Test member',
      email: identity.email,
      password,
      welcomeOptIn: true,
    })
    .expect(201);
  assert.equal(registration.body.verificationRequired, true);
  await deliverWelcome();
  assert.equal(outgoing.length, 0);

  const login = await agent
    .post('/api/auth/login')
    .send({ email: identity.email, password })
    .expect(200);
  const userId = login.body.id;
  await agent.post('/api/auth/login').send({ email: identity.email, password }).expect(200);
  await agent.get('/api/config').expect(200);
  await agent.get('/api/config').expect(200);
  await deliverWelcome();
  assert.equal(one('SELECT status FROM welcome_events WHERE user_id=?', userId)!.status, 'pending');
  await deliverWelcome();
  assert.equal(outgoing.length, 2, 'the worker must respect the retry delay');
  run('UPDATE welcome_events SET next_attempt_at=0 WHERE user_id=?', userId);
  await deliverWelcome();
  await deliverWelcome();
  assert.equal(outgoing.length, 3, 'contact sync runs once and only the event is retried');
  assert.equal(outgoing[0].path, '/api/v1/contacts/update');
  assert.equal(outgoing[1].eventName, 'runly_verified_signup');
  assert.equal(outgoing[1].email, identity.email);
  assert.equal(outgoing[1].key, 'runly-welcome:' + userId);
  assert.equal(outgoing[2].key, outgoing[1].key);
  assert.equal(
    one('SELECT status FROM welcome_events WHERE user_id=?', userId)!.status,
    'accepted',
  );

  const optedInEmail = identity.email;
  identity.id = randomUUID();
  identity.email = 'welcome-opt-out@example.test';
  const optedOut = request.agent(app);
  await optedOut
    .post('/api/auth/register')
    .send({ name: 'Opted out', email: identity.email, password })
    .expect(201);
  const optedOutLogin = await optedOut
    .post('/api/auth/login')
    .send({ email: identity.email, password })
    .expect(200);
  assert.equal(
    one('SELECT status FROM welcome_events WHERE user_id=?', optedOutLogin.body.id),
    undefined,
  );
  await deliverWelcome();
  assert.equal(outgoing.length, 3);

  const requestId = randomUUID();
  const eventId = captureError(new Error('Runly isolated crash reporting test'), {
    userId,
    requestId,
  });
  await shutdownTelemetry();
  const completed = batch.filter(
    ({ event, distinct_id }) => event === 'signup_completed' && distinct_id === userId,
  );
  assert.equal(completed.length, 1);
  assert.ok(
    !batch.some(({ distinct_id }) => distinct_id === optedOutLogin.body.id),
    'No analytics export without consent',
  );
  assert.equal(completed[0].distinct_id, userId);
  assert.equal(completed[0].properties.verified, true);
  assert.equal(batch.filter(({ event }) => event === 'workspace_ready').length, 1);
  assert.equal(batch.filter(({ event }) => event === 'welcome_trigger_accepted').length, 1);
  assert.ok(batch.some(({ event }) => event === 'signup_verification_required'));
  assert.ok(!JSON.stringify(batch).includes(identity.email));
  assert.ok(!JSON.stringify(batch).includes(optedInEmail));
  assert.ok(!JSON.stringify(batch).includes(password));
  const envelope = envelopes.find((value) => value.includes(eventId));
  assert.ok(envelope, 'Sentry SDK sent an event to the local collector');
  const error = JSON.parse(envelope.split('\n')[2]);
  assert.equal(error.event_id, eventId);
  assert.equal(error.environment, 'launch-test');
  assert.equal(error.tags.requestId, requestId);
  assert.deepEqual(error.user, { id: userId });
  assert.equal(error.request, undefined);
});
