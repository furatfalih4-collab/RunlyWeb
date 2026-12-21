import { pair } from './pair.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const env = process.env;
const localSupabase = process.argv.includes('--local-supabase');
const publish = process.argv.includes('--publish');
const authKeys = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];
const providers = [
  ['OPENAI_API_KEY', 'OPENAI_MODEL', 'OPENAI_ECONOMY_MODEL'],
  ['ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL'],
  ['GEMINI_API_KEY', 'GEMINI_MODEL'],
];
const langfuse = ['LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY', 'LANGFUSE_BASE_URL'];
const posthog = [
  'POSTHOG_PROJECT_TOKEN',
  'POSTHOG_API_HOST',
  'POSTHOG_PROJECT_ID',
  'POSTHOG_READ_TOKEN',
];
const sentry = ['SENTRY_DSN', 'SENTRY_ORG', 'SENTRY_PROJECT', 'SENTRY_READ_TOKEN'];
const social = [
  'STAGING_SOCIAL_ORIGIN',
  'STAGING_SOCIAL_EMAIL',
  'STAGING_SOCIAL_PASSWORD',
  'STAGING_SOCIAL_PROVIDER',
  'STAGING_SOCIAL_ACCOUNT_ID',
];
const missing = (keys) => keys.filter((key) => !env[key]?.trim());

function verifyConfig() {
  const checks = [
    [
      'Supabase Auth',
      [...authKeys, ...(localSupabase ? [] : ['STAGING_EMAIL', 'STAGING_PASSWORD'])],
    ],
    ...(!localSupabase
      ? [
          ['Langfuse', langfuse],
          ['PostHog', posthog],
          ['Sentry', sentry],
        ]
      : []),
    ...(publish ? [['Social publishing', social]] : []),
  ];
  let ok = true;
  for (const [name, keys] of checks) {
    const absent = missing(keys);
    if (absent.length) {
      console.error(`${name} unavailable. Missing ${absent.join(', ')}.`);
      ok = false;
    }
  }
  const configured = providers.filter(([key]) => !missing([key]).length);
  if (!localSupabase && (!configured.length || configured.some((keys) => missing(keys).length))) {
    console.error(
      'Real AI runs require at least one provider credential and explicit model IDs for every configured provider.',
    );
    ok = false;
  }
  return ok;
}

async function call(origin, path, { method = 'GET', body, headers = {}, timeout = 15000 } = {}) {
  return fetch(new URL(path, origin), {
    method,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  });
}

function expect(response, status, label) {
  if (response.status !== status)
    throw new Error(`${label} returned HTTP ${response.status}; expected ${status}.`);
  return response;
}

async function poll(label, attempt, tries = 45, interval = 3000) {
  for (let index = 0; index < tries; index++) {
    const result = await attempt();
    if (result) return result;
    if (index < tries - 1) await delay(interval);
  }
  throw new Error(`${label} was not confirmed within the verification window.`);
}

async function login(origin, email, password) {
  const response = expect(
    await call(origin, '/api/auth/login', { method: 'POST', body: { email, password } }),
    200,
    'Sign-in',
  );
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('runly_session='));
  if (
    !cookie ||
    !/; HttpOnly/i.test(cookie) ||
    !/; Secure/i.test(cookie) ||
    !/; SameSite=Lax/i.test(cookie)
  )
    throw new Error('The session is missing required cookie attributes.');
  return {
    user: await response.json(),
    headers: { Cookie: cookie.split(';', 1)[0] + '; runly_preferences_v1=optional' },
  };
}

async function runAgent(origin, headers, projectId, chatId, kind, prompt) {
  const queued = expect(
    await call(origin, `/api/chats/${chatId}/jobs`, {
      method: 'POST',
      headers,
      body: { kind, prompt, config: { allowExecution: false } },
    }),
    202,
    `${kind} enqueue`,
  );
  const job = await queued.json();
  const response = expect(
    await call(origin, `/api/jobs/${job.id}/events`, { headers, timeout: 120000 }),
    200,
    `${kind} event stream`,
  );
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const stream = await response.text();
  const events = stream
    .split('\n')
    .filter((line) => line.startsWith('data: {'))
    .map((line) => JSON.parse(line.slice(6)));
  assert.match(stream, /event: end/);
  for (const status of ['queued', 'running', 'completed'])
    if (
      !events.some(
        (event) => event.type === 'status' && JSON.parse(event.payload).status === status,
      )
    )
      throw new Error(`${kind} stream did not record ${status}.`);
  if (!events.some((event) => event.type === 'delta')) throw new Error(`${kind} streamed no text.`);
  if (kind === 'agent') {
    if (
      !events.some(
        (event) => event.type === 'file' && JSON.parse(event.payload).path === 'index.html',
      )
    )
      throw new Error('Agent stream did not confirm an index.html file write.');
    const preview = expect(
      await call(origin, `/api/chats/${chatId}/preview`, { headers }),
      200,
      'Generated preview',
    );
    if (!(await preview.text()).includes('Runly staging preview'))
      throw new Error('Generated preview is missing the requested heading.');
  }
  return { jobId: job.id, requestId: queued.headers.get('x-request-id'), projectId, chatId };
}

// This check only reads the local Supabase CLI inbox. Never follow an email link off the test server.
async function confirmLocalSignup(email) {
  const inbox = 'http://127.0.0.1:54324';
  const message = await poll(
    'Local confirmation message',
    async () => {
      const { messages } = await (await call(inbox, '/api/v1/messages')).json();
      return messages.find((m) => m.To?.some((to) => to.Address === email));
    },
    25,
    500,
  );
  const { HTML } = await (
    await call(inbox, '/api/v1/message/' + encodeURIComponent(message.ID))
  ).json();
  const href = HTML.match(/href=["']([^"']+\/auth\/v1\/verify\?[^"']+)["']/i)?.[1];
  if (!href) throw Error('Missing confirmation URL');
  const url = new URL(href.replaceAll('&amp;', '&'));
  assert.equal(url.origin, new URL(env.SUPABASE_URL).origin);
  const result = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
  assert.ok([302, 303].includes(result.status), 'Expected a confirmation redirect');
}
async function runWorkspace() {
  if (localSupabase && !['127.0.0.1', 'localhost'].includes(new URL(env.SUPABASE_URL).hostname))
    throw Error('Local Supabase checks require a loopback URL.');
  const folder = await mkdtemp(join(tmpdir(), 'runly-staging-'));
  const origin = 'http://127.0.0.1:3101';
  const runtimeKeys = [
    ...authKeys,
    ...providers.flat(),
    ...langfuse,
    'POSTHOG_PROJECT_TOKEN',
    'POSTHOG_HOST',
    'SENTRY_DSN',
  ];
  const runtime = spawn(process.execPath, ['dist/server/index.js'], {
    env: {
      ...Object.fromEntries(runtimeKeys.filter((key) => env[key]).map((key) => [key, env[key]])),
      ...(process.platform === 'win32' ? { SystemRoot: env.SystemRoot } : {}),
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: '3101',
      APP_ORIGIN: 'https://runly-staging.invalid',
      DOTENV_CONFIG_PATH: join(folder, '.env'),
      AUTH_BACKEND: 'supabase',
      WAITLIST_ENABLED: localSupabase ? 'true' : 'false',
      LOCAL_MODE: 'false',
      DATABASE_PATH: join(folder, 'runly.db'),
      MEDIA_PATH: join(folder, 'media'),
      TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      INITIAL_CREDITS: '150',
      DAILY_CREDIT_LIMIT: '150',
      SENTRY_ENVIRONMENT: 'staging',
      LANGFUSE_TRACING_ENVIRONMENT: 'staging',
      LANGFUSE_FLUSH_AT: '1',
    },
    stdio: 'ignore',
  });
  const exited = new Promise((resolve) => {
    runtime.once('exit', (code, signal) => resolve({ code, signal }));
    runtime.once('error', () => resolve({ code: 1 }));
  });
  let result, stopped;
  try {
    await poll(
      'Staging runtime startup',
      async () => {
        if (runtime.exitCode !== null)
          throw new Error('The staging process exited during startup.');
        try {
          return (await call(origin, '/api/health', { timeout: 2000 })).ok;
        } catch {
          return false;
        }
      },
      120,
      250,
    );
    if ((await (await call(origin, '/api/session')).json()).user !== null)
      throw new Error('The staging workspace is not signed out on first visit.');
    const email = localSupabase ? `qa-${randomUUID()}@example.com` : env.STAGING_EMAIL;
    const password = localSupabase ? randomBytes(24).toString('hex') : env.STAGING_PASSWORD;
    if (localSupabase) {
      const pending = expect(
        await call(origin, '/api/auth/register', {
          method: 'POST',
          body: {
            email,
            password,
            name: 'Runly integration check',
            acceptedPolicies: '2026-12-12',
          },
        }),
        201,
        'Supabase registration',
      );
      assert.equal((await pending.json()).verificationRequired, true);
      const unconfirmed = expect(
        await call(origin, '/api/auth/login', { method: 'POST', body: { email, password } }),
        202,
        'Unconfirmed sign-in',
      );
      assert.equal((await unconfirmed.json()).verificationRequired, true);
      assert.equal(unconfirmed.headers.get('set-cookie'), null);
      await confirmLocalSignup(email);
    }
    const { user, headers } = await login(origin, email, password);
    const session = await (await call(origin, '/api/session', { headers })).json();
    if (!user.id || session.user?.id !== user.id || session.localMode !== false)
      throw new Error('Supabase authentication did not persist a verified session.');
    if (localSupabase) {
      assert.equal(session.waiting, true);
      const queue = await (await call(origin, '/api/waitlist', { headers })).json();
      assert.equal(queue.position, 1);
      expect(await call(origin, '/api/projects', { headers }), 403, 'Waitlist access');
    } else {
      const config = await (await call(origin, '/api/config', { headers })).json();
      assert.equal(config.managedAuth, true);
    }
    expect(
      await call(origin, '/api/admin/operations', { headers }),
      403,
      'Member administrator check',
    );
    console.log(
      localSupabase
        ? 'Supabase sign-up and sign-in passed with the real local Auth service.'
        : 'Hosted Supabase sign-in passed.',
    );
    if (!localSupabase) {
      const device = await pair(origin, headers);
      const project = await expect(
        await call(origin, '/api/projects', {
          method: 'POST',
          headers: device,
          body: { name: 'Staging verification', kind: 'app' },
        }),
        201,
        'Project creation',
      ).json();
      const conversation = async (name) =>
        expect(
          await call(origin, '/api/chats', {
            method: 'POST',
            headers: device,
            body: { projectId: project.id, name },
          }),
          201,
          'Conversation creation',
        ).json();
      const first = await conversation('Chat check');
      const second = await conversation('Build check');
      await runAgent(
        origin,
        device,
        project.id,
        first.id,
        'chat',
        'In one short sentence, describe what a smoke test checks.',
      );
      result = await runAgent(
        origin,
        device,
        project.id,
        second.id,
        'agent',
        'Use write_file to create index.html. It must display the exact heading Runly staging preview. Keep the file small, use no external resources, and then reply with a short confirmation.',
      );
      const messages = await (
        await call(origin, `/api/chats/${second.id}/messages`, { headers: device })
      ).json();
      if (!messages.some((message) => message.role === 'assistant' && message.content.trim()))
        throw new Error('The assistant reply was not persisted.');
      result.userId = user.id;
      console.log(
        'Real AI chat and build completed with SSE, saved conversation, and a generated preview.',
      );
    }
    expect(
      await call(origin, '/api/auth/logout', { method: 'POST', headers, body: {} }),
      200,
      'Sign-out',
    );
    expect(await call(origin, '/api/projects', { headers }), 401, 'Revoked session');
  } finally {
    runtime.kill('SIGTERM');
    stopped = await exited;
    await rm(folder, { recursive: true, force: true });
  }
  if (!localSupabase && process.platform !== 'win32' && result && stopped.code !== 0)
    throw new Error('The staging server exited before confirming graceful telemetry shutdown.');
  return result;
}

async function verifyTelemetry({ jobId, projectId, chatId, requestId, userId }) {
  const headers = (token) => ({ Authorization: 'Bearer ' + token });
  const verify = [
    [
      'Langfuse',
      async () => {
        const query = new URLSearchParams({
          name: 'agent.run',
          sessionId: chatId,
          fromStartTime: new Date(Date.now() - 900000).toISOString(),
          toStartTime: new Date().toISOString(),
          fields: 'core,metadata',
        });
        const response = expect(
          await call(env.LANGFUSE_BASE_URL, '/api/public/v2/observations?' + query, {
            headers: {
              Authorization:
                'Basic ' +
                Buffer.from(env.LANGFUSE_PUBLIC_KEY + ':' + env.LANGFUSE_SECRET_KEY).toString(
                  'base64',
                ),
            },
          }),
          200,
          'Langfuse observations',
        );
        return (await response.json()).data.some(
          ({ metadata }) =>
            metadata?.workflowId === jobId &&
            metadata?.requestId === requestId &&
            metadata?.projectId === projectId,
        );
      },
    ],
    [
      'PostHog',
      async () => {
        const response = expect(
          await call(
            env.POSTHOG_API_HOST,
            '/api/projects/' + encodeURIComponent(env.POSTHOG_PROJECT_ID) + '/query/',
            {
              method: 'POST',
              headers: headers(env.POSTHOG_READ_TOKEN),
              body: {
                query: {
                  kind: 'HogQLQuery',
                  query: `SELECT event FROM events WHERE timestamp > now() - INTERVAL 15 MINUTE AND event = 'run_completed' AND properties.jobId = {jobId} AND properties.requestId = {requestId} AND properties.projectId = {projectId} AND distinct_id = {userId} LIMIT 1`,
                  values: { jobId, requestId, projectId, userId },
                },
              },
            },
          ),
          200,
          'PostHog query',
        );
        return Boolean((await response.json()).results?.length);
      },
    ],
  ];
  const results = await Promise.allSettled(
    verify.map(async ([name, check]) => {
      await poll(name + ' delivery', check);
      console.log(name + ' returned the recorded workflow event.');
    }),
  );
  for (const [index, result] of results.entries())
    if (result.status === 'rejected') {
      console.error(`${verify[index][0]}: ${result.reason.message}`);
      process.exitCode = 1;
    }
}

async function verifySentry() {
  env.DATABASE_PATH = ':memory:';
  env.SENTRY_ENVIRONMENT = 'staging';
  const { captureError, shutdownTelemetry } = await import('../server/telemetry.ts');
  const requestId = randomUUID();
  const eventId = captureError(new Error('Runly staging delivery probe'), { requestId });
  await shutdownTelemetry();
  const path =
    '/api/0/projects/' +
    [env.SENTRY_ORG, env.SENTRY_PROJECT, eventId].map(encodeURIComponent).join('/') +
    '/';
  await poll('Sentry delivery', async () => {
    const response = await call(env.SENTRY_API_HOST || 'https://sentry.io', path, {
      headers: { Authorization: 'Bearer ' + env.SENTRY_READ_TOKEN },
    });
    if (response.status === 404) return false;
    return (await expect(response, 200, 'Sentry event').json()).tags.some(
      (tag) => tag.key === 'requestId' && tag.value === requestId,
    );
  });
  console.log('Sentry returned the staging error sent through Runly’s backend telemetry.');
}

async function verifyPublishing() {
  const origin = new URL(env.STAGING_SOCIAL_ORIGIN);
  if (
    origin.protocol !== 'https:' ||
    origin.username ||
    origin.password ||
    origin.href !== origin.origin + '/'
  )
    throw new Error('Social publishing requires the dedicated HTTPS staging origin.');
  const provider = env.STAGING_SOCIAL_PROVIDER;
  if (!['x', 'linkedin', 'facebook', 'instagram'].includes(provider))
    throw new Error('Choose a provider with Runly publishing support.');
  if (provider === 'instagram' && !env.STAGING_SOCIAL_MEDIA_URL)
    throw new Error('Instagram requires a staging image URL.');
  const { headers: session } = await login(
    origin,
    env.STAGING_SOCIAL_EMAIL,
    env.STAGING_SOCIAL_PASSWORD,
  );
  try {
    const headers = await pair(origin, session);
    const connections = async () =>
      expect(await call(origin, '/api/connections', { headers }), 200, 'Connected accounts').json();
    const info = await connections();
    const account = info.accounts.find(
      (entry) =>
        entry.provider === provider &&
        String(entry.account_id) === env.STAGING_SOCIAL_ACCOUNT_ID &&
        entry.status === 'connected',
    );
    if (!account)
      throw new Error(
        'The nominated OAuth test account is not connected to the staging workspace.',
      );
    const draft = await expect(
      await call(origin, '/api/content', {
        method: 'POST',
        headers,
        body: {
          connectionId: account.id,
          content: 'Runly staging publishing verification ' + randomUUID(),
          ...(provider === 'instagram' ? { mediaUrl: env.STAGING_SOCIAL_MEDIA_URL } : {}),
        },
      }),
      201,
      'Social draft creation',
    ).json();
    expect(
      await call(origin, `/api/content/${draft.id}/publish`, {
        method: 'POST',
        body: {},
        headers,
        timeout: 45000,
      }),
      200,
      'Social publishing',
    );
    const published = (await connections()).posts.find((post) => post.id === draft.id);
    if (published?.status !== 'published' || !published.remote_id || !published.published_at)
      throw new Error('The social provider did not return a confirmed publication ID.');
    console.log(
      `${provider} confirmed publication to the configured test account. Provider ID ${published.remote_id}.`,
    );
  } finally {
    await call(origin, '/api/auth/logout', { method: 'POST', headers: session, body: {} });
  }
}

async function check(name, task) {
  try {
    return await task();
  } catch (error) {
    // Do not print response bodies, request objects, credentials, or unverified URLs.
    const detail =
      error instanceof Error && error.message.length < 180 ? error.message : error.name;
    console.error(`${name}: ${detail}`);
    process.exitCode = 1;
  }
}

if (process.argv.includes('--sentry-only')) {
  const absent = missing(sentry);
  if (absent.length) {
    console.error('Sentry staging probe requires ' + absent.join(', ') + '.');
    process.exitCode = 1;
  } else await check('Sentry', verifySentry);
} else if (!verifyConfig()) {
  process.exitCode = 1;
} else if (!process.argv.includes('--preflight')) {
  if (
    localSupabase &&
    !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(env.SUPABASE_URL).hostname)
  )
    throw new Error('Automatic signup is restricted to a local Supabase instance.');
  const result = await check('Staging application', runWorkspace);
  if (!localSupabase) {
    if (result) await check('Workflow telemetry', () => verifyTelemetry(result));
    await check('Sentry', verifySentry);
  }
  if (publish) await check('Social publishing', verifyPublishing);
  else console.log('Social publishing was not selected.');
}
