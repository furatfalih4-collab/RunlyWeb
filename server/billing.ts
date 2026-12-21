import {
  subscriptions,
  monthlyBudget,
  intervals,
  rate,
  type Interval,
  type Tier,
} from '../shared/subscriptions.js';
const paidNames = { starter: 'PRO', studio: 'MAX', pro: 'ULTRA' } as const;
export function stripePrice(tier: Tier, interval: Interval = 'monthly') {
  if (interval !== 'monthly') return undefined;
  return process.env['STRIPE_RUNLY_' + paidNames[tier] + '_PRICE_ID'];
}
const oldBudget = { starter: 25, studio: 50, pro: 85 };
const oldDollars = { starter: 30, studio: 60, pro: 100 };
export function priceTerms() {
  return subscriptions.flatMap((plan) => [
    {
      plan,
      interval: 'monthly' as Interval,
      price: stripePrice(plan.id),
      dollars: plan.dollars,
      allowance: monthlyBudget[plan.id],
    },
    ...intervals.map((interval) => ({
      plan,
      interval,
      price:
        process.env[
          'STRIPE_' +
            plan.id.toUpperCase() +
            (interval === 'monthly' ? '' : '_' + interval.toUpperCase()) +
            '_PRICE_ID'
        ],
      dollars: oldDollars[plan.id],
      allowance: oldBudget[plan.id],
    })),
  ]);
}
import Stripe from 'stripe';
import type { Request, Response } from 'express';
import { one, run, transaction, id } from './db.js';
import { activateTerm, cancelTerm, monthFrom, refundInvoice, USD } from './budget.js';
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
  if (one('SELECT id FROM webhook_events WHERE id=?', event.id)) {
    res.json({ received: true });
    return;
  }
  let refundedInvoice: string | null = null;
  const object = event.data.object as any;
  if (event.type === 'charge.refunded') {
    refundedInvoice =
      typeof object.invoice === 'string' ? object.invoice : (object.invoice?.id ?? null);
    if (!refundedInvoice && object.payment_intent) {
      // Stripe's newer API associates payments with invoices through Invoice Payments.
      const list = (stripeClient() as any).invoicePayments;
      if (!list) throw new Error('Stripe invoice payment API is unavailable.');
      const payments = await list.list({
        payment: {
          type: 'payment_intent',
          payment_intent:
            typeof object.payment_intent === 'string'
              ? object.payment_intent
              : object.payment_intent.id,
        },
        limit: 10,
      });
      const invoices = [
        ...new Set(
          payments.data
            .map((p: any) => (typeof p.invoice === 'string' ? p.invoice : p.invoice?.id))
            .filter(Boolean),
        ),
      ];
      if (invoices.length === 1) refundedInvoice = String(invoices[0]);
    }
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
      const line = data.lines?.data?.filter(
        (line: any) =>
          !line.proration &&
          !line.parent?.subscription_item_details?.proration &&
          (line.amount === undefined || line.amount > 0),
      );
      const purchased = priceTerms().filter(
        ({ price }) =>
          price &&
          line?.some((l: any) => (l.pricing?.price_details?.price || l.price?.id) === price),
      );
      const tier = purchased.length === 1 ? purchased[0].plan.id : undefined;
      if (
        user &&
        tier &&
        !one('SELECT id FROM revenue WHERE invoice_id=?', data.id) &&
        !one('SELECT id FROM ledger WHERE reference=?', 'invoice:' + data.id)
      ) {
        const item = line.find(
          (l: any) => (l.pricing?.price_details?.price || l.price?.id) === purchased[0].price,
        );
        const months = rate(purchased[0].dollars, purchased[0].interval).months;
        const issued = event.created ? event.created * 1000 : Date.now();
        const start = item.period?.start ? item.period.start * 1000 : issued;
        const end = item.period?.end ? item.period.end * 1000 : monthFrom(start, months);
        run(
          'INSERT INTO revenue VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING',
          id(),
          user.id,
          data.id,
          data.amount_paid,
          data.currency || 'usd',
          Date.now(),
        );
        activateTerm(
          user.id,
          tier,
          months,
          data.id,
          data.parent?.subscription_details?.subscription ?? data.subscription ?? null,
          start,
          end,
          issued,
          purchased[0].allowance * USD,
        );
      }
    }
    if (refundedInvoice && event.type === 'charge.refunded') {
      refundInvoice(refundedInvoice, data.amount_refunded, event.created * 1000 || Date.now());
    }
    if (event.type === 'customer.subscription.deleted') {
      const user = one('SELECT id FROM users WHERE stripe_customer=?', String(data.customer));
      if (user) cancelTerm(user.id, data.id, data.ended_at ? data.ended_at * 1000 : Date.now());
    }
    run('INSERT INTO webhook_events VALUES(?,?)', event.id, Date.now());
  });
  res.json({ received: true });
}
