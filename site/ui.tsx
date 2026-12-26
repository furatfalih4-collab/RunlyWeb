import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowRight, Check, CircleAlert, LoaderCircle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { errorMessage, type Plan } from './api';
import { useGlide } from './motion';
import { familyOf, timesOf } from './plan-sizes';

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
/** Large allowances read better in words: 17 million, not 17,000,000. */
export const credits = (value: number) =>
  value >= 1_000_000
    ? Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value / 1_000_000) +
      ' million'
    : number(value);

// Keep the API's benefits while using the same names as the desktop app.
const benefitLabels: Record<string, string> = {
  'Manual editors': 'All editors',
  'Earn economy credits': 'Earn Chips for basic models',
  'Premium and economy models': 'All AI models',
};

/** What each published plan adds. Shown on Pricing, where there is room to explain. */
const planDetails: Record<string, { line: string; intro: string; more: string[] }> = {
  free: {
    line: 'Create and edit on your own computer.',
    intro: 'Includes',
    more: [
      'Runtime, Afterburn and Prism',
      'Live preview for local projects',
      'Works offline, no account needed',
    ],
  },
  starter: {
    line: 'AI for steady, everyday work.',
    intro: 'Everything in Free, plus',
    more: ['Claude and ChatGPT in one chat', 'Effort control for each task', 'Agents and skills'],
  },
  studio: {
    line: 'More room for bigger projects.',
    intro: 'Everything in Pro, plus',
    more: ['Room for longer conversations', 'More work with the largest models'],
  },
  pro: {
    line: 'The most credits Runly offers.',
    intro: 'Everything in Max, plus',
    more: ['The largest monthly allowance', 'Room for several projects at once'],
  },
};

export function PlanCard({
  plan,
  current,
  selected,
  pending,
  disabled,
  onSelect,
  compareTo,
  share,
  sizes = [],
  onSize,
}: {
  plan: Plan;
  current?: boolean;
  selected?: boolean;
  pending?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  /** The smallest paid plan. Set on Pricing to describe this one next to it. */
  compareTo?: Plan;
  /** This plan's credits next to the largest plan, from 0 to 1. */
  share?: number;
  /** Every size this plan comes in, itself included. */
  sizes?: Plan[];
  onSize?: (plan: Plan) => void;
}) {
  const family = familyOf(plan.id);
  const tier = ({ free: 1, starter: 2, studio: 3, pro: 4 } as Record<string, number>)[family] ?? 1;
  const track = useRef<HTMLDivElement>(null);
  useGlide(track, plan.id);
  const download = plan.id === 'free' && !current;
  const details = share === undefined ? undefined : planDetails[family];
  const features = plan.features
    .filter((item) => !plan.monthly_credits || item !== 'Monthly AI credits')
    .map((item) => benefitLabels[item] ?? item)
    // "Everything in Pro, plus" already covers what the smaller plan has.
    .filter(
      (item) =>
        !details || !(tier > 2 ? ['All editors', 'All AI models'] : ['All editors']).includes(item),
    );
  const times = compareTo?.monthly_credits
    ? Math.round(plan.monthly_credits / compareTo.monthly_credits)
    : 0;
  return (
    <article
      data-reveal
      data-tier={tier}
      className={`plan-card${selected ? ' selected-plan' : ''}`}
    >
      <div className="plan-head">
        <h3>{plan.name}</h3>
        {selected && !current && <span className="pill">Selected</span>}
        {details && current && <span className="pill">Your plan</span>}
      </div>
      {details && <p className="plan-line">{details.line}</p>}
      <div className="price">
        <b className="rolling" key={plan.id}>
          {price(plan)}
        </b>
        <span>/ month</span>
      </div>
      <p className="plan-credit">
        {plan.monthly_credits
          ? credits(plan.monthly_credits) + ' credits a month'
          : plan.id === 'free'
            ? 'No card required'
            : 'No monthly credits'}
      </p>
      {share !== undefined && (
        <>
          <i className="usage-meter" aria-hidden style={{ '--share': share } as CSSProperties} />
          <p className="plan-times">
            {!plan.monthly_credits
              ? 'Earn Chips instead'
              : times > 1
                ? 'About ' + times + ' times the credits of ' + compareTo!.name
                : 'Renews every month'}
          </p>
        </>
      )}
      {share !== undefined && (
        <div className="plan-sizes">
          {sizes.length > 1 && (
            <div className="segments" role="group" aria-label={plan.name + ' size'} ref={track}>
              <span className="glide" aria-hidden />
              {sizes.map((size) => (
                <button
                  type="button"
                  key={size.id}
                  aria-pressed={size.id === plan.id}
                  aria-label={size.name + ', ' + price(size) + ' a month'}
                  onClick={() => onSize?.(size)}
                >
                  {'x' + timesOf(size.id)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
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
                ? 'Move to Free'
                : 'Choose ' + plan.name}
          {!current && !pending && <ArrowRight size={16} />}
        </button>
      ) : (
        <Link
          className="btn btn-primary plan-action"
          to={download ? '/download' : `/account/billing?plan=${encodeURIComponent(plan.id)}`}
        >
          {current ? 'Manage plan' : download ? 'Download free' : 'Choose ' + plan.name}
        </Link>
      )}
      {details && <p className="plan-intro">{details.intro}</p>}
      <ul className="feature-list">
        {[...features, ...(details?.more ?? [])].map((feature, i) => (
          <li key={`${feature}-${i}`}>
            <Check size={16} aria-hidden />
            {feature}
          </li>
        ))}
      </ul>
    </article>
  );
}
