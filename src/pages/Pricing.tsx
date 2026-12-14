import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Gift, Layers, PanelTop, Code2, Globe, MousePointer2 } from 'lucide-react';
import { gsap } from 'gsap';
import {
  intervals,
  rate,
  type Tier,
  type Interval,
  type subscriptions,
} from '../../shared/subscriptions';
import { post } from '../api';
import { useApp } from '../App';
import './pricing.css';

type Offer = (typeof subscriptions)[number] & { available: Interval[] };
const benefits = {
  starter: [
    'Standard AI models',
    'Build websites and apps',
    'Shared project files and instructions',
    'Live previews and source export',
  ],
  studio: [
    'Premium models',
    'Twice the usage of Plus',
    'More room for longer builds',
    'All Plus tools and previews',
  ],
  pro: ['Our largest usage allowance for frequent builds across projects'],
};
const labels = { monthly: 'Monthly', quarterly: 'Quarterly', annual: 'Annual' };
const money = (cents: number) => '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
function Blueprint() {
  return (
    <div className="blueprint" aria-hidden>
      <div>
        <PanelTop />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div>
        <Globe />
        <span>Preview</span>
        <Code2 />
        <Layers />
      </div>
      <MousePointer2 fill="white" />
    </div>
  );
}

export function Pricing() {
  const { config, user, localMode } = useApp();
  const plans: Offer[] = config.checkoutPlans;
  const subscribed = plans.some((p) => p.id === user.plan);
  const [interval, choose] = useState<Interval>('annual');
  const [busy, setBusy] = useState<Tier>();
  const [error, setError] = useState('');
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    if (el.closest('[data-reduce=true]')) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const tl = gsap.timeline({
        defaults: { ease: 'power3.out', clearProps: 'transform,opacity' },
      });
      tl.from(el.querySelectorAll('.plan-intro>*'), {
        y: 10,
        opacity: 0,
        duration: 0.45,
        stagger: 0.045,
      })
        .from(
          el.querySelectorAll('article'),
          { y: 18, opacity: 0, duration: 0.5, stagger: 0.065 },
          0.12,
        )
        .from(
          el.querySelectorAll('.blueprint>div'),
          { y: 24, opacity: 0, duration: 0.6, stagger: 0.1 },
          0.45,
        );
    });
    return () => mm.revert();
  }, []);
  async function checkout(plan: Tier) {
    setBusy(plan);
    setError('');
    try {
      const result = await post(
        subscribed ? '/billing/portal' : '/billing/checkout',
        subscribed ? {} : { plan, interval },
      );
      window.location.assign(result.url);
    } catch (e) {
      setError((e as Error).message);
      setBusy(undefined);
    }
  }
  return (
    <section ref={root} className="plan-page" aria-labelledby="rates">
      <header className="plan-intro">
        <div className="savings">
          <span>
            <Gift />
            Annual savings
          </span>
          Up to 20% off
        </div>
        <h1 id="rates">Choose your plan.</h1>
        <p>
          Build a site, launch an app or bring several projects together. Choose how often you want
          to pay.
        </p>
        <div
          className="period"
          role="group"
          aria-label="Billing period"
          style={{ '--position': intervals.indexOf(interval) } as React.CSSProperties}
        >
          {intervals.map((i) => (
            <button
              key={i}
              disabled={!!busy}
              onClick={() => {
                choose(i);
                setError('');
              }}
              aria-pressed={interval === i}
              aria-label={labels[i]}
            >
              {labels[i]}
              {i !== 'monthly' && <small>−{rate(0, i).discount}%</small>}
            </button>
          ))}
        </div>
      </header>
      <div className="plan-lineup" aria-live="polite">
        {plans.map((plan) => {
          const { total, perMonth, months, discount } = rate(plan.dollars, interval);
          const ready =
            !localMode && config.billing && (subscribed || plan.available.includes(interval));
          return (
            <article key={plan.id} data-plan={plan.id}>
              <h2>
                {plan.name}
                {user.plan === plan.id ? (
                  <small>Current plan</small>
                ) : plan.id === 'pro' ? (
                  <small>Highest usage</small>
                ) : null}
              </h2>
              <div className="plan-amount" key={interval}>
                <div className="rate">
                  {discount > 0 && <s>{money(plan.dollars * 100)}</s>}
                  <strong>{money(perMonth)}</strong> / month
                </div>
                <p>
                  Billed {money(total)}{' '}
                  {months === 1 ? 'monthly' : months === 3 ? 'quarterly' : 'yearly'}
                </p>
              </div>
              <div className="benefits">
                {plan.id !== 'starter' && (
                  <p>Everything in {plan.id === 'studio' ? 'Plus' : 'Pro'}, plus</p>
                )}
                <ul>
                  {benefits[plan.id].map((f) => (
                    <li key={f}>
                      <span>
                        <Check />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              {plan.id === 'pro' && <Blueprint />}
              {ready ? (
                <button
                  className="plan-cta"
                  onClick={() => void checkout(plan.id)}
                  disabled={!!busy}
                >
                  {busy === plan.id
                    ? 'Opening billing…'
                    : subscribed
                      ? 'Manage subscription'
                      : 'Subscribe'}
                </button>
              ) : (
                <Link className="plan-cta" to="/usage">
                  View usage &amp; billing
                </Link>
              )}
            </article>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="plan-caption">
        {localMode || !config.billing
          ? 'Plan preview only. Checkout is unavailable in this workspace.'
          : !subscribed && !plans.every((p) => p.available.includes(interval))
            ? 'Checkout is available only for plans marked Subscribe.'
            : 'Prices in USD. Subscriptions renew automatically until canceled.'}
      </p>
    </section>
  );
}
