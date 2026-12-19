import './budget.css';
import {
  ArrowUpRight,
  Moon,
  Sun,
  UserRound,
  ShieldCheck,
  Palette,
  PanelsTopLeft,
  LockKeyhole,
} from 'lucide-react';
import { Loading } from '../components';
import { preference, savePreference } from '../consent';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { useApp, useAppearance, SignOut } from '../App';
import type { subscriptions } from '../../shared/subscriptions';
import './waitlist-roster.css';
import { avatars } from '../../shared/avatars';
import { SkyAvatar } from './SkyAvatar';
import { guidePaths } from './guideRoutes';
import { policyTitles } from './Policies';
import { ErrorNotice, PasswordField } from '../components';
import { identifyCrashReports, initializeTelemetry, setReplay } from '../telemetry';
import { PageHeading } from './Library';
const sections = [
  ['profile', 'Profile', UserRound],
  ['security', 'Security', ShieldCheck],
  ['appearance', 'Appearance', Palette],
  ['workspace-tools', 'Workspace', PanelsTopLeft],
  ['privacy', 'Privacy', LockKeyhole],
] as const;

function SettingsNav() {
  const [current, show] = useState('profile');
  useEffect(() => {
    const panels = sections.map(([id]) => document.getElementById(id));
    let frame = 0;
    const update = () => {
      frame = 0;
      const reachedEnd =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      show(
        reachedEnd
          ? 'privacy'
          : (panels.filter((node) => node && node.getBoundingClientRect().top <= 120).at(-1)?.id ??
              'profile'),
      );
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', scroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', scroll);
    };
  }, []);
  return (
    <nav className="settings-nav" aria-label="Settings sections">
      {sections.map(([id, label, Icon]) => (
        <a key={id} href={'#' + id} aria-current={current === id ? 'location' : undefined}>
          <Icon />
          {label}
        </a>
      ))}
    </nav>
  );
}
export function Settings() {
  const { user, localMode, config, refresh, notify } = useApp();
  const { theme, setTheme, reduceMotion, plainBackground, skyMotion } = useAppearance();
  const [avatar, choose] = useState(user.avatar);
  const [optional, setOptional] = useState(() => preference() === 'optional');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [replay, setReplayChoice] = useState(false);
  useEffect(() => {
    api('/me/telemetry')
      .then((d) => setReplayChoice(d.replay))
      .catch(() => {});
  }, []);
  return (
    <div className="hub-page account-page">
      <header className="hub-heading">
        <div>
          <h1>Settings</h1>
        </div>
        <div className="account-identity">
          <SkyAvatar avatar={avatar} />
          <strong>{localMode && user.name === 'Personal workspace' ? 'Account' : user.name}</strong>
        </div>
      </header>
      <div className="settings-layout">
        <SettingsNav />
        <div className="settings-panels">
          {error && <ErrorNotice message={error} />}
          <section className="account-section" id="profile">
            <h2>Profile</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await api('/me', {
                    method: 'PATCH',
                    body: JSON.stringify({
                      avatar: avatar && avatar !== user.avatar ? avatar : undefined,
                      name: new FormData(e.currentTarget).get('name'),
                    }),
                  });
                  await refresh();
                  notify('Profile saved');
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <fieldset className="profile-pictures">
                <legend>Profile picture</legend>
                {avatars.map((id) => (
                  <button
                    type="button"
                    key={id}
                    aria-label={id}
                    aria-pressed={avatar === id}
                    onClick={() => choose(id)}
                  >
                    <SkyAvatar avatar={id} />
                  </button>
                ))}
              </fieldset>
              <label>
                Display name
                <input name="name" defaultValue={user.name} required maxLength={80} />
              </label>
              <label>
                Email address
                <input value={user.email} readOnly />
              </label>
              <button className="button primary" disabled={busy}>
                Save profile
              </button>
            </form>
          </section>
          <section className="account-section" id="security">
            <h2>Security</h2>
            {localMode ? (
              <p>This development workspace is restricted to your computer.</p>
            ) : config.managedAuth ? (
              <p>
                Your identity is managed by the organization’s authentication service. Contact
                support for account recovery.
              </p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  setBusy(true);
                  try {
                    await post('/me/password', Object.fromEntries(new FormData(form)));
                    form.reset();
                    notify('Password updated. Other sessions were signed out.');
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <PasswordField
                  label="Current password"
                  name="current"
                  autoComplete="current-password"
                  required
                />
                <PasswordField
                  label="New password"
                  name="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
                <button className="button" disabled={busy}>
                  Update password
                </button>
              </form>
            )}
          </section>
          <section className="account-section" id="appearance">
            <h2>Appearance</h2>
            <div className="appearance-settings">
              <div className="theme-options" role="group" aria-label="Color theme">
                <button
                  className="button"
                  aria-pressed={theme === 'light'}
                  onClick={() => setTheme('light')}
                >
                  <span className="theme-sample day-sample" aria-hidden="true" />
                  <Sun /> Light
                </button>
                <button
                  className="button"
                  aria-pressed={theme === 'dark'}
                  onClick={() => setTheme('dark')}
                >
                  <span className="theme-sample night-sample" aria-hidden="true" />
                  <Moon /> Dark
                </button>
              </div>
              <label className="replay-choice">
                <input
                  type="checkbox"
                  checked={plainBackground[0]}
                  onChange={(e) => plainBackground[1](e.target.checked)}
                />{' '}
                Plain workspace background
              </label>
              <label className="replay-choice">
                <input
                  type="checkbox"
                  checked={skyMotion[0]}
                  disabled={plainBackground[0] || reduceMotion[0]}
                  onChange={(e) => skyMotion[1](e.target.checked)}
                />{' '}
                Animate the workspace sky
              </label>
              <label className="replay-choice">
                <input
                  type="checkbox"
                  checked={reduceMotion[0]}
                  onChange={(e) => reduceMotion[1](e.target.checked)}
                />{' '}
                Reduce interface motion
              </label>
            </div>
          </section>
          <section className="account-section" id="workspace-tools">
            <h2>Workspace</h2>
            <div className="account-links">
              <Link to="/plugins">
                Plugin permissions <ArrowUpRight />
              </Link>
              <Link to="/usage">
                Plan &amp; token usage <ArrowUpRight />
              </Link>
              <Link to="/connect">
                Connected accounts <ArrowUpRight />
              </Link>
              <Link to="/automations">
                Automations <ArrowUpRight />
              </Link>
            </div>
          </section>
          <section className="account-section" id="privacy">
            <h2>Privacy</h2>
            <label className="replay-choice">
              <input
                type="checkbox"
                checked={optional}
                onChange={(e) => {
                  try {
                    const enabled = e.target.checked;
                    savePreference(enabled ? 'optional' : 'essential');
                    setOptional(enabled);
                    if (enabled) {
                      void initializeTelemetry(user.id).catch(() => {});
                      void identifyCrashReports(user.id);
                    }
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
              Allow optional browser analytics and error reports
            </label>
            <label className="replay-choice">
              <input
                type="checkbox"
                disabled={!optional}
                checked={optional && replay}
                onChange={async (e) => {
                  const enabled = e.target.checked;
                  try {
                    await api('/me/telemetry', {
                      method: 'PATCH',
                      body: JSON.stringify({ replay: enabled }),
                    });
                    setReplayChoice(enabled);
                    setReplay(enabled);
                    notify(enabled ? 'Masked session replay enabled' : 'Session replay disabled');
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
              Allow masked session replay to help improve Runly
            </label>
            <p className="field-note">
              Replay is off by default. Conversation text, files, tool outputs, and input values are
              masked or blocked.
            </p>
            <>
              <label className="replay-choice">
                <input
                  type="checkbox"
                  checked={!!config.waitlistVisible}
                  disabled={busy}
                  onChange={async (e) => {
                    const visible = e.target.checked;
                    setBusy(true);
                    try {
                      await post('/waitlist/visibility', { visible });
                      await refresh();
                      notify(
                        visible
                          ? 'Your waitlist profile is public'
                          : 'Your waitlist profile is private',
                      );
                    } catch (error) {
                      setError((error as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                Public waitlist profile
              </label>
              <p className="field-note">
                Show your saved display name and avatar to waitlist members. Your email stays
                private. Turning this off displays an alias instead.
              </p>
            </>
            <nav className="account-policies" aria-label="Help and policies">
              <Link className="button" to="/help">
                Help center
              </Link>
              {(Object.keys(policyTitles) as (keyof typeof policyTitles)[]).map((k) => (
                <Link className="button" key={k} to={guidePaths[k]}>
                  {policyTitles[k]}
                </Link>
              ))}
            </nav>
            <SignOut />
          </section>
        </div>
      </div>
    </div>
  );
}
type Budget = {
  tokens: { input: number; output: number };
  usage: {
    id: string;
    provider: string;
    model: string;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number | null;
    created_at: number;
  }[];
  available: number;
  bonus: number;
  remaining: number;
  periodAllowance: number;
  held: number;
  resetAt: number | null;
  history: {
    kind: string;
    pending: boolean;
    amount: number;
    unpriced: boolean;
    created_at: number;
  }[];
  ledger: { reason: string; amount: number; created_at: number }[];
};
const formatBudget = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 9 });
const services: Record<string, string> = {
  chat: 'Chat',
  agent: 'Build',
  image: 'Image',
  video: 'Video',
  publish: 'Social post',
};

export function Usage() {
  const { user, config } = useApp();
  const [budget, setBudget] = useState<Budget>();
  const [error, setError] = useState('');
  const [activity, setActivity] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      clearTimeout(timer);
      try {
        const result = await api<Budget>('/usage', { signal: controller.signal });
        if (controller.signal.aborted) return;
        setBudget(result);
        setError('');
        timer = window.setTimeout(refresh, result.held ? 5000 : 60000);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const current = (config.checkoutPlans as typeof subscriptions).find((p) => p.id === user.plan);
  return (
    <div className="page budget-page">
      <PageHeading
        title="Plan & token usage"
        description={'Current plan · ' + (current?.name ?? config.plan?.name ?? 'Free')}
      />
      {error && <ErrorNotice message={error} />}
      {!budget ? (
        !error && <Loading />
      ) : (
        <>
          <section className="token-overview" aria-label="Lifetime token usage">
            <div>
              <small>Total tokens used</small>
              <strong>
                {(Number(budget.tokens.input) + Number(budget.tokens.output)).toLocaleString()}
              </strong>
              <span>All recorded model usage</span>
            </div>
            <div>
              <small>Input tokens</small>
              <strong>{Number(budget.tokens.input).toLocaleString()}</strong>
            </div>
            <div>
              <small>Output tokens</small>
              <strong>{Number(budget.tokens.output).toLocaleString()}</strong>
            </div>
          </section>
          <section className="budget-pot" aria-label="Runly budget">
            <div>
              <span>Remaining plan allowance</span>
              <strong>{formatBudget(budget.available)}</strong>
            </div>
            <Link className="button primary" to="/pricing">
              Compare plans
              <ArrowUpRight size={16} />
            </Link>
            {budget.periodAllowance > 0 && (
              <progress
                aria-label="Monthly allowance used or reserved"
                value={Math.max(0, budget.periodAllowance / 100 - budget.remaining)}
                max={budget.periodAllowance / 100}
              />
            )}
            <dl>
              {budget.periodAllowance > 0 && (
                <div>
                  <dt>Monthly allowance remaining</dt>
                  <dd>
                    {formatBudget(budget.remaining)} of {formatBudget(budget.periodAllowance / 100)}
                  </dd>
                </div>
              )}
              <div>
                <dt>Bonus balance</dt>
                <dd>{formatBudget(budget.bonus)}</dd>
              </div>
              <div>
                <dt>On hold</dt>
                <dd>{formatBudget(budget.held)}</dd>
              </div>
              {budget.resetAt && (
                <div>
                  <dt>Reset date</dt>
                  <dd>
                    <time title={new Date(budget.resetAt).toLocaleString()}>
                      {new Date(budget.resetAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </time>
                  </dd>
                </div>
              )}
            </dl>
          </section>
          <p className="field-note">
            {budget.available === 0
              ? budget.held
                ? 'Funds are reserved for active work. We release any unused amount when it finishes.'
                : budget.resetAt
                  ? 'Your budget is empty. Wait for your reset or upgrade to continue.'
                  : 'Your budget is empty. Choose a plan to continue.'
              : 'Chats, builds, images, videos and connected services share this balance. Monthly funds are used first. Bonus funds carry over.'}
          </p>
          <div className="budget-tabs">
            {['Model usage', 'Usage charges', 'Balance changes'].map((name, i) => (
              <button key={name} aria-pressed={activity === i} onClick={() => setActivity(i)}>
                {name}
              </button>
            ))}
          </div>
          <ul className="budget-records">
            {activity === 0
              ? budget.usage.map((r) => (
                  <li key={r.id}>
                    <span>
                      {r.model}
                      <small>
                        {r.provider} · {Number(r.input_tokens).toLocaleString()} input ·{' '}
                        {Number(r.output_tokens).toLocaleString()} output
                      </small>
                    </span>
                    <time>{new Date(r.created_at).toLocaleString()}</time>
                    <strong>
                      {(Number(r.input_tokens) + Number(r.output_tokens)).toLocaleString()} tokens
                      <small>
                        {r.cost_usd == null ? 'Cost pending' : formatBudget(r.cost_usd)}
                      </small>
                    </strong>
                  </li>
                ))
              : activity === 1
                ? budget.history.map((r, i) => (
                    <li key={i}>
                      <span>
                        {services[r.kind] ?? r.kind}
                        <small>
                          {r.pending
                            ? 'On hold'
                            : r.unpriced
                              ? 'Incomplete provider data'
                              : r.amount === 0
                                ? 'No charge'
                                : 'Settled'}
                        </small>
                      </span>
                      <time>{new Date(r.created_at).toLocaleString()}</time>
                      <strong>{formatBudget(r.amount)}</strong>
                    </li>
                  ))
                : budget.ledger.map((r, i) => (
                    <li key={i}>
                      <span>{r.reason}</span>
                      <time>{new Date(r.created_at).toLocaleString()}</time>
                      <strong>
                        {r.amount > 0 ? '+' : ''}
                        {formatBudget(r.amount / 100)}
                      </strong>
                    </li>
                  ))}
          </ul>
          {!(activity === 0 ? budget.usage : activity === 1 ? budget.history : budget.ledger)
            .length && (
            <p className="field-note">
              {activity === 0
                ? 'Model token usage will appear here after your first recorded run.'
                : activity === 1
                  ? 'Your first run will appear here with its cost.'
                  : 'Plan renewals and bonus changes will appear here.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}
