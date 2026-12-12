import { subscriptions, type Tier } from '../shared/subscriptions.js';
export function stripePrice(tier: Tier) {
  return process.env['STRIPE_' + tier.toUpperCase() + '_PRICE_ID'];
}
import Stripe from 'stripe';
import type { Request, Response } from 'express';
import { one, run, transaction, id } from './db.js';
import { grantCredits } from './auth.js';
import { plans } from './registry.js';
export const stripeClient = () => {
  if (!process.env.STRIPE_SECRET_KEY)
    throw Object.assign(new Error('Billing is not configured'), { status: 503 });
  return new Stripe(process.env.STRIPE_SECRET_KEY, { maxNetworkRetries: 1 });
};
export async function webhook(req: Request, res: Response) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    res.status(503).json({ error: 'Billing is not configured' });
    return;
  }
  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'] as string,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    res.status(400).json({ error: 'Invalid webhook signature' });
    return;
  }
  transaction(() => {
    if (one('SELECT id FROM webhook_events WHERE id=?', event.id)) return;
    const data = event.data.object as any;
    if (event.type === 'checkout.session.completed' && data.mode === 'subscription') {
      // The signed event confirms the session; entitlement is granted only by a paid invoice.
      if (data.client_reference_id)
        run(
          'UPDATE users SET stripe_customer=? WHERE id=? AND (stripe_customer IS NULL OR stripe_customer=?)',
          String(data.customer),
          data.client_reference_id,
          String(data.customer),
        );
    }
    if (event.type === 'invoice.paid' && data.amount_paid > 0) {
      const user = one('SELECT * FROM users WHERE stripe_customer=?', String(data.customer));
      const tier = subscriptions.find((plan) => {
        const price = stripePrice(plan.id);
        return (
          price &&
          data.lines?.data?.some(
            (line: any) => (line.pricing?.price_details?.price || line.price?.id) === price,
          )
        );
      })?.id;
      if (user && tier && !one('SELECT id FROM ledger WHERE reference=?', 'invoice:' + data.id)) {
        grantCredits(
          user.id,
          plans[tier].monthlyCredits,
          'Subscription credits',
          'invoice:' + data.id,
        );
        run(
          'INSERT INTO revenue VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING',
          id(),
          user.id,
          data.id,
          data.amount_paid,
          data.currency || 'usd',
          Date.now(),
        );
        run('UPDATE users SET plan=? WHERE id=?', tier, user.id);
      }
    }
    if (event.type === 'customer.subscription.deleted')
      run('UPDATE users SET plan=? WHERE stripe_customer=?', 'free', String(data.customer));
    run('INSERT INTO webhook_events VALUES(?,?)', event.id, Date.now());
  });
  res.json({ received: true });
}
