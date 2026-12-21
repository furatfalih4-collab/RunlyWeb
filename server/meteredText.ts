import { authorize, recordCost } from './budget.js';
import { tokenCost, type TokenDetails } from './costs.js';
import { randomUUID } from 'node:crypto';
import { generateText, type ConversationItem, type ToolDefinition } from './providers.js';
import type { ModelSpec } from './registry.js';
export const userCancellation = Symbol('Run cancelled by user');

// Serialize the authorization boundary around each provider turn. The
// input-token preflight is free; generation starts only after reservation.
export async function meteredText(
  ref: string,
  model: ModelSpec,
  messages: ConversationItem[],
  system: string,
  tools: ToolDefinition[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
  maxTokens = 4096,
) {
  const attemptId = randomUUID();
  signal?.throwIfAborted();
  const upstream = new AbortController();
  let delivered = false;
  // After a visible delta, stopping the upstream stream loses the terminal usage
  // record. Hide further text and drain just this turn. Other aborts (including
  // shutdown and timeouts) still interrupt the provider immediately.
  const stop = () => {
    if (!delivered || signal?.reason !== userCancellation) upstream.abort(signal?.reason);
  };
  signal?.addEventListener('abort', stop, { once: true });
  const forward = (delta: string) => {
    if (!delta || signal?.aborted) return;
    delivered = true;
    onDelta(delta);
  };
  let authorized = false,
    recorded = false;
  const usage = (input: number, output: number, details: TokenDetails = {}) => {
    if (recorded) return;
    if (input === 0 && output === 0) return;
    const charge = tokenCost(model, input, output, details);
    recordCost(
      ref,
      model.provider,
      model.id,
      charge,
      'token rate (' + model.model + ')',
      input,
      output,
      { ...details, requestId: details.requestId || attemptId },
    );
    recorded = true;
  };
  try {
    const result = await generateText(
      model,
      messages,
      system,
      tools,
      forward,
      AbortSignal.any([upstream.signal, AbortSignal.timeout(180000)]),
      maxTokens,
      {
        reserve(maximum) {
          signal?.throwIfAborted();
          authorize(ref, maximum);
          authorized = true;
        },
        usage,
      },
    );
    if (!recorded && result.input + result.output > 0)
      usage(result.input, result.output, result.details);
    if (!recorded) throw new Error('Provider returned no usage for this request');
    // Never execute tool calls or persist a completed answer for a stopped run.
    if (signal?.aborted) throw new Error('Run cancelled');
    return result;
  } catch (error) {
    if (authorized && !recorded)
      recordCost(
        ref,
        model.provider,
        model.id,
        null,
        'Interrupted or missing provider usage',
        0,
        0,
        { requestId: attemptId },
      );
    throw error;
  } finally {
    signal?.removeEventListener('abort', stop);
  }
}
