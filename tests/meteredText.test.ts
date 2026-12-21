import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

Object.assign(process.env, {
  DATABASE_PATH: ':memory:',
  DATABASE_URL: '',
  RUNLY_FREE_MODEL: 'inference-test',
  RUNLY_FREE_API_KEY: 'test-only',
  RUNLY_FREE_BASE_URL: 'https://inference.test/v1',
  RUNLY_FREE_INFERENCE_VERIFIED: 'true',
  RUNLY_FREE_INPUT_PER_MILLION_USD: '1',
  RUNLY_FREE_OUTPUT_PER_MILLION_USD: '2',
  RUNLY_FREE_CONTEXT_TOKENS: '32768',
  RUNLY_OPENAI_BILLING_VERIFIED: 'true',
  OPENAI_API_KEY: 'test-only',
});
delete process.env.RUNLY_FREE_CACHED_INPUT_PER_MILLION_USD;
const { run, one, all, db, transaction } = await import('../server/db.js');
const { activateTerm, statement, monthFrom } = await import('../server/budget.js');
const { enqueue, processNext, cancelJob } = await import('../server/jobs.js');
const { selectModel } = await import('../server/registry.js');
const { freeTokenMaximum } = await import('../server/costs.js');

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.RUNLY_FREE_CACHED_INPUT_PER_MILLION_USD;
  process.env.RUNLY_FREE_CONTEXT_TOKENS = '32768';
});
after(() => db.close());

function account(id: string) {
  const now = Date.now();
  run(
    'INSERT INTO users(id,email,name,credits,created_at) VALUES(?,?,?,?,?)',
    id,
    id + '@test.invalid',
    id,
    id === 'paid' ? 0 : 7,
    now,
  );
  run(
    'INSERT INTO projects(id,owner_id,name,kind,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    id,
    id,
    id,
    'app',
    now,
    now,
  );
  if (id === 'paid') {
    transaction(() =>
      activateTerm(id, 'starter', 1, 'invoice', 'subscription', now, monthFrom(now, 1), now),
    );
  } else {
    run('INSERT INTO budget_wallets(user_id,ad_remaining) VALUES(?,?)', id, 70_000_000);
  }
  return one('SELECT * FROM users WHERE id=?', id)!;
}
const headers = { 'content-type': 'text/event-stream' };
const event = (data: unknown) => Buffer.from('data: ' + JSON.stringify(data) + '\n\n');

test('free requests use the configured input rate for cached tokens when no discount is set', async () => {
  const user = account('free');
  let endpoint = '';
  globalThis.fetch = async (url) => {
    endpoint = String(url);
    return new Response(
      Buffer.concat([
        event({ choices: [{ delta: { content: 'Hello' } }] }),
        event({
          id: 'free-test',
          choices: [],
          usage: {
            prompt_tokens: 120,
            completion_tokens: 10,
            prompt_tokens_details: { cached_tokens: 80 },
          },
        }),
      ]),
      { headers },
    );
  };
  const job = enqueue(user, user.id, 'chat', 'Hello', { model: 'auto' });
  await processNext();
  assert.equal(endpoint, 'https://inference.test/v1/chat/completions');
  assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)?.status, 'completed');
  assert.equal(one('SELECT charged FROM budget_runs WHERE ref=?', job.id)?.charged, 140000);
  assert.equal(statement(user.id).adRemaining, 0.06986);
  assert.equal(statement(user.id).breakdown[0].cached_input_tokens, 80);
});

test('free model eligibility and reservation validate the same cache tariff and context', () => {
  const model = selectModel('free', 'chat', 'free');
  process.env.RUNLY_FREE_CACHED_INPUT_PER_MILLION_USD = 'invalid';
  assert.throws(() => selectModel('auto', 'chat', 'free'), { status: 503 });
  assert.throws(() => freeTokenMaximum(model), { status: 503 });
  process.env.RUNLY_FREE_CACHED_INPUT_PER_MILLION_USD = '3';
  assert.equal(freeTokenMaximum(model), (32768 * 3 + 4096 * 2) * 1000);
  process.env.RUNLY_FREE_CONTEXT_TOKENS = '128';
  assert.throws(() => selectModel('free', 'chat', 'free'), { status: 503 });
  assert.throws(() => freeTokenMaximum(model), { status: 503 });
});

test('cancellation after visible output suppresses further deltas but settles the final usage', async () => {
  const user = account('paid');
  const job = enqueue(user, user.id, 'chat', 'Hello', { model: 'sol' });
  const visible = () =>
    all("SELECT payload FROM events WHERE job_id=? AND type='delta'", job.id).map(
      (row) => JSON.parse(row.payload).text,
    );
  let sawLiveText = false;
  let aborted = false;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/input_tokens'))
      return Response.json({ input_tokens: 50, object: 'response.input_tokens' });
    return new Response(
      new ReadableStream({
        async start(controller) {
          controller.enqueue(event({ type: 'response.output_text.delta', delta: 'Live' }));
          await setImmediate();
          sawLiveText = visible().join('') === 'Live';
          cancelJob(one('SELECT * FROM jobs WHERE id=?', job.id));
          aborted = !!init?.signal?.aborted;
          controller.enqueue(event({ type: 'response.output_text.delta', delta: 'Hidden' }));
          controller.enqueue(
            event({
              type: 'response.completed',
              response: { id: 'paid-test', usage: { input_tokens: 50, output_tokens: 20 } },
            }),
          );
          controller.close();
        },
      }),
      { headers },
    );
  };
  await processNext();
  assert.ok(sawLiveText);
  assert.equal(aborted, false);
  assert.deepEqual(visible(), ['Live']);
  assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)?.status, 'cancelled');
  assert.equal(one('SELECT charged FROM budget_runs WHERE ref=?', job.id)?.charged, 300000);
  assert.equal(statement(user.id).held, 0);
  assert.equal(statement(user.id).remaining, 16.9997);
  assert.equal(
    one("SELECT 1 FROM messages WHERE project_id=? AND role='assistant'", user.id),
    undefined,
  );
});
