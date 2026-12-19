import { monthlyBudget } from '../shared/subscriptions.js';
import { credential } from './policy.js';
export type ModelSpec = {
  id: string;
  provider: string;
  model: string;
  tier: 'economy' | 'standard' | 'premium';
  input: number;
  output: number;
  key: string;
};
export const models: ModelSpec[] = [
  {
    id: 'balanced',
    provider: 'openai',
    model: process.env.OPENAI_MODEL || 'gpt-6.2-sol',
    tier: 'standard',
    input: 2,
    output: 10,
    key: 'OPENAI_API_KEY',
  },
  {
    id: 'quick',
    provider: 'openai',
    model: process.env.OPENAI_ECONOMY_MODEL || 'gpt-6-luna',
    tier: 'economy',
    input: 0.1,
    output: 0.5,
    key: 'OPENAI_API_KEY',
  },
  {
    id: 'thoughtful',
    provider: 'anthropic',
    model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
    tier: 'standard',
    input: 2,
    output: 10,
    key: 'ANTHROPIC_API_KEY',
  },
  {
    id: 'deep',
    provider: 'anthropic',
    model: process.env.ANTHROPIC_PREMIUM_MODEL || 'claude-opus-5-5',
    tier: 'premium',
    input: 4,
    output: 20,
    key: 'ANTHROPIC_API_KEY',
  },
  {
    id: 'versatile',
    provider: 'google',
    model: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
    tier: 'standard',
    input: 0,
    output: 0,
    key: 'GEMINI_API_KEY',
  },
  {
    id: 'grok',
    provider: 'xai',
    model: process.env.XAI_MODEL || '',
    tier: 'standard',
    input: 0,
    output: 0,
    key: 'XAI_API_KEY',
  },
  {
    id: 'kimi',
    provider: 'moonshot',
    model: process.env.MOONSHOT_MODEL || '',
    tier: 'standard',
    input: 0,
    output: 0,
    key: 'MOONSHOT_API_KEY',
  },
  {
    id: 'opencode',
    provider: 'opencode',
    model: 'claude-haiku-5-5',
    tier: 'economy',
    input: 0.1,
    output: 0.5,
    key: 'OPENCODE_API_KEY',
  },
  {
    id: 'haiku',
    provider: 'anthropic',
    model: 'claude-haiku-5-5',
    tier: 'economy',
    input: 0.1,
    output: 0.5,
    key: 'ANTHROPIC_API_KEY',
  },
];
export const plans = {
  free: { name: 'Personal', monthlyCredits: 0, premium: false },
  starter: { name: 'Plus', monthlyCredits: monthlyBudget.starter * 100, premium: false },
  studio: { name: 'Pro', monthlyCredits: monthlyBudget.studio * 100, premium: true },
  pro: { name: 'Max', monthlyCredits: monthlyBudget.pro * 100, premium: true },
  local: { name: 'Local workspace', monthlyCredits: 0, premium: true },
};
export const operationCredits = { chat: 10, agent: 120, image: 30, video: 180 };
export function availableModels() {
  const disabled = (process.env.RUNLY_DISABLED_MODELS || '').split(',').map((id) => id.trim());
  return models.filter((m) => !disabled.includes(m.id) && m.model && credential(m.key));
}
export function selectModel(
  selection = 'auto',
  kind = 'chat',
  plan = 'free',
  prompt = '',
  credits = Infinity,
) {
  const enabled = availableModels();
  const preferred =
    (kind === 'agent' ? process.env.RUNLY_AGENT_MODEL : process.env.RUNLY_CHAT_MODEL)?.trim() || '';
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
  const route = credits < 6 || simple ? 'haiku' : complex && credits >= 20 ? 'deep' : 'thoughtful';
  const candidates =
    selection === 'auto'
      ? kind === 'agent'
        ? [preferred, route, 'thoughtful', 'haiku', 'balanced', 'versatile', 'opencode']
        : [preferred, route, 'thoughtful', 'haiku', 'quick', 'balanced', 'versatile', 'opencode']
      : [selection];
  const model = candidates
    .map((id) =>
      enabled.find(
        (m) =>
          m.id === id &&
          (selection !== 'auto' ||
            m.tier !== 'premium' ||
            plans[plan as keyof typeof plans]?.premium),
      ),
    )
    .find(Boolean);
  if (!model)
    throw Object.assign(
      new Error('Runly’s AI service is temporarily unavailable. Your conversation is saved'),
      {
        status: 503,
      },
    );
  if (model.tier === 'premium' && !plans[plan as keyof typeof plans]?.premium)
    throw Object.assign(new Error('This model requires Pro or Max'), { status: 403 });
  return model;
}
export function providerStatuses() {
  return [
    {
      id: 'openai',
      name: 'OpenAI',
      configured: !!credential('OPENAI_API_KEY'),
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
      id: 'e2b',
      name: 'E2B',
      configured: !!process.env.E2B_API_KEY,
      capabilities: ['Isolated execution'],
    },
    {
      id: 'stripe',
      name: 'Stripe',
      configured:
        !!process.env.STRIPE_SECRET_KEY &&
        Object.keys(process.env).some(
          (k) =>
            /^STRIPE_(STARTER|STUDIO|PRO)(_QUARTERLY|_ANNUAL)?_PRICE_ID$/.test(k) &&
            !!process.env[k],
        ) &&
        !!process.env.STRIPE_WEBHOOK_SECRET,
      capabilities: ['Subscriptions'],
    },
  ];
}
