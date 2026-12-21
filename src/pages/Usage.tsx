import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CircleAlert, Clock3, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading } from '../components';
import { Link } from 'react-router-dom';
import { subscriptions } from '../../shared/subscriptions';
import './budget.css';

type ModelUsage = {
  model: string;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cost_nanos: number | string;
  requests: number;
};
type Budget = {
  sponsorAvailable?: boolean;
  available: number;
  held: number;
  bonus: number;
  remaining: number;
  periodAllowance: number;
  periodStart: number | null;
  billingPeriodEnd: number | null;
  resetAt: number | null;
  usagePercent: number;
  remainingPercent: number;
  warning: 80 | 90 | 100 | null;
  status: string;
  breakdown: ModelUsage[];
  history: {
    kind: string;
    pending: boolean;
    amount: number;
    unpriced: boolean;
    created_at: number;
  }[];
  ledger: { reward_nanos: number | null; reason: string; amount: number; created_at: number }[];
};
const services: Record<string, string> = {
  chat: 'Chat',
  agent: 'Build',
  image: 'Image',
  video: 'Video',
  publish: 'Social post',
};
const modelLabels: Record<string, string> = {
  free: 'Free',
  luna: 'GPT-6 Luna',
  sol: 'GPT-6.2 Sol',
  astra: 'GPT-6.3 Astra',
};
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const money = (n: number) =>
  n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 9,
  });
const percent = (value: number) => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
};
const date = (value: number | null) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '—';
const percentText = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 1 }) + '%';

function Progress({
  value,
  label,
  compact = false,
}: {
  value: number;
  label: string;
  compact?: boolean;
}) {
  return (
    <div
      className={'usage-meter' + (compact ? ' compact' : '')}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent(value)}
    >
      <span style={{ transform: 'scaleX(' + percent(value) / 100 + ')' }} />
    </div>
  );
}

function SponsorCard() {
  const slot = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    const controller = new AbortController();
    let visible = false;
    let started = false;
    function requestPlacement() {
      if (started || !visible || document.hidden || controller.signal.aborted) return;
      started = true;
      void api<{ sponsorUrl: string | null }>('/usage/sponsor', {
        method: 'POST',
        body: '{}',
        signal: controller.signal,
      })
        .then(({ sponsorUrl }) => {
          if (!controller.signal.aborted) setUrl(sponsorUrl);
        })
        .catch(() => {
          if (!controller.signal.aborted) setUrl(null);
        });
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      requestPlacement();
    });
    observer.observe(slot.current!);
    document.addEventListener('visibilitychange', requestPlacement);
    return () => {
      controller.abort();
      observer.disconnect();
      document.removeEventListener('visibilitychange', requestPlacement);
    };
  }, []);
  if (url === null) return null;
  return (
    <div ref={slot}>
      {url && (
        <aside className="usage-sponsor" aria-label="Sponsored display">
          <div>
            <span>Sponsored</span>
            <strong>Free credits</strong>
            <p>
              We add 70% of eligible ad revenue to your balance once the partner verifies the
              impression. No click or video required.
            </p>
          </div>
          <iframe
            title="Sponsored display"
            src={url}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'"
          />
        </aside>
      )}
    </div>
  );
}

export function Usage() {
  const { user, config } = useApp();
  const [budget, setBudget] = useState<Budget>();
  const [error, setError] = useState('');
  const [activity, setActivity] = useState<'history' | 'ledger'>('history');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    let pending = false;
    async function refresh() {
      if (pending || controller.signal.aborted) return;
      clearTimeout(timer);
      pending = true;
      try {
        const result = await api<Budget>('/usage', { signal: controller.signal });
        if (controller.signal.aborted) return;
        setBudget(result);
        setError('');
        timer = window.setTimeout(refresh, result.held ? 5000 : 30000);
      } catch (e) {
        if (!controller.signal.aborted) {
          setError((e as Error).message);
          timer = window.setTimeout(refresh, 30000);
        }
      } finally {
        pending = false;
      }
    }
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    void refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user.id, user.plan, reload]);

  const paid = subscriptions.some(plan => plan.id === user.plan);
  const current = subscriptions.find((p) => p.id === user.plan);
  const currentName = paid ? (current?.name ?? config.plan?.name ?? 'Subscription') : 'Free';
  const used = percent(budget?.usagePercent ?? 0);
  const remaining = percent(budget?.remainingPercent ?? 100);
  const warning = budget?.warning ?? (used >= 100 ? 100 : used >= 90 ? 90 : used >= 80 ? 80 : null);
  const models = budget?.breakdown ?? [];
  const modelCost = models.reduce((total, row) => total + Number(row.cost_nanos), 0);
  const tokenTotal = (key: 'input_tokens' | 'cached_input_tokens' | 'output_tokens') =>
    models.reduce((total, row) => total + Number(row[key]), 0);
  const desktop = document.documentElement.hasAttribute('data-desktop');
  const target = new URLSearchParams(location.search).get('account');
  if (target && target !== 'local' && target !== user.id)
    return (
      <section className="page budget-page">
        <header className="usage-heading"><div><h1>Different account</h1><p>Sign in with the account linked to your desktop app.</p></div></header>
        <Link className="button" to="/account">Review account</Link>
      </section>
    );

  return (
    <section className="page budget-page" aria-label="Usage and billing">
      <header className="usage-heading">
        <div>
          <h1>Usage &amp; billing</h1>
          <p>{paid ? 'Your shared AI allowance' : 'Your Runly credits and activity'}</p>
        </div>
        <button
          className="usage-refresh"
          title="Refresh usage"
          aria-label="Refresh usage"
          onClick={() => setReload((n) => n + 1)}
        >
          <RefreshCw size={17} />
        </button>
      </header>
      {error && <ErrorNotice message={error} />}
      {!budget ? (
        !error && <Loading />
      ) : (
        <>
          <section
            className="usage-allowance"
            aria-labelledby="usage-plan"
            data-warning={paid && warning ? warning : undefined}
          >
            <div className="usage-allowance-top">
              <div>
                <span className="usage-kicker">
                  <Sparkles size={14} /> Current plan
                </span>
                <h2 id="usage-plan">{currentName}</h2>
                {current && <p>{money(current.dollars)} / month</p>}
              </div>
              {desktop ? (
                <a
                  className="usage-upgrade"
                  href={'http://127.0.0.1:5182/pricing?account=' + encodeURIComponent(user.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Upgrade plan <ArrowUpRight size={16} />
                </a>
              ) : (
                <Link className="usage-upgrade" to="/pricing">
                  Upgrade plan <ArrowUpRight size={16} />
                </Link>
              )}
            </div>
            {paid ? (
              <>
                <div className="usage-numbers">
                  <div>
                    <strong>{percentText(used)}</strong>
                    <span>Monthly usage</span>
                  </div>
                  <div>
                    <strong>{percentText(remaining)}</strong>
                    <span>Remaining</span>
                  </div>
                </div>
                <Progress value={used} label="Monthly allowance used" />
                <div className="usage-ends">
                  <span>0%</span>
                  <span>100%</span>
                </div>
                <dl className="usage-dates">
                  <div>
                    <dt>
                      <Clock3 size={15} /> Usage resets
                    </dt>
                    <dd>{date(budget.resetAt)}</dd>
                  </div>
                  <div>
                    <dt>Next billing date</dt>
                    <dd>
                      {budget.status === 'canceled' ? 'Canceled' : date(budget.billingPeriodEnd)}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <div className="usage-credit">
                <strong>{money(budget.available)}</strong>
                <span>Available credits</span>
                <p>Free credits carry over without a monthly reset.</p>
              </div>
            )}
            {paid && warning && (
              <p className="usage-warning" role="status">
                <CircleAlert size={18} />
                <span>
                  {warning === 100
                    ? 'You have used your monthly allowance. Upgrade or wait for your reset.'
                    : 'You have reached ' + warning + '% of your monthly allowance.'}
                </span>
              </p>
            )}
            {budget.held > 0 && (
              <p className="usage-note">
                Active requests have a temporary reservation. Any unused allowance is returned after
                reconciliation.
              </p>
            )}
          </section>
          {!paid && budget.sponsorAvailable && <SponsorCard key={user.id} />}
          <section className="usage-breakdown" aria-labelledby="model-usage-heading">
            <div className="usage-section-head">
              <div>
                <h2 id="model-usage-heading">Model usage</h2>
                <p>
                  {paid ? 'Token consumption in this billing period' : 'Free plan token consumption'}
                </p>
              </div>
            </div>
            <dl className="usage-token-stats">
              <div>
                <dt>Input</dt>
                <dd>{number.format(tokenTotal('input_tokens'))}</dd>
              </div>
              <div>
                <dt>Cached input</dt>
                <dd>{number.format(tokenTotal('cached_input_tokens'))}</dd>
              </div>
              <div>
                <dt>Output</dt>
                <dd>{number.format(tokenTotal('output_tokens'))}</dd>
              </div>
            </dl>
            {models.length > 0 ? (
              <div className="usage-model-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Model</th>
                      <th scope="col">Input</th>
                      <th scope="col">Cached</th>
                      <th scope="col">Output</th>
                      <th scope="col">Share of model usage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((row) => {
                      const share =
                        modelCost > 0 ? percent((Number(row.cost_nanos) / modelCost) * 100) : 0;
                      return (
                        <tr key={row.model}>
                          <th scope="row">
                            {modelLabels[row.model] ?? row.model}
                            <small>{number.format(row.requests)} requests</small>
                          </th>
                          <td>{number.format(row.input_tokens)}</td>
                          <td>{number.format(row.cached_input_tokens)}</td>
                          <td>{number.format(row.output_tokens)}</td>
                          <td>
                            <span>{percentText(share)}</span>
                            <Progress
                              value={share}
                              label={
                                (modelLabels[row.model] ?? row.model) + ' share of model usage'
                              }
                              compact
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="usage-empty">No model usage recorded for this period.</p>
            )}
          </section>
          <section className="usage-history">
            <h2>Activity</h2>
            <div className="budget-tabs" role="group" aria-label="Activity filter">
              <button aria-pressed={activity === 'history'} onClick={() => setActivity('history')}>
                Usage history
              </button>
              <button aria-pressed={activity === 'ledger'} onClick={() => setActivity('ledger')}>
                Balance changes
              </button>
            </div>
            <ul className="budget-records">
              {activity === 'history'
                ? budget.history.map((row, i) => (
                    <li key={i}>
                      <span>
                        {services[row.kind] ?? row.kind}
                        <small>
                          {row.pending
                            ? 'On hold'
                            : row.unpriced
                              ? 'Awaiting provider usage'
                              : row.amount === 0
                                ? 'No charge'
                                : 'Settled'}
                        </small>
                      </span>
                      <time>{new Date(row.created_at).toLocaleString()}</time>
                      <strong>{money(row.amount)}</strong>
                    </li>
                  ))
                : budget.ledger.map((row, i) => (
                    <li key={i}>
                      <span>{row.reason}</span>
                      <time>{new Date(row.created_at).toLocaleString()}</time>
                      <strong>
                        {(row.reward_nanos ?? row.amount) > 0 ? '+' : ''}
                        {money(row.reward_nanos == null ? row.amount / 100 : row.reward_nanos / 1e9)}
                      </strong>
                    </li>
                  ))}
            </ul>
            {!(activity === 'history' ? budget.history : budget.ledger).length && (
              <p className="usage-empty">
                {activity === 'history'
                  ? 'Your first run will appear here.'
                  : 'Renewals and credit changes will appear here.'}
              </p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
