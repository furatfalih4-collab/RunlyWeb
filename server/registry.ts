import { monthlyBudget } from '../shared/subscriptions.js';
import { credential } from './policy.js';
import { freeTokenMaximum, tokenCost } from './costs.js';
export type ModelSpec = {
  id: string;
  name?: string;
  provider: string;
  model: string;
  tier: 'economy' | 'standard' | 'premium';
  input: number;
  output: number;
  cached?: number;
  key: string;
};
// OpenAI Standard prices for requests up to 272,000 input tokens.
// https://developers.openai.com/api/docs/pricing
export const models: ModelSpec[] = [
  {
    id: 'luna',
    name: 'GPT-6 Luna',
    provider: 'openai',
    model: process.env.OPENAI_ECONOMY_MODEL || 'gpt-6-luna',
    tier: 'economy',
    input: 0.1,
    cached: 0.01,
    output: 0.5,
    key: 'OPENAI_API_KEY',
  },
  {
    id: 'sol',
    name: 'GPT-6.2 Sol',
    provider: 'openai',
    model: process.env.OPENAI_MODEL || 'gpt-6.2-sol',
    tier: 'standard',
    input: 2,
    cached: 0.1,
    output: 10,
    key: 'OPENAI_API_KEY',
  },
  {
    id: 'astra',
    name: 'GPT-6.3 Astra',
    provider: 'openai',
    model: process.env.OPENAI_PREMIUM_MODEL || 'gpt-6.3-astra',
    tier: 'premium',
    input: 8,
    cached: 0.4,
    output: 40,
    key: 'OPENAI_API_KEY',
  },
  {
    id: 'free',
    name: 'Free',
    provider: 'inference',
    model: process.env.RUNLY_FREE_MODEL || '',
    tier: 'economy',
    input: NaN,
    output: NaN,
    key: 'RUNLY_FREE_API_KEY',
  },
];
export const plans = {
  free: { name: 'Free', monthlyCredits: 0, premium: false },
  starter: { name: 'Pro', monthlyCredits: monthlyBudget.starter * 100, premium: true },
  studio: { name: 'Max', monthlyCredits: monthlyBudget.studio * 100, premium: true },
  pro: { name: 'Ultra', monthlyCredits: monthlyBudget.pro * 100, premium: true },
  local: { name: 'Local workspace', monthlyCredits: 0, premium: false },
};
export const operationCredits = { chat: 10, agent: 120, image: 30, video: 180 };
export function isSubscriber(plan: string) {
  return ['starter', 'studio', 'pro'].includes(plan);
}
export function availableModels() {
  const disabled = (process.env.RUNLY_DISABLED_MODELS || '').split(',').map((id) => id.trim());
  return models.filter((m) => {
    if (disabled.includes(m.id) || !m.model || !credential(m.key)) return false;
    if (m.provider === 'inference') {
      const url = process.env.RUNLY_FREE_BASE_URL;
      if (!url || process.env.RUNLY_FREE_INFERENCE_VERIFIED !== 'true') return false;
      try {
        const endpoint = new URL(url);
        if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) return false;
        freeTokenMaximum(m);
        return true;
      } catch {
        return false;
      }
    }
    if (process.env.NODE_ENV !== 'test' && process.env.RUNLY_OPENAI_BILLING_VERIFIED !== 'true')
      return false;
    try {
      tokenCost(m, 3, 1, { cachedInput: 1, cacheWrite30m: 1 });
    } catch {
      return false;
    }
    return true;
  });
}
export function modelCatalog(plan: string) {
  const enabled = new Set(availableModels().map((m) => m.id));
  return models
    .filter((m) => (isSubscriber(plan) ? m.id !== 'free' : m.id === 'free'))
    .map((m) => ({ id: m.id, name: m.name, tier: m.tier, available: enabled.has(m.id) }));
}
export function verifiedModelBilling() {
  const enabled = availableModels();
  return models.filter((m) => m.provider === 'openai').every((m) => enabled.includes(m));
}
const aliases: Record<string, string> = {
  quick: 'luna',
  balanced: 'sol',
  thoughtful: 'sol',
  deep: 'astra',
  haiku: 'luna',
};
export function selectModel(
  selection = 'auto',
  kind = 'chat',
  plan = 'free',
  prompt = '',
  credits = Infinity,
) {
  selection = aliases[selection] || selection;
  const paid = isSubscriber(plan);
  if (!paid && selection !== 'auto' && selection !== 'free')
    throw Object.assign(new Error('This model requires a Runly subscription'), { status: 403 });
  const enabled = availableModels().filter((m) => (paid ? m.id !== 'free' : m.id === 'free'));
  const complex =
    prompt.length > 6000 ||
    /\b(architect\w*|distributed|migrat\w*|concurren\w*|multi[- ]tenant|security audit|redesign the entire)\b/i.test(
      prompt,
    );
  const simple =
    prompt.length < 450 &&
    !complex &&
    (/\b(typo|rename|spelling|translate|summari[sz]e|rephrase)\b/i.test(prompt) ||
      (kind === 'chat' &&
        !/\b(code|implement|debug|build|design|refactor|api|function|error)\b/i.test(prompt)));
  const route = credits < 6 || simple ? 'luna' : complex && credits >= 20 ? 'astra' : 'sol';
  const configured =
    (kind === 'agent' ? process.env.RUNLY_AGENT_MODEL : process.env.RUNLY_CHAT_MODEL)?.trim() || '';
  const preferred = aliases[configured] || configured;
  const candidates =
    selection === 'auto'
      ? paid
        ? [preferred, route, 'sol', 'luna', 'astra']
        : ['free']
      : [selection];
  const model = candidates.map((id) => enabled.find((m) => m.id === id)).find(Boolean);
  if (!model)
    throw Object.assign(
      new Error('The selected AI model is unavailable. Your conversation is saved.'),
      { status: 503 },
    );
  return model;
}
export function providerStatuses() {
  return [
    {
      id: 'openai',
      name: 'OpenAI',
      configured: verifiedModelBilling(),
      capabilities: ['Text', 'Code', 'Images'],
    },
    {
      id: 'anthropic',
      name: 'Anthropic',
      configured: !!credential('ANTHROPIC_API_KEY'),
      capabilities: ['Text', 'Code'],
    },
    {
      id: 'google',
      name: 'Google',
      configured: !!credential('GEMINI_API_KEY'),
      capabilities: ['Text', 'Code', 'Images'],
    },
    {
      id: 'opencode',
      name: 'OpenCode',
      configured: !!credential('OPENCODE_API_KEY'),
      capabilities: ['Text', 'Code'],
    },
    {
      id: 'fal',
      name: 'Kling 4.0 via fal',
      configured: !!credential('FAL_KEY'),
      capabilities: ['Video'],
    },
    {
      id: 'xai',
      name: 'xAI',
      configured: !!credential('XAI_API_KEY') && !!process.env.XAI_MODEL,
      capabilities: ['Text', 'Code'],
    },
    {
      id: 'moonshot',
      name: 'Moonshot',
      configured: !!credential('MOONSHOT_API_KEY') && !!process.env.MOONSHOT_MODEL,
      capabilities: ['Text', 'Code'],
    },
    {
      id: 'runway',
      name: 'Runway',
      configured: !!process.env.RUNWAYML_API_SECRET,
      capabilities: ['Video'],
    },
    {
      id: 'stripe',
      name: 'Stripe',
      configured:
        !!process.env.STRIPE_SECRET_KEY &&
        Object.keys(process.env).some(
          (k) => /^STRIPE_RUNLY_(PRO|MAX|ULTRA)_PRICE_ID$/.test(k) && !!process.env[k],
        ) &&
        !!process.env.STRIPE_WEBHOOK_SECRET,
      capabilities: ['Subscriptions'],
    },
  ];
}
