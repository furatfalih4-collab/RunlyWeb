import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
process.env.WAITLIST_ENABLED = 'false';
process.env.DATABASE_PATH = ':memory:';
process.env.MEDIA_PATH = 'test-results/worker-media';
process.env.LOCAL_MODE = 'false';
process.env.RUNLY_OPENAI_BILLING_VERIFIED='true';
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
    if(String(_url).includes('/input_tokens')) return Response.json({input_tokens:50,object:'response.input_tokens'});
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
  assert.equal(one('SELECT credits FROM users WHERE id=?', 'owner')!.credits, 999);
  assert.equal(one('SELECT charged FROM budget_runs WHERE ref=?', job.id)!.charged, 600000);
  const funnel = all('SELECT event FROM product_events WHERE job_id=? ORDER BY rowid', job.id).map(
    ({ event }) => event,
  );
  assert.deepEqual(funnel, ['run_submitted', 'run_started', 'activated', 'run_completed']);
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
  assert.ok(one("SELECT id FROM product_events WHERE job_id=? AND event='run_failed'", job.id));
  assert.ok(!one("SELECT id FROM product_events WHERE job_id=? AND event='activated'", job.id));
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
test('project chats share instructions and read-only knowledge while keeping histories separate', async () => {
  process.env.OPENAI_API_KEY = 'test-only';
  const user = one('SELECT * FROM users WHERE id=?', 'owner')!;
  run("UPDATE projects SET instructions='Explain in two short paragraphs' WHERE id='project'");
  run(
    'INSERT INTO project_knowledge VALUES(?,?,?,?,?)',
    'project',
    'reference.md',
    'Workshop starts on Monday',
    25,
    Date.now(),
  );
  for (const channel of ['independent-first', 'independent-second'])
    run(
      'INSERT INTO chats(id,project_id,owner_id,name,created_at,updated_at) VALUES(?,?,?,?,?,?)',
      channel,
      'project',
      'owner',
      channel,
      Date.now(),
      Date.now(),
    );
  let turns = 0;
  globalThis.fetch = async (_input, options) => {
    const body = JSON.parse(String(options?.body));
    if(String(_input).includes('/input_tokens')) return Response.json({input_tokens:30,object:'response.input_tokens'});
    assert.match(body.instructions, /Explain in two short paragraphs/);
    assert.match(body.instructions, /reference.md/);
    assert.doesNotMatch(JSON.stringify(body.input), /Saved by the worker test/);
    assert.deepEqual(
      body.tools.map(({ name }: { name: string }) => name),
      ['read_project_knowledge'],
    );
    const wantsFile = turns++ % 2 === 0;
    const event = wantsFile
      ? {
          type: 'response.output_item.done',
          item: {
            type: 'function_call',
            call_id: 'read-knowledge',
            name: 'read_project_knowledge',
            arguments: '{"name":"reference.md","offset":0}',
          },
        }
      : { type: 'response.output_text.delta', delta: 'The workshop starts on Monday.' };
    if (!wantsFile) assert.match(JSON.stringify(body.input), /Workshop starts on Monday/);
    return new Response(
      'data: ' +
        JSON.stringify(event) +
        '\n\ndata: ' +
        JSON.stringify({
          type: 'response.completed',
          response: { usage: { input_tokens: 30, output_tokens: 15 } },
        }) +
        '\n\n',
      {
        headers: { 'content-type': 'text/event-stream' },
      },
    );
  };
  const jobs = ['independent-first', 'independent-second'].map((chatId) =>
    enqueue(user, 'project', 'chat', 'When does the workshop start?', {
      model: 'balanced',
      chatId,
    }),
  );
  await processNext();
  await processNext();
  assert.equal(turns, 4);
  for (const job of jobs) {
    assert.equal(one('SELECT status FROM jobs WHERE id=?', job.id)?.status, 'completed');
    assert.equal(
      one(
        "SELECT content FROM messages WHERE chat_id=? AND role='assistant'",
        job.chat_id,
      )?.content.trim(),
      'The workshop starts on Monday.',
    );
  }
});

test('image and video workers settle one budget and skip duplicate video downloads', async () => {
  const { pollVideo } = await import('../server/jobs.js');
  const { statement } = await import('../server/budget.js');
  const user = one("SELECT * FROM users WHERE id='owner'")!;
  const before = statement(user.id);
  process.env.OPENAI_API_KEY = 'test-only';
  process.env.RUNLY_IMAGE_SQUARE_USD = '0.034';
  process.env.RUNWAYML_API_SECRET = 'test-only';
  let requests = 0;
  globalThis.fetch = async (url) => {
    requests++;
    if (String(url).includes('images/generations'))
      return Response.json({ data: [{ b64_json: 'YQ==' }] });
    if (String(url).includes('text_to_video')) return Response.json({ id: 'video-1' });
    if (String(url).includes('tasks/video-1'))
      return Response.json({
        status: 'SUCCEEDED',
        cost: { credits: 65 },
        output: ['https://example.test/file.mp4'],
      });
    if (String(url).includes('file.mp4')) return new Response('test');
    throw new Error('Unexpected provider call');
  };
  const img = enqueue(user, 'project', 'image', 'A still', {});
  await processNext();
  assert.equal(one('SELECT status FROM jobs WHERE id=?', img.id)!.status, 'completed');
  assert.equal(statement(user.id).available, Number((before.available - 0.034).toFixed(9)));
  const clip = enqueue(user, 'project', 'video', 'A short film', {});
  await processNext();
  const waiting = one('SELECT * FROM jobs WHERE id=?', clip.id)!;
  assert.equal(waiting.status, 'waiting', waiting.error);
  await pollVideo(waiting);
  assert.equal(one('SELECT status FROM jobs WHERE id=?', clip.id)!.status, 'completed');
  assert.equal(statement(user.id).available, Number((before.available - 0.684).toFixed(9)));
  assert.equal(statement(user.id).held, 0);
  await pollVideo(waiting);
  assert.equal(requests, 4);
  delete process.env.RUNWAYML_API_SECRET;
  delete process.env.RUNLY_IMAGE_SQUARE_USD;
});
