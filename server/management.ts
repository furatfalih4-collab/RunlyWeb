import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, transaction, audit } from './db.js';
import { encrypt, vaultReady } from './vault.js';
import { policy, put, policySchema, setting, credential, fail } from './policy.js';
import { models } from './registry.js';
import { subscriptions } from '../shared/subscriptions.js';
import { stripePrice, stripeClient } from './billing.js';

export const management = Router();
const disabled = () => setting<string[]>('disabled', []);
management.get('/management', (_req, res) => {
  const hidden = disabled();
  res.set('Cache-Control', 'no-store').json({
    policy: policy(),
    preferred: { chat: setting('preferred.chat', ''), agent: setting('preferred.agent', '') },
    vault: vaultReady(),
    models: models.map(({ id, provider, model, tier, key }) => ({
      id,
      model,
      tier,
      provider,
      enabled: !hidden.includes(id),
      configured: !!credential(key),
      override: !!one('SELECT 1 FROM provider_secrets WHERE provider=?', key),
    })),
    users: all(
      'SELECT id,name,email,role,credits,daily_limit,suspended,plan,stripe_customer IS NOT NULL AS billed FROM users ORDER BY created_at DESC',
    ),
    resources: all(
      "SELECT p.id,p.name,u.email owner,'project' kind,p.archived,p.updated_at FROM projects p JOIN users u ON u.id=p.owner_id WHERE p.is_workspace=0 UNION ALL SELECT c.id,c.name,u.email,'chat',c.archived,c.updated_at FROM chats c JOIN users u ON u.id=c.owner_id ORDER BY updated_at DESC",
    ),
    audit: all(
      'SELECT a.*,u.email actor FROM audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC,a.rowid DESC LIMIT 250',
    ),
  });
});
const change = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('route'), kind: z.enum(['chat', 'agent']), id: z.string() }),
  z.strictObject({ action: z.literal('system'), policy: policySchema }),
  z.strictObject({
    action: z.literal('account'),
    id: z.string(),
    suspended: z.boolean(),
    limit: z.number().int().min(0).max(100000000).nullable(),
  }),
  z.strictObject({ action: z.literal('revoke'), id: z.string() }),
  z.strictObject({
    action: z.literal('archive'),
    kind: z.enum(['project', 'chat']),
    id: z.string(),
    archived: z.boolean(),
  }),
  z.strictObject({ action: z.literal('model'), id: z.string(), enabled: z.boolean() }),
  z.strictObject({
    action: z.literal('credential'),
    provider: z.string(),
    secret: z.string().trim().min(8).max(4096).regex(/^\S+$/).nullable(),
  }),
]);
management.post('/management', (req, res) => {
  const b = change.parse(req.body);
  transaction(() => {
    const record = (event: string, target: string) => audit(req.user.id, 'admin.' + event, target);
    switch (b.action) {
      case 'system': {
        const before = policy();
        put('policy', b.policy);
        for (const key of Object.keys(before) as (keyof typeof before)[])
          if (b.policy[key] !== before[key])
            record(
              'system.' + key,
              key === 'announcement'
                ? b.policy[key]
                  ? 'published'
                  : 'cleared'
                : String(b.policy[key]),
            );
        break;
      }
      case 'account':
      case 'revoke': {
        const u = one('SELECT * FROM users WHERE id=?', b.id);
        if (!u) fail('Unknown account', 404);
        if (b.action === 'account') {
          if (u.role === 'admin' && b.suspended)
            fail('Administrator accounts cannot be suspended here', 403);
          run(
            'UPDATE users SET suspended=?,daily_limit=? WHERE id=?',
            Number(b.suspended),
            b.limit,
            b.id,
          );
          record(
            'account.' +
              (b.suspended ? 'suspended' : 'active') +
              '.limit.' +
              (b.limit ?? 'inherit'),
            b.id,
          );
        }
        if (b.action === 'revoke' || b.suspended) {
          if (b.id === req.user.id) fail('Use Sign out for your own session');
          run('DELETE FROM sessions WHERE user_id=?', b.id);
          record('sessions.revoke', b.id);
        }
        break;
      }
      case 'archive': {
        const table = b.kind === 'project' ? 'projects' : 'chats';
        const result = run(
          'UPDATE ' +
            table +
            ' SET archived=? WHERE id=?' +
            (b.kind === 'project' ? ' AND is_workspace=0' : ''),
          Number(b.archived),
          b.id,
        );
        if (!result.changes) fail('Item not found', 404);
        record(b.kind + (b.archived ? '.archive' : '.restore'), b.id);
        break;
      }
      case 'route': {
        if (
          b.id &&
          !models.some(
            (m) =>
              m.id === b.id &&
              m.tier !== 'premium' &&
              m.model &&
              credential(m.key) &&
              !disabled().includes(m.id),
          )
        )
          fail('Select an available non-premium model');
        put('preferred.' + b.kind, b.id);
        record('route.' + b.kind, b.id || 'default');
        break;
      }
      case 'model': {
        if (!models.some((m) => m.id === b.id)) fail('Unknown model');
        const ids = new Set(disabled());
        if (b.enabled) ids.delete(b.id);
        else {
          ids.add(b.id);
          for (const kind of ['chat', 'agent'])
            if (setting<string>('preferred.' + kind, '') === b.id) put('preferred.' + kind, '');
        }
        put('disabled', [...ids]);
        record('model.' + (b.enabled ? 'enable' : 'disable'), b.id);
        break;
      }
      case 'credential': {
        const key = models.find((m) => m.provider === b.provider)?.key;
        if (!key) fail('Unsupported provider');
        if (b.secret === null) run('DELETE FROM provider_secrets WHERE provider=?', key);
        else {
          if (!vaultReady()) fail('Credential vault is locked', 409);
          run(
            'INSERT INTO provider_secrets VALUES(?,?) ON CONFLICT(provider) DO UPDATE SET ciphertext=excluded.ciphertext',
            key,
            encrypt({ key, value: b.secret }),
          );
        }
        record(b.secret ? 'credential.replace' : 'credential.remove', b.provider);
        break;
      }
    }
  });
  res.json({ ok: true });
});
async function subscription(id: string) {
  const user = one('SELECT stripe_customer,plan FROM users WHERE id=?', id);
  const customer = user?.stripe_customer;
  const price = stripePrice(subscriptions.find((p) => p.id === user?.plan)?.id ?? 'studio');
  if (!customer || !price) fail('No linked subscription', 409);
  const active = await stripeClient().subscriptions.list({
    customer,
    price,
    status: 'all',
    limit: 100,
  });
  const matches = active.data.filter((s) => ['active', 'trialing', 'past_due'].includes(s.status));
  if (matches.length !== 1) fail('A single active subscription is required', 409);
  return matches[0];
}
management.get('/subscription/:id', async (req, res) => {
  const sub = await subscription(String(req.params.id));
  res.json({ status: sub.status, cancelling: sub.cancel_at_period_end });
});
management.post('/subscription/:id', async (req, res) => {
  const id = String(req.params.id);
  const { cancel } = z.strictObject({ cancel: z.boolean() }).parse(req.body);
  const sub = await subscription(id);
  if (sub.cancel_at_period_end === cancel) fail('Subscription already updated', 409);
  if (req.user.role !== 'admin') fail('Administrator access required', 403);
  const action = 'admin.billing.' + (cancel ? 'cancelAtRenewal' : 'resume');
  audit(req.user.id, action + '.requested', id);
  try {
    const result = await stripeClient().subscriptions.update(sub.id, {
      cancel_at_period_end: cancel,
    });
    if (result.cancel_at_period_end !== cancel) throw Error('Unconfirmed');
    audit(req.user.id, action + '.confirmed', id);
    res.json({ ok: true });
  } catch {
    audit(req.user.id, action + '.unconfirmed', id);
    fail('Check the current subscription status before retrying', 502);
  }
});
