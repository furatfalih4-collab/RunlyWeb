import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { generateText } from '../server/providers.js';
import type { ModelSpec } from '../server/registry.js';
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.TEST_PROVIDER_KEY;
});
const spec = (provider: string): ModelSpec => ({
  id: 'test',
  provider,
  model: 'test-model',
  tier: 'standard',
  input: 1,
  output: 1,
  key: 'TEST_PROVIDER_KEY',
});
function mockStream(events: unknown[], inspect: (body: any) => void) {
  process.env.TEST_PROVIDER_KEY = 'test-only';
  globalThis.fetch = (async (_url: any, init: any) => {
    inspect(JSON.parse(init.body));
    return new Response(events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join(''), {
      headers: { 'content-type': 'text/event-stream' },
    });
  }) as typeof fetch;
}
test('OpenAI adapter streams text, tool calls, usage, and native tool results', async () => {
  mockStream(
    [
      { type: 'response.output_text.delta', delta: 'Saved ' },
      { type: 'response.output_text.delta', delta: 'the file.' },
      {
        type: 'response.output_item.done',
        item: { type: 'function_call', call_id: 'call-2', name: 'list_files', arguments: '{}' },
      },
      { type: 'response.completed', response: { usage: { input_tokens: 120, output_tokens: 40 } } },
    ],
    (body) => {
      assert.equal(body.store, false);
      assert.equal(body.input[1].type, 'function_call');
      assert.equal(body.input[2].type, 'function_call_output');
      assert.equal(body.input[2].call_id, 'call-1');
    },
  );
  let text = '';
  const result = await generateText(
    spec('openai'),
    [
      {
        role: 'assistant',
        content: 'Reading',
        calls: [{ id: 'call-1', name: 'read_file', arguments: '{"path":"index.html"}' }],
      },
      { role: 'tool', toolCallId: 'call-1', content: 'file content' },
    ],
    'system',
    [],
    (delta) => (text += delta),
  );
  assert.equal(text, 'Saved the file.');
  assert.equal(result.input, 120);
  assert.equal(result.output, 40);
  assert.equal(result.calls[0].name, 'list_files');
});
test('compatible adapters assemble fragmented tool calls and account for token usage', async () => {
  mockStream(
    [
      {
        choices: [
          {
            delta: {
              content: 'Working',
              tool_calls: [
                { index: 0, id: 'c1', function: { name: 'write_file', arguments: '{"path":' } },
              ],
            },
          },
        ],
      },
      {
        choices: [
          {
            delta: {
              tool_calls: [{ index: 0, function: { arguments: '"index.html","content":"ok"}' } }],
            },
          },
        ],
      },
      { choices: [], usage: { prompt_tokens: 12, completion_tokens: 8 } },
    ],
    (body) => {
      assert.equal(body.messages[1].role, 'tool');
      assert.equal(body.messages[1].tool_call_id, 'previous');
    },
  );
  const result = await generateText(
    spec('google'),
    [{ role: 'tool', toolCallId: 'previous', content: 'ok' }],
    'system',
    [],
    () => {},
  );
  assert.equal(result.text, 'Working');
  assert.equal(result.input, 12);
  assert.deepEqual(JSON.parse(result.calls[0].arguments), { path: 'index.html', content: 'ok' });
});
test('provider errors propagate without fabricating a completed response', async () => {
  process.env.TEST_PROVIDER_KEY = 'test-only';
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { message: 'Rate limit', type: 'rate_limit_error' } }), {
      status: 429,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
  await assert.rejects(
    () => generateText(spec('openai'), [{ role: 'user', content: 'test' }], 'system', [], () => {}),
    (error: any) => error.status === 429,
  );
});
test('Anthropic adapter streams messages with native tool-use and result history', async () => {
  process.env.TEST_PROVIDER_KEY = 'test-only';
  globalThis.fetch = (async (_url: any, init: any) => {
    const body = JSON.parse(init.body);
    assert.equal(body.messages[0].content[0].type, 'tool_use');
    assert.equal(body.messages[1].content[0].type, 'tool_result');
    assert.equal(body.messages[1].content[0].tool_use_id, 'read-1');
    const events = [
      {
        type: 'message_start',
        message: {
          id: 'msg_test',
          type: 'message',
          role: 'assistant',
          model: 'test-model',
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 30, output_tokens: 1 },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: 'Reviewed the file.' },
      },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { output_tokens: 6 },
      },
      { type: 'message_stop' },
    ];
    return new Response(
      events.map((e) => 'event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n').join(''),
      { headers: { 'content-type': 'text/event-stream' } },
    );
  }) as typeof fetch;
  const result = await generateText(
    spec('anthropic'),
    [
      {
        role: 'assistant',
        content: '',
        calls: [{ id: 'read-1', name: 'read_file', arguments: '{"path":"index.html"}' }],
      },
      { role: 'tool', toolCallId: 'read-1', content: 'source' },
    ],
    'system',
    [],
    () => {},
  );
  assert.equal(result.text, 'Reviewed the file.');
  assert.equal(result.input, 30);
  assert.equal(result.output, 6);
});
