import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ArrowUpRight } from 'lucide-react';
import { monthlyBudget, subscriptions, type Tier, type Interval } from '../../shared/subscriptions';
import { post } from '../api';
import { useApp } from '../App';
import './pricing.css';

type Offer = (typeof subscriptions)[number] & { available: Interval[] };

export function Pricing({ waiting }: { waiting: boolean }) {
  const app = useApp();
  const plans: Offer[] =
    app?.config.checkoutPlans ?? subscriptions.map((plan) => ({ ...plan, available: [] }));
  const subscribed = plans.some((p) => p.id === app?.user.plan);
  const [busy, setBusy] = useState<Tier | 'free'>();
  const [error, setError] = useState('');
  const target = new URLSearchParams(location.search).get('account');
  if (target && target !== 'local' && app && app.user.id !== target)
    return (
      <section className="plan-page">
        <h1>Different account</h1>
        <p>Sign in with the account linked to your Runly app before upgrading.</p>
        <Link className="button" to="/account">
          Review account
        </Link>
      </section>
    );

  async function checkout(plan: Tier | 'free') {
    setBusy(plan);
    setError('');
    try {
      const result = await post(
        subscribed ? '/billing/portal' : '/billing/checkout',
        subscribed ? {} : { plan, interval: 'monthly' },
      );
      window.location.assign(result.url);
    } catch (e) {
      setError((e as Error).message);
      setBusy(undefined);
    }
  }

  const tiers = [
    {
      id: 'free' as const,
      name: 'Free',
      dollars: 0,
      available: [] as Interval[],
      detail: 'No credit card required.',
    },
    ...plans,
  ];
  return (
    <section className="plan-page plan-monthly" aria-labelledby="rates">
      <header className="plan-intro">
        <h1 id="rates">Make room for your ideas.</h1>
        <p>One allowance for AI across every project. Choose the plan that fits your work.</p>
      </header>
      <div className="plan-lineup" aria-live="polite">
        {tiers.map((plan) => {
          const free = plan.id === 'free';
          const current = app?.user.plan === plan.id;
          const canBill =
            !!app &&
            !app.localMode &&
            app.config.billing &&
            (subscribed || (!free && plan.available.includes('monthly')));
          const benefits = free
            ? [
                'Runly-hosted open-source AI',
                'Unlimited local sandbox execution',
                'Credits that never expire',
                'Earn credits from verified sponsor impressions',
              ]
            : [
                '$' + monthlyBudget[plan.id] + ' monthly shared AI usage',
                'Access to Luna, Sol and Astra when available',
                'Unlimited local sandbox execution',
                'No automatic overage charges',
              ];
          return (
            <article key={plan.id} data-plan={plan.id}>
              <h2>
                {plan.name}
                {current && <small>Current plan</small>}
              </h2>
              <div className="plan-amount">
                <div className="rate">
                  <strong>${plan.dollars}</strong>
                  <span> / month</span>
                </div>
                <p>{plan.detail}</p>
              </div>
              <div className="benefits">
                <ul>
                  {benefits.map((benefit) => (
                    <li key={benefit}>
                      <span>
                        <Check size={15} />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>
              </div>
              {waiting ? (
                <Link className="plan-cta" to="/">
                  View my waitlist spot
                </Link>
              ) : !app ? (
                <Link className="plan-cta" to="/login" state={{ from: '/pricing' }}>
                  {free ? 'Get started' : 'Sign in to choose'} <ArrowUpRight size={15} />
                </Link>
              ) : free && !subscribed ? (
                <Link className="plan-cta" to="/usage">
                  View usage
                </Link>
              ) : canBill ? (
                <button
                  className="plan-cta"
                  onClick={() => void checkout(plan.id)}
                  disabled={!!busy}
                >
                  {busy === plan.id
                    ? 'Opening billing…'
                    : current
                      ? 'Manage subscription'
                      : subscribed
                        ? 'Change plan'
                        : 'Subscribe'}
                </button>
              ) : (
                <button className="plan-cta" disabled>
                  Unavailable
                </button>
              )}
            </article>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="plan-caption">
        Prices in USD. Paid plans renew monthly until canceled. AI models may be unavailable until
        their providers are connected.
      </p>
    </section>
  );
}
