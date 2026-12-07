import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_PATH = ':memory:';
process.env.LOCAL_MODE = 'false';
const { run, one, all, db } = await import('../server/db.js');
const { enqueue, processNext, startWorker } = await import('../server/jobs.js');
const originalFetch = globalThis.fetch;
run(
  'INSERT INTO users(id,email,name,credits,plan,created_at) VALUES(?,?,?,?,?,?)',
  'owner',
  'owner@test.invalid',
  'Owner',
  1000,
  'studio',
  Date.now(),
);
run(
  'INSERT INTO projects(id,owner_id,name,kind,created_at,updated_at) VALUES(?,?,?,?,?,?)',
  'project',
  'owner',
  'Worker test',
  'app',
  Date.now(),
  Date.now(),
);
afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.OPENAI_API_KEY;
});
after(() => db.close());
test('worker performs a real tool loop with durable source and conversation output', async () => {
  process.env.OPENAI_API_KEY = 'test-only';
  let turn = 0;
  globalThis.fetch = (async (_url: any, init: any) => {
    const body = JSON.parse(init.body);
    turn++;
    let events;
    if (turn === 1) {
      assert.ok(body.tools.some((t: any) => t.name === 'write_file'));
      events = [
        {
          type: 'response.output_item.done',
          item: {
            type: 'function_call',
            call_id: 'write-1',
            name: 'write_file',
            arguments: JSON.stringify({
              path: 'index.html',
              content: '<h1>Saved by the worker test</h1>',
            }),
          },
        },
      ];
    } else {
      assert.ok(
        body.input.some((i: any) => i.type === 'function_call_output' && i.call_id === 'write-1'),
      );
      events = [{ type: 'response.output_text.delta', delta: 'The page is saved.' }];
    }
    events.push({
      type: 'response.completed',
      response: { usage: { input_tokens: 50, output_tokens: 20 } },
    } as any);
    return new Response(events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join(''), {
      headers: { 'content-type': 'text/event-stream' },
    });
  }) as typeof fetch;
  const job = enqueue(
    one('SELECT * FROM users WHERE id=?', 'owner')!,
    'project',
    'agent',
    'Create a simple page',
    { model: 'balanced' },
  );
  await processNext();
  assert.equal(turn, 2);
  assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)!.status, 'completed');
  assert.match(
    one('SELECT content FROM files WHERE project_id=?', 'project')!.content,
    /Saved by the worker test/,
  );
  assert.equal(
    one('SELECT content FROM messages WHERE project_id=? AND role=?', 'project', 'assistant')!
      .content,
    'The page is saved.',
  );
  assert.ok(all('SELECT * FROM events WHERE job_id=?', job.id).some((e) => e.type === 'file'));
  assert.equal(one('SELECT credits FROM users WHERE id=?', 'owner')!.credits, 880);
});
test('rejected provider requests fail and refund exactly once', async () => {
  process.env.OPENAI_API_KEY = 'test-only';
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { message: 'Invalid credentials' } }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
  const user = one('SELECT * FROM users WHERE id=?', 'owner')!;
  const job = enqueue(user, 'project', 'chat', 'test rejection', { model: 'balanced' });
  await processNext();
  assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)!.status, 'failed');
  assert.equal(one('SELECT credits FROM users WHERE id=?', 'owner')!.credits, user.credits);
  assert.equal(one('SELECT COUNT(*) n FROM ledger WHERE reference=?', job.id + ':refund')!.n, 1);
});
test('restart recovery preserves files and does not reissue ambiguous paid requests', () => {
  process.env.OPENAI_API_KEY = 'test-only';
  const job = enqueue(
    one('SELECT * FROM users WHERE id=?', 'owner')!,
    'project',
    'chat',
    'interrupted',
    { model: 'balanced' },
  );
  run('UPDATE jobs SET status=? WHERE id=?', 'running', job.id);
  const stop = startWorker();
  stop();
  assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)!.status, 'failed');
  assert.match(one('SELECT error FROM jobs WHERE id=?', job.id)!.error, /server restarted/);
  assert.ok(one('SELECT path FROM files WHERE project_id=?', 'project'));
});
