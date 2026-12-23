import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowRight, Check, CircleAlert, LoaderCircle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { errorMessage, type Plan } from './api';

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="Runly home">
      <Brand />
    </Link>
  );
}
export function Brand() {
  return (
    <>
      <img src="/brand/runly-tab.svg" width="32" height="32" alt="" />
      <span>
        runly<span className="brand-dot">.</span>
      </span>
    </>
  );
}
/** A headline that settles in word by word. `quiet` is the softer second half. */
export function Words({ text, quiet }: { text: string; quiet?: string }) {
  const lead = text.split(' ');
  const word = (value: string, index: number) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span className="word" style={{ '--i': index } as CSSProperties}>
        {value}
      </span>
    </Fragment>
  );
  return (
    <>
      {lead.map(word)}
      {quiet && <em>{quiet.split(' ').map((value, i) => word(value, lead.length + i))}</em>}
    </>
  );
}
export function ActionLink({
  to,
  children,
  secondary = false,
}: {
  to: string;
  children: ReactNode;
  secondary?: boolean;
}) {
  return (
    <Link to={to} className={secondary ? 'btn btn-secondary' : 'btn btn-primary'}>
      {children}
    </Link>
  );
}
export function Spinner({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle size={18} className="spinner" aria-hidden />
      {children}
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <CircleAlert size={19} aria-hidden />
      <span>{message}</span>
      {retry && (
        <button className="text-button" onClick={retry}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}
export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  dependencies: unknown[] = [],
) {
  const [value, setValue] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError(null);
    setValue(null);
    load(abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setValue(data);
      })
      .catch((error) => {
        if (!abort.signal.aborted) setError(errorMessage(error));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
    // The caller specifies dependencies for the loader.
  }, [...dependencies, revision]);
  return { value, loading, error, retry: () => setRevision((item) => item + 1) };
}
export const number = (value: number) => Intl.NumberFormat('en-US').format(value);
export function price(plan: Plan) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: plan.currency.toUpperCase(),
    minimumFractionDigits: 0,
  }).format(plan.monthly_price_cents / 100);
}
// The public plan uses the original USD allowance. Account balances stay in credits.
const monthlyUsage = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 6,
});

// Keep the API's benefits while using the same names as the desktop app.
const benefitLabels: Record<string, string> = {
  'Manual editors': 'All editors',
  'Earn economy credits': 'Earn Chips for basic models',
  'Premium and economy models': 'All AI models',
};

export function PlanCard({
  plan,
  current,
  selected,
  pending,
  disabled,
  onSelect,
  fit,
  share,
}: {
  plan: Plan;
  current?: boolean;
  selected?: boolean;
  pending?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  /** The plan that matches the visitor's estimate. */
  fit?: boolean;
  /** This plan's AI usage next to the largest plan, from 0 to 1. */
  share?: number;
}) {
  const tier = ({ free: 1, starter: 2, studio: 3, pro: 4 } as Record<string, number>)[plan.id] ?? 1;
  const download = plan.id === 'free' && !current;
  const features = plan.features.filter(
    (item) => !plan.monthly_credits || item !== 'Monthly AI credits',
  );
  return (
    <article
      data-reveal
      data-tier={tier}
      data-fit={fit}
      className={`plan-card${selected ? ' selected-plan' : ''}`}
    >
      <div className="plan-head">
        <h3>{plan.name}</h3>
        {selected && !current && <span className="pill">Selected</span>}
      </div>
      <div className="price">
        {price(plan)}
        <span>/ month</span>
      </div>
      <p
        className="plan-credit"
        title={
          plan.monthly_credits ? number(plan.monthly_credits) + ' credits per month' : undefined
        }
      >
        {plan.monthly_credits
          ? monthlyUsage.format(plan.monthly_credits / 1_000_000) + ' in AI usage'
          : plan.id === 'free'
            ? 'No card required'
            : 'No monthly credits'}
      </p>
      {share !== undefined && (
        <i className="usage-meter" aria-hidden style={{ '--share': share } as CSSProperties} />
      )}
      <ul className="feature-list">
        {features.map((feature, i) => (
          <li key={`${feature}-${i}`}>
            <Check size={16} aria-hidden />
            {benefitLabels[feature] ?? feature}
          </li>
        ))}
      </ul>
      {onSelect ? (
        <button
          className="btn btn-primary plan-action"
          disabled={current || pending || disabled}
          onClick={onSelect}
        >
          {pending && <LoaderCircle className="spinner" size={16} />}{' '}
          {current
            ? 'Current plan'
            : pending
              ? 'Opening billing…'
              : plan.monthly_price_cents === 0
                ? 'Manage subscription'
                : 'Choose ' + plan.name}
          {!current && !pending && <ArrowRight size={16} />}
        </button>
      ) : (
        <Link
          className="btn btn-primary plan-action"
          to={download ? '/download' : `/account/billing?plan=${encodeURIComponent(plan.id)}`}
        >
          {current ? 'Manage plan' : download ? 'Download free' : 'Choose ' + plan.name}
          <ArrowRight size={16} />
        </Link>
      )}
    </article>
  );
}
