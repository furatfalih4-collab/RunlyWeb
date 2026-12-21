// Explicit post-deploy check. Authenticated calls start billable GPU workloads.
import assert from 'node:assert/strict';
import OpenAI from 'openai';

const { RUNLY_FREE_BASE_URL: baseURL, RUNLY_FREE_API_KEY: apiKey } = process.env;
assert(baseURL && apiKey, 'Set the Free gateway URL and proxy token first');
const url = new URL(baseURL);
assert(url.protocol === 'https:' && url.hostname.endsWith('.modal.run') && url.pathname === '/v1');
assert(!url.username && !url.password && !url.search && !url.hash);
const rejection = await fetch(baseURL + '/chat/completions', { method: 'POST', redirect: 'error' });
assert.equal(rejection.status, 401, 'The endpoint must require proxy authentication');

const client = new OpenAI({ baseURL, apiKey, maxRetries: 0, timeout: 180000, fetchOptions: { redirect: 'error' } });
for (const [prompt, expected] of [
  ['Translate hello into Spanish.', 'Qwen/Qwen2.5-7B-Instruct'],
  ['Write a Python function that sums two integers.', 'Qwen/Qwen2.5-Coder-7B-Instruct'],
]) {
  const stream = await client.chat.completions.create({
    model: 'runly-auto', messages: [{ role: 'user', content: prompt }],
    max_tokens: 128, stream: true, stream_options: { include_usage: true },
  });
  let usage;
  let content = '';
  for await (const chunk of stream) {
    assert.equal(chunk.model, expected);
    content += chunk.choices[0]?.delta?.content ?? '';
    if (chunk.usage) {
      assert(!usage);
      usage = chunk.usage;
    }
  }
  assert(content.trim() && usage);
  assert(usage.prompt_tokens > 0 && usage.completion_tokens > 0);
  assert.equal(usage.total_tokens, usage.prompt_tokens + usage.completion_tokens);
  console.log(expected, usage);
}
