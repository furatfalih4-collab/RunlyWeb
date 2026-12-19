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
export function tokenCost(model: ModelSpec, input: number, output: number) {
  if (model.model === 'claude-haiku-5-5' && input > 100000)
    return nanos((input * 0.5 + output * 2.5) / 1e6);
  const prefix = 'RUNLY_' + model.id.toUpperCase();
  return nanos(
    (input * amount(prefix + '_INPUT_PER_MILLION_USD', model.input) +
      output * amount(prefix + '_OUTPUT_PER_MILLION_USD', model.output)) /
      1e6,
  );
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
