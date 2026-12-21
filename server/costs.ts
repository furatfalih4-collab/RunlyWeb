import { fail } from './policy.js';
import type { ModelSpec } from './registry.js';
import { nanos } from './budget.js';

// Server-only tariff overrides. An omitted tariff is different from an
// explicitly free integration. Never send unpriced paid work upstream.
function amount(key: string, fallback?: number, allowZero = false) {
  const raw = process.env[key]?.trim();
  const value = raw ? Number(raw) : fallback;
  if (value === undefined || !Number.isFinite(value) || value < 0 || (!allowZero && value === 0))
    fail('This service needs a billing rate before it can run.', 503);
  return value;
}
export type TokenDetails = {
  cachedInput?: number;
  reasoning?: number;
  cacheWrite30m?: number;
  cacheWrite12h?: number;
  requestId?: string;
};

// Tariffs are exact decimal USD per million tokens. Convert to nanos per
// million first and round the final total once, never each individual token.
function tariff(key: string, fallback: number | bigint) {
  const configured = process.env[key]?.trim();
  if (!configured && typeof fallback === 'bigint') return fallback;
  const rate = configured || String(fallback);
  if (!/^\d+(?:\.\d{1,9})?$/.test(rate)) fail('Invalid model billing rate', 503);
  const [whole, fraction = ''] = rate.split('.');
  const value = BigInt(whole) * 1000000000n + BigInt(fraction.padEnd(9, '0'));
  if (value <= 0n) fail('Invalid model billing rate', 503);
  return value;
}
export function tokenCost(
  model: ModelSpec,
  input: number,
  output: number,
  details: TokenDetails = {},
) {
  const cached = details.cachedInput ?? 0;
  const reasoning = details.reasoning ?? 0;
  const shortWrite = details.cacheWrite30m ?? 0;
  const longWrite = details.cacheWrite12h ?? 0;
  if (
    ![input, output, cached, reasoning, shortWrite, longWrite].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    cached + shortWrite + longWrite > input ||
    reasoning > output
  )
    fail('Invalid provider token usage', 503);
  const prefix = 'RUNLY_' + model.id.toUpperCase();
  const inRate = tariff(prefix + '_INPUT_PER_MILLION_USD', model.input);
  const outRate = tariff(prefix + '_OUTPUT_PER_MILLION_USD', model.output);
  // With no cache discount configured, use the resolved ordinary input tariff.
  const cacheRate = tariff(prefix + '_CACHED_INPUT_PER_MILLION_USD', model.cached ?? inRate);
  const long = model.provider === 'openai' && input > 272000;
  // Use a common denominator of four for the 1.25x / 2.5x cache write
  // multipliers. Reasoning is already counted in total output.
  let sum =
    (BigInt(input - cached - shortWrite - longWrite) * inRate * 4n +
      BigInt(cached) * cacheRate * 4n +
      BigInt(shortWrite) * inRate * 5n +
      BigInt(longWrite) * inRate * 10n) *
    (long ? 2n : 1n);
  sum += BigInt(output) * outRate * (long ? 6n : 4n);
  const result = Number((sum + 3999999n) / 4000000n);
  if (!Number.isSafeInteger(result)) fail('Invalid model billing rate', 503);
  return result;
}
export function tokenMaximum(model: ModelSpec, input: number, output: number) {
  const maximum = tokenCost(
    model,
    input,
    output,
    model.provider === 'openai' ? { cacheWrite30m: input } : {},
  );
  return Math.max(maximum, tokenCost(model, input, output, { cachedInput: input }));
}
export function freeTokenMaximum(model: ModelSpec, maxTokens = 4096) {
  // Match the context limit enforced by the inference operator.
  const context = Number(process.env.RUNLY_FREE_CONTEXT_TOKENS ?? 32768);
  if (!Number.isSafeInteger(context) || context < maxTokens || context > 262144)
    fail('Invalid free inference context limit', 503);
  return tokenMaximum(model, context, maxTokens);
}
export function imageCost(config: { ratio?: string; referenceJobId?: string }) {
  const size = config.ratio === 'portrait' || config.ratio === 'landscape' ? 'WIDE' : 'SQUARE';
  return nanos(amount('RUNLY_IMAGE_' + (config.referenceJobId ? 'EDIT_' : '') + size + '_USD'));
}
export const postCost = (provider: string) =>
  nanos(
    amount(
      'RUNLY_POST_' + provider.toUpperCase() + '_USD',
      ['drive', 'youtube'].includes(provider) ? 0 : undefined,
      true,
    ),
  );
export const sandboxCost = (ms: number) => nanos((ms / 1000) * amount('E2B_COST_PER_SECOND_USD'));
export const videoCost = (credits: number) =>
  nanos(credits * amount('RUNLY_VIDEO_CREDIT_USD', 0.01));

export const videoMaximum = () => videoCost(amount('RUNLY_VIDEO_MAX_CREDITS', 180));
