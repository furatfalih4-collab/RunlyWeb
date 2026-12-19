import { credential } from './policy.js';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import type { ModelSpec } from './registry.js';
export type ToolDefinition = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};
export type Turn = {
  text: string;
  calls: { id: string; name: string; arguments: string }[];
  input: number;
  output: number;
};
export type ConversationItem = {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  calls?: Turn['calls'];
  toolCallId?: string;
};
export async function generateText(
  model: ModelSpec,
  messages: ConversationItem[],
  system: string,
  tools: ToolDefinition[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
  maxTokens = 4096,
): Promise<Turn> {
  let text = '',
    input = 0,
    output = 0;
  const calls: Turn['calls'] = [];
  if (model.provider === 'anthropic' || model.provider === 'opencode') {
    const client = new Anthropic({
      ...(model.provider === 'opencode'
        ? {
            baseURL: 'https://opencode.ai/inference/anthropic',
            fetchOptions: { redirect: 'error' as const },
          }
        : {}),
      apiKey: credential(model.key),
      maxRetries: 0,
      timeout: 180000,
    });
    const nativeMessages: Anthropic.MessageParam[] = messages.map((m) =>
      m.role === 'tool'
        ? {
            role: 'user',
            content: [{ type: 'tool_result', tool_use_id: m.toolCallId!, content: m.content }],
          }
        : m.calls?.length
          ? {
              role: 'assistant',
              content: [
                ...(m.content ? [{ type: 'text' as const, text: m.content }] : []),
                ...m.calls.map((c) => ({
                  type: 'tool_use' as const,
                  id: c.id,
                  name: c.name,
                  input: JSON.parse(c.arguments),
                })),
              ],
            }
          : { role: m.role as 'user' | 'assistant', content: m.content },
    );
    const stream = client.messages.stream(
      {
        model: model.model,
        max_tokens: maxTokens,
        system,
        messages: nativeMessages,
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.parameters as any,
        })),
      },
      { signal },
    );
    stream.on('text', (delta) => {
      text += delta;
      onDelta(delta);
    });
    const final = await stream.finalMessage();
    input = final.usage.input_tokens;
    output = final.usage.output_tokens;
    for (const block of final.content)
      if (block.type === 'tool_use')
        calls.push({ id: block.id, name: block.name, arguments: JSON.stringify(block.input) });
  } else if (model.provider === 'openai') {
    const client = new OpenAI({ apiKey: credential(model.key), maxRetries: 0, timeout: 180000 });
    const inputItems: OpenAI.Responses.ResponseInputItem[] = messages.flatMap(
      (m): OpenAI.Responses.ResponseInputItem[] =>
        m.role === 'tool'
          ? [{ type: 'function_call_output', call_id: m.toolCallId!, output: m.content }]
          : [
              ...(m.content ? [{ role: m.role as 'user' | 'assistant', content: m.content }] : []),
              ...(m.calls || []).map((c) => ({
                type: 'function_call' as const,
                call_id: c.id,
                name: c.name,
                arguments: c.arguments,
              })),
            ],
    );
    const stream = await client.responses.create(
      {
        model: model.model,
        instructions: system,
        input: inputItems,
        max_output_tokens: 4096,
        stream: true,
        store: false,
        tools: tools.map((t) => ({
          type: 'function' as const,
          name: t.name,
          description: t.description,
          parameters: t.parameters,
          strict: false,
        })),
      },
      { signal },
    );
    for await (const chunk of stream) {
      if (chunk.type === 'response.output_text.delta') {
        text += chunk.delta;
        onDelta(chunk.delta);
      }
      if (chunk.type === 'response.output_item.done' && chunk.item.type === 'function_call')
        calls.push({
          id: chunk.item.call_id,
          name: chunk.item.name,
          arguments: chunk.item.arguments,
        });
      if (chunk.type === 'response.completed') {
        input = chunk.response.usage?.input_tokens || 0;
        output = chunk.response.usage?.output_tokens || 0;
      }
      if (chunk.type === 'response.failed' || chunk.type === 'response.incomplete')
        throw new Error('The model did not finish. Try a smaller request');
    }
  } else {
    const baseURLs: Record<string, string> = {
      google: 'https://generativelanguage.googleapis.com/v1beta/openai/',
      xai: 'https://api.x.ai/v1',
      moonshot: 'https://api.moonshot.ai/v1',
    };
    const client = new OpenAI({
      apiKey: credential(model.key),
      baseURL: baseURLs[model.provider],
      maxRetries: 0,
      timeout: 180000,
    });
    const nativeMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = messages.map(
      (m) =>
        m.role === 'tool'
          ? { role: 'tool', tool_call_id: m.toolCallId!, content: m.content }
          : m.role === 'assistant'
            ? {
                role: 'assistant',
                content: m.content,
                tool_calls: m.calls?.map((c) => ({
                  id: c.id,
                  type: 'function' as const,
                  function: { name: c.name, arguments: c.arguments },
                })),
              }
            : { role: 'user', content: m.content },
    );
    const stream = await client.chat.completions.create(
      {
        model: model.model,
        messages: [{ role: 'system', content: system }, ...nativeMessages],
        max_tokens: 4096,
        stream: true,
        stream_options: { include_usage: true },
        ...(tools.length
          ? { tools: tools.map((t) => ({ type: 'function' as const, function: t })) }
          : {}),
      },
      { signal },
    );
    const partial = new Map<number, Turn['calls'][number]>();
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;
      if (delta?.content) {
        text += delta.content;
        onDelta(delta.content);
      }
      for (const call of delta?.tool_calls || []) {
        const item = partial.get(call.index) || { id: '', name: '', arguments: '' };
        item.id += call.id || '';
        item.name += call.function?.name || '';
        item.arguments += call.function?.arguments || '';
        partial.set(call.index, item);
      }
      if (chunk.usage) {
        input = chunk.usage.prompt_tokens;
        output = chunk.usage.completion_tokens;
      }
    }
    calls.push(...partial.values());
  }
  return { text, calls, input, output };
}
export function providerError(error: unknown) {
  const status = (error as any)?.status;
  if (status === 402 || (error instanceof Error && error.message.includes('billing rate')))
    return (error as Error).message;
  if (status === 401 || status === 403)
    return 'The provider rejected its credentials or model access. Check the server configuration';
  if (status === 429) return 'The provider is at its rate or spending limit. Try again later';
  if (status >= 500) return 'The provider is temporarily unavailable';
  return error instanceof Error ? error.message.slice(0, 500) : 'The operation failed';
}
