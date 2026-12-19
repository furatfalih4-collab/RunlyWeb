// Run with node --import tsx scripts/check-opencode.mjs. No .env loading or disk database.
import { stdin, stdout } from 'node:process';
process.env.DATABASE_PATH = ':memory:';
process.env.DATABASE_URL = '';
const { generateText } = await import('../server/providers.ts');
const { selectModel } = await import('../server/registry.ts');
const { tokenCost } = await import('../server/costs.ts');
if (!process.env.OPENCODE_API_KEY) {
  if (!stdin.isTTY) throw new Error('Use a terminal or provide OPENCODE_API_KEY');
  stdin.setRawMode(true);
  stdout.write('OpenCode test key (hidden) > ');
  const key = await new Promise((resolve) => {
    let input = '';
    stdin.setEncoding('utf8');
    stdin.on('data', (chars) => {
      if (chars.includes('\u0003')) process.exit(1);
      input += chars;
      if (/[\r\n]/.test(input)) resolve(input.trim());
    });
  });
  stdin.pause();
  stdin.setRawMode(false);
  if (!/^oc_sk_[a-zA-Z0-9_-]+$/.test(key)) throw new Error('Invalid key format');
  process.env.OPENCODE_API_KEY = key;
}
try {
  const model = selectModel('opencode');
  const t = await generateText(
    model,
    [{ role: 'user', content: 'Reply with only RUNLY_OK' }],
    'Follow instructions.',
    [],
    () => {},
    AbortSignal.timeout(30000),
    16,
  );
  console.log(
    JSON.stringify({
      model: model.model,
      matched: t.text.trim() === 'RUNLY_OK',
      input: t.input,
      output: t.output,
      usd: tokenCost(model, t.input, t.output) / 1e9,
    }),
  );
} catch (e) {
  console.error('OpenCode request failed', e.status || e.cause?.code || e.name);
  process.exitCode = 1;
} finally {
  delete process.env.OPENCODE_API_KEY;
}
