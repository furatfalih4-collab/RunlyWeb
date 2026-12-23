import { usePlans } from './catalog';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Gauge,
  House,
  KeyRound,
  Laptop2,
  LogOut,
  Settings,
  ShieldCheck,
  SunMoon,
  LoaderCircle,
  Copy,
  Check,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  api,
  billingRedirect,
  errorMessage,
  type AdminAccount,
  type CreditBalances,
  type Plan,
  type SessionCredential,
  type UsageEntry,
} from './api';
import { useSession } from './session';
import {
  ActionLink,
  credits,
  ErrorState,
  number,
  PlanCard,
  Spinner,
  useResource,
  Wordmark,
  Words,
} from './ui';
import { useGlide } from './motion';
import { Clouds, Sky } from './sky';
import { ThemeChoice, ThemeToggle } from './theme';
import { UsageChart } from './usage-chart';

function safeNext(path: string | null) {
  return path && /^\/account(?:[/?]|$)/.test(path) ? path : '/account';
}
export function AuthPage({ register = false }: { register?: boolean }) {
  const { credential, loading, signIn } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const next = safeNext(new URLSearchParams(location.search).get('next'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (credential && !loading) return <Navigate to={next} replace />;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = register
        ? await api.register(name.trim(), email.trim(), password)
        : await api.login(email.trim(), password);
      signIn(result);
      navigate(next, { replace: true });
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="field-stack" onSubmit={submit}>
      <header>
        <h1>
          {register ? (
            <>
              <Words text="Join" quiet="Runly." />
            </>
          ) : (
            <>
              <Words text="Welcome" quiet="back." />
            </>
          )}
        </h1>
        {!register && next.startsWith('/account/billing') && <p>Sign in to review your plan.</p>}
        {!register && next.startsWith('/account/devices') && <p>Sign in to link your desktop.</p>}
      </header>
      {location.state?.notice && <p role="status">{location.state.notice}</p>}
      {register && (
        <label>
          Display name
          <input
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
            maxLength={100}
            placeholder="Your name"
          />
        </label>
      )}
      <label>
        Email address
        <input
          type="email"
          name="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          required
          maxLength={254}
        />
      </label>
      <div className="password-field">
        <label htmlFor="auth-password">Password</label>
        <div className="password-control">
          <input
            id="auth-password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={register ? 'new-password' : 'current-password'}
            required
            minLength={register ? 12 : 1}
            maxLength={1024}
            placeholder={register ? 'At least 12 characters' : 'Enter your password'}
          />
          <button
            className="icon-btn password-toggle"
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      {error && <ErrorState message={error} />}
      <button className="btn btn-primary signin-action" disabled={pending || loading}>
        {pending ? (
          <>
            <LoaderCircle size={17} className="spinner" />{' '}
            {register ? 'Creating account…' : 'Signing in…'}
          </>
        ) : (
          <>
            {register ? 'Create account' : 'Sign in'}
            <ArrowRight size={18} aria-hidden />
          </>
        )}
      </button>
      <p className="auth-switch">
        {register ? 'Already have an account?' : 'New to Runly?'}{' '}
        <Link to={`${register ? '/login' : '/register'}?next=${encodeURIComponent(next)}`}>
          {register ? 'Sign in' : 'Create account'}
        </Link>
      </p>
    </form>
  );
}

const navItems: Array<{ to: string; label: string; short?: string; icon: LucideIcon }> = [
  { to: '/account', label: 'Overview', icon: House },
  { to: '/account/billing', label: 'Plans & billing', short: 'Plans', icon: CreditCard },
  { to: '/account/usage', label: 'Usage', icon: Gauge },
  { to: '/account/devices', label: 'Devices', icon: Laptop2 },
  { to: '/account/settings', label: 'Settings', icon: Settings },
];
function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((item) => item[0]?.toUpperCase())
      .join('') || 'R'
  );
}
export function AccountLayout() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  useGlide(nav, location.pathname + (session.account?.role ?? ''), true);
  const visibleNav =
    session.account?.role === 'admin'
      ? [
          ...navItems,
          { to: '/account/admin', label: 'Administration', short: 'Admin', icon: ShieldCheck },
        ]
      : navItems;
  if (!session.credential && !session.loading)
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  async function signOut() {
    setSigningOut(true);
    setSignOutError(null);
    let notice: string | undefined;
    try {
      await session.signOut();
    } catch (cause) {
      if (session.credential?.kind === 'browser') {
        setSignOutError(errorMessage(cause));
        return;
      }
      notice = "You're signed out on this device, but the server could not confirm revocation.";
    } finally {
      setSigningOut(false);
    }
    session.clear();
    navigate('/login', { replace: true, state: { notice } });
  }
  return (
    <div className="account-layout">
      <a className="skip-link" href="#account-content">
        Skip to content
      </a>
      <Sky />
      <header className="member-header">
        <Wordmark />
        {session.account && (
          <div className="member-card">
            <span className="avatar" aria-hidden>
              {initials(session.account.name)}
            </span>
            <div>
              <strong>{session.account.name}</strong>
              <span>{session.account.email}</span>
            </div>
          </div>
        )}
        <nav className="account-nav" aria-label="Account navigation" ref={nav}>
          <span className="glide" aria-hidden />
          {visibleNav.map(({ to, label, short, icon: Icon }) => (
            <NavLink to={to} key={to} end={to === '/account'} aria-label={label}>
              <Icon size={20} strokeWidth={1.9} aria-hidden />
              <span data-short={short ?? label}>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="member-actions">
          {session.credential ? (
            <button
              className="sign-out"
              disabled={signingOut}
              onClick={() => void signOut()}
              aria-label="Sign out"
            >
              <LogOut size={18} aria-hidden />
              <span>Sign out</span>
            </button>
          ) : (
            <Link className="sign-out" to="/login">
              Sign in
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>
      <main className="account-main" id="account-content">
        <div className="account-content" key={location.pathname}>
          {signOutError && <ErrorState message={signOutError} retry={signOut} />}
          {session.loading && !session.account ? (
            <Spinner>Loading your account…</Spinner>
          ) : session.accountError && !session.account ? (
            <section className="panel account-placeholder">
              <h1>Your account</h1>
              <p>Reconnect to see your plan, devices and usage.</p>
              <button className="btn btn-primary" onClick={session.refresh}>
                Reconnect
              </button>
            </section>
          ) : session.account ? (
            <Outlet />
          ) : null}
        </div>
      </main>
      <footer className="member-footer">
        <Link to="/download">Download Runly</Link>
        <Link to="/support">Help & support</Link>
      </footer>
    </div>
  );
}
function Heading({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <div className="dash-heading">
      <div>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {children}
    </div>
  );
}
/** Runs a number up to its value when it first appears, and from there to any later one. */
function Tally({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = matchMedia('(prefers-reduced-motion: reduce)').matches ? value : from.current;
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = start === value ? 1 : Math.min(1, Math.max(0, now - began) / 1100);
      from.current = Math.round(start + (value - start) * (1 - (1 - progress) ** 4));
      setShown(from.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden>{credits(shown)}</span>
      <span className="sr-only">{credits(value)}</span>
    </>
  );
}

/** Credits are the headline. Both kinds share one bar so the mix is clear at a glance. */
function Balance({ balances }: { balances: CreditBalances }) {
  const { economy_credits_available: chips, paid_credits_available: paid } = balances;
  const split = chips !== undefined && paid !== undefined;
  return (
    <article className="panel balance-panel">
      <h2 className="panel-label">Available credits</h2>
      <strong className="balance-total" title={number(balances.credits_available)}>
        <Tally value={balances.credits_available} />
      </strong>
      {split && (
        <div className="balance-track" aria-hidden>
          {paid > 0 && <span style={{ flexGrow: paid }} />}
          {chips > 0 && <span className="chips" style={{ flexGrow: chips }} />}
        </div>
      )}
      <dl>
        {split && (
          <>
            <div>
              <dt>Plan credits</dt>
              <dd>{credits(paid)}</dd>
            </div>
            <div className="chips">
              <dt>Chips</dt>
              <dd>{credits(chips)}</dd>
            </div>
          </>
        )}
        <div className="held">
          <dt>Held for running tasks</dt>
          <dd>{credits(balances.credits_reserved)}</dd>
        </div>
      </dl>
    </article>
  );
}
/** The current plan, drawn as a pass. */
function PlanPass({
  planId,
  plan,
  children,
}: {
  planId: string;
  plan?: Plan;
  children: ReactNode;
}) {
  return (
    <article className="panel plan-pass">
      <div className="pass-sky" aria-hidden>
        <Clouds />
      </div>
      <h2 className="panel-label">Your plan</h2>
      <strong>{plan?.name || (planId === 'free' ? 'Free' : planId)}</strong>
      {plan && (
        <p>
          {plan.monthly_credits
            ? credits(plan.monthly_credits) + ' credits a month'
            : 'Create and edit on your own computer'}
        </p>
      )}
      <div className="pass-action">{children}</div>
    </article>
  );
}
function normalizeDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
export function Overview() {
  const { account, credential, refresh, loading } = useSession();
  const usage = useResource((signal) => api.usage(credential!, signal), [credential]);
  const plans = usePlans();
  if (!account) return null;
  const plan = plans.catalog.find((plan) => plan.id === account.plan_id);
  return (
    <>
      <Heading
        title={'Welcome, ' + (account.name.trim().split(' ')[0] || 'there') + '.'}
        detail={account.email}
      >
        <ActionLink to="/account/devices" secondary>
          <Laptop2 size={17} aria-hidden /> Link desktop
        </ActionLink>
      </Heading>
      <div className="overview-grid">
        <Balance balances={account} />
        <PlanPass planId={account.plan_id} plan={plan}>
          <Link className="btn" to="/account/billing">
            Manage plan
          </Link>
        </PlanPass>
      </div>
      {usage.loading && <Spinner />}
      {usage.error && <ErrorState message={usage.error} retry={usage.retry} />}
      {usage.value && (
        <>
          <section className="panel">
            <UsageChart entries={usage.value.entries} />
          </section>
          <section className="panel activity-panel">
            <div className="panel-heading">
              <h2>Recent activity</h2>
              <div className="activity-actions">
                <button
                  className="icon-btn"
                  title="Refresh balances and activity"
                  aria-label="Refresh balances and activity"
                  disabled={loading}
                  onClick={() => {
                    refresh();
                    usage.retry();
                  }}
                >
                  <RefreshCw size={16} className={loading ? 'spinner' : ''} aria-hidden />
                </button>
                <Link className="text-button" to="/account/usage">
                  See all <ChevronRight size={16} aria-hidden />
                </Link>
              </div>
            </div>
            <Activity entries={usage.value.entries.slice(0, 5)} />
          </section>
        </>
      )}
    </>
  );
}
const kindLabel = (kind: string) => {
  const words = kind.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};
function Activity({ entries }: { entries: UsageEntry[] }) {
  if (!entries.length)
    return (
      <div className="empty-state compact">
        <Gauge size={26} aria-hidden />
        <h3>No activity yet</h3>
        <p>Credits you use or receive show up here.</p>
      </div>
    );
  return (
    <ul className="rows">
      {entries.map((row) => (
        <li key={row.id}>
          <span className={row.amount > 0 ? 'row-icon credit-in' : 'row-icon'} aria-hidden>
            <ArrowUpRight size={18} />
          </span>
          <div>
            <strong>{kindLabel(row.kind)}</strong>
            <span title={row.reference}>{row.reference || 'No reference'}</span>
          </div>
          <div className="row-end">
            <strong className={row.amount > 0 ? 'amount-positive' : ''}>
              {row.amount > 0 ? '+' : ''}
              {number(row.amount)}
            </strong>
            <time dateTime={row.created_at}>{normalizeDate(row.created_at)}</time>
          </div>
        </li>
      ))}
    </ul>
  );
}
export function UsagePage() {
  const { credential } = useSession();
  const data = useResource((signal) => api.usage(credential!, signal), [credential]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [days, setDays] = useState(14);
  const ranges = useRef<HTMLDivElement>(null);
  useGlide(ranges, String(days) + !!data.value);
  const entries = data.value?.entries || [];
  const kinds = [...new Set(entries.map((entry) => entry.kind))];
  const displayed = entries.filter(
    (entry) =>
      (filter === 'all' || entry.kind === filter) &&
      `${entry.kind} ${entry.reference}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <Heading title="Usage">
        <button className="btn btn-secondary" onClick={data.retry} disabled={data.loading}>
          <RefreshCw size={16} /> Refresh
        </button>
      </Heading>
      {data.loading && <Spinner />}
      {data.error && <ErrorState message={data.error} retry={data.retry} />}
      {data.value && (
        <>
          <section className="panel">
            <UsageChart entries={entries} days={days}>
              <div className="segments" role="group" aria-label="Time shown" ref={ranges}>
                <span className="glide" aria-hidden />
                {[7, 14, 30].map((value) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={value === days}
                    onClick={() => setDays(value)}
                  >
                    {value} days
                  </button>
                ))}
              </div>
            </UsageChart>
          </section>
          <Balance balances={data.value} />
          <section className="panel activity-panel">
            <div className="panel-heading">
              <div>
                <h2>Transaction history</h2>
                <p aria-live="polite">
                  {number(displayed.length)} of {number(entries.length)} transactions
                </p>
              </div>
            </div>
            <div className="table-filters">
              <label className="sr-only" htmlFor="activity-search">
                Search activity
              </label>
              <input
                id="activity-search"
                type="search"
                placeholder="Search transactions"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <label className="sr-only" htmlFor="activity-kind">
                Activity type
              </label>
              <select
                id="activity-kind"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">All activity</option>
                {kinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {kindLabel(kind)}
                  </option>
                ))}
              </select>
            </div>
            {!displayed.length && entries.length ? (
              <div className="empty-state compact">
                <h3>No matching transactions</h3>
                <button
                  className="text-button"
                  onClick={() => {
                    setFilter('all');
                    setSearch('');
                  }}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <Activity entries={displayed} />
            )}
          </section>
        </>
      )}
    </>
  );
}
export function BillingPage() {
  const { account, credential } = useSession();
  const plans = usePlans();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const checkoutKeys = useRef(new Map<string, string>());
  const selection = new URLSearchParams(useLocation().search).get('plan');
  async function openPortal() {
    if (!credential || pending) return;
    setPending('portal');
    setError(null);
    try {
      billingRedirect((await api.portal(credential)).url);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }
  async function choose(plan: Plan) {
    if (!credential || pending || !plans.verified || account?.plan_id === plan.id) return;
    if (plan.monthly_price_cents === 0) {
      await openPortal();
      return;
    }
    setPending(plan.id);
    setError(null);
    const key = checkoutKeys.current.get(plan.id) ?? crypto.randomUUID();
    checkoutKeys.current.set(plan.id, key);
    try {
      billingRedirect((await api.checkout(credential, plan.id, key)).url);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }
  const current = plans.catalog.find((plan) => plan.id === account?.plan_id);
  const most = Math.max(1, ...plans.catalog.map((plan) => plan.monthly_credits));
  const smallest = plans.catalog.find((plan) => plan.monthly_credits > 0);
  return (
    <>
      <Heading title="Plans & billing" />
      <PlanPass planId={account?.plan_id ?? ''} plan={current}>
        <button
          className="btn"
          disabled={!!pending}
          title="Manage payments, invoices and cancellation"
          onClick={() => void openPortal()}
        >
          {pending === 'portal' && <LoaderCircle size={16} className="spinner" />} Billing portal{' '}
          <ArrowUpRight size={16} aria-hidden />
        </button>
      </PlanPass>
      {error && <ErrorState message={error} />}
      <div className="section-subheading">
        <h2>Available plans</h2>
        {!plans.verified && !plans.loading && (
          <button type="button" className="text-button" onClick={plans.retry}>
            Reconnect to change plans
          </button>
        )}
      </div>
      <div className="plans-grid account-plans" aria-busy={plans.loading}>
        {plans.catalog.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            current={plan.id === account?.plan_id}
            selected={plan.id === selection && plan.id !== account?.plan_id}
            pending={pending === plan.id}
            disabled={!!pending || !plans.verified}
            onSelect={() => void choose(plan)}
            share={plan.monthly_credits / most}
            compareTo={smallest}
          />
        ))}
      </div>
    </>
  );
}
export function SettingsPage() {
  const { account, credential, update } = useSession();
  const [name, setName] = useState(account?.name || '');
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setName(account?.name || '');
  }, [account?.name]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!credential) return;
    setPending(true);
    setFeedback('');
    setError(null);
    try {
      update(await api.updateAccount(credential, name.trim()));
      setFeedback('Profile updated.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <Heading title="Settings" />
      <section className="panel settings-panel">
        <div className="profile">
          <span className="avatar" aria-hidden>
            {initials(account?.name ?? '')}
          </span>
          <div>
            <h2>{account?.name}</h2>
            <p>{account?.email}</p>
          </div>
        </div>
        <form className="field-stack" onSubmit={save}>
          <label>
            Display name
            <input
              value={name}
              maxLength={100}
              required
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Email address
            <input value={account?.email || ''} readOnly />
          </label>
          <div className="form-actions">
            <button
              className="btn btn-primary"
              disabled={pending || !name.trim() || name.trim() === account?.name}
            >
              {pending ? 'Saving…' : 'Save changes'}
            </button>
            {feedback && (
              <span role="status" className="success">
                <Check size={15} />
                {feedback}
              </span>
            )}
          </div>
          {error && <ErrorState message={error} />}
        </form>
      </section>
      <section className="panel settings-rows" aria-label="Preferences">
        <div className="setting">
          <i className="setting-icon" aria-hidden>
            <SunMoon size={18} />
          </i>
          <h2>Appearance</h2>
          <ThemeChoice />
        </div>
        <Link className="setting" to="/account/devices">
          <i className="setting-icon" aria-hidden>
            <Laptop2 size={18} />
          </i>
          <h2>Linked computers</h2>
          <ChevronRight size={18} aria-hidden />
        </Link>
        <Link className="setting" to="/account/billing">
          <i className="setting-icon" aria-hidden>
            <CreditCard size={18} />
          </i>
          <h2>Plan and payments</h2>
          <ChevronRight size={18} aria-hidden />
        </Link>
      </section>
      <PasswordSettings />
    </>
  );
}
function PasswordSettings() {
  const { credential, clear } = useSession();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!credential || pending) return;
    if (confirmation !== newPassword) {
      setError('New passwords do not match.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api.changePassword(credential, currentPassword, newPassword);
      clear();
      navigate('/login', {
        replace: true,
        state: { notice: 'Password changed. Sign in with your new password.' },
      });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="panel settings-panel">
      <div className="panel-heading">
        <div>
          <h2>Change password</h2>
          <p>Changing your password signs out all existing sessions.</p>
        </div>
        <KeyRound size={22} aria-hidden />
      </div>
      <form className="field-stack" onSubmit={submit}>
        <label>
          Current password
          <input
            type="password"
            autoComplete="current-password"
            required
            maxLength={1024}
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </label>
        <label>
          New password
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={1024}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </label>
        <label>
          Confirm new password
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={1024}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </label>
        {error && <ErrorState message={error} />}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={pending}>
            {pending ? 'Changing password…' : 'Change password'}
          </button>
        </div>
      </form>
    </section>
  );
}
function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.round((Date.parse(until) - now) / 1000));
  return (
    <span>
      Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}.
    </span>
  );
}
export function DevicesPage() {
  const { credential } = useSession();
  const devices = useResource((signal) => api.devices(credential!, signal), [credential]);
  const [link, setLink] = useState<{ code: string; expires_at: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!link) return;
    const expiry = Date.parse(link.expires_at) - Date.now();
    const timer = setTimeout(
      () => {
        setLink(null);
        setCopied(false);
      },
      Math.max(0, expiry),
    );
    return () => clearTimeout(timer);
  }, [link]);
  async function pair() {
    if (!credential || pending) return;
    setPending('link');
    setError(null);
    setLink(null);
    setCopied(false);
    try {
      setLink(await api.linkDevice(credential));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }
  async function revoke(id: string, name: string) {
    if (!credential || pending || !window.confirm(`Sign out ${name} from Runly?`)) return;
    setPending(id);
    setError(null);
    try {
      await api.revokeDevice(credential, id);
      devices.retry();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }
  return (
    <>
      <Heading title="Devices" />
      <section className="panel device-link">
        <i className="setting-icon large" aria-hidden>
          <Laptop2 size={28} strokeWidth={1.7} />
        </i>
        <div>
          <h2>Link a desktop</h2>
          <p>
            In the desktop app, open Account and choose Link account. Enter the one-time code you
            generate here.
          </p>
        </div>
        <button className="btn btn-primary" disabled={!!pending} onClick={() => void pair()}>
          {pending === 'link' && <LoaderCircle className="spinner" size={16} />} Generate code{' '}
          <ArrowRight size={16} />
        </button>
        {link && (
          <div className="pairing-code">
            <div>
              <span>One-time desktop code</span>
              <strong>{link.code}</strong>
              <p>
                <Countdown until={link.expires_at} /> Keep this code private.
              </p>
            </div>
            <button
              className="icon-btn"
              aria-label="Copy pairing code"
              onClick={() =>
                void navigator.clipboard
                  .writeText(link.code)
                  .then(() => setCopied(true))
                  .catch(() => setError('Unable to copy. Select the code manually.'))
              }
            >
              {copied ? <Check size={19} /> : <Copy size={19} />}
            </button>
          </div>
        )}
      </section>
      {error && <ErrorState message={error} />}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Connected devices</h2>
          </div>
          <button className="text-button" onClick={devices.retry}>
            Refresh <RefreshCw size={15} />
          </button>
        </div>
        {devices.loading && <Spinner />}
        {devices.error && <ErrorState message={devices.error} retry={devices.retry} />}
        {devices.value &&
          (devices.value.devices.length ? (
            <div className="device-list">
              {devices.value.devices.map((device) => (
                <div className="device-row" key={device.id}>
                  <i className="setting-icon" aria-hidden>
                    <Laptop2 size={18} />
                  </i>
                  <div>
                    <strong>{device.name}</strong>
                    <span>Last active {normalizeDate(device.last_seen)}</span>
                  </div>
                  <button
                    className="btn btn-secondary"
                    disabled={!!pending}
                    onClick={() => void revoke(device.id, device.name)}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state compact">
              <Laptop2 size={27} />
              <h3>No linked devices</h3>
              <p>Generate a code above to link your first computer.</p>
            </div>
          ))}
      </section>
    </>
  );
}

export function AdministrationPage() {
  const { account } = useSession();
  if (account?.role !== 'admin')
    return <ErrorState message="This account does not have administrative access." />;
  return <AdminAccounts />;
}

function AdminAccounts() {
  const { credential, account } = useSession();
  const accounts = useResource((signal) => api.adminAccounts(credential!, signal), [credential]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminAccount | null>(null);
  const plans = usePlans();
  const filtered =
    accounts.value?.accounts.filter((user) =>
      `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  return (
    <>
      <Heading title="Administration">
        <button className="btn btn-secondary" onClick={accounts.retry} disabled={accounts.loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </Heading>
      {accounts.loading && <Spinner />}
      {accounts.error && <ErrorState message={accounts.error} retry={accounts.retry} />}
      {accounts.value && (
        <section className="panel account-directory">
          <div className="panel-heading">
            <div>
              <h2>Accounts</h2>
              <p aria-live="polite">
                {number(filtered.length)} of {number(accounts.value.accounts.length)} recent
                accounts
              </p>
            </div>
          </div>
          <div className="table-filters">
            <label className="sr-only" htmlFor="admin-search">
              Search accounts
            </label>
            <input
              id="admin-search"
              type="search"
              placeholder="Search by name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {filtered.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th className="numeric">Available</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="member-identity">
                          <span className="avatar" aria-hidden>
                            {initials(user.name)}
                          </span>
                          <div>
                            <strong>{user.name}</strong>
                            <div className="muted">{user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {plans.catalog.find((plan) => plan.id === user.plan_id)?.name ??
                          user.plan_id}
                      </td>
                      <td>
                        <span
                          className={user.disabled ? 'member-status suspended' : 'member-status'}
                        >
                          {user.disabled ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="numeric">{number(user.credits_available)}</td>
                      <td>
                        <button className="text-button" onClick={() => setSelected(user)}>
                          Manage<span className="sr-only"> {user.email}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state compact">No matching accounts.</div>
          )}
        </section>
      )}
      {selected && (
        <ManageAccount
          key={selected.id}
          user={selected}
          ownAccount={selected.id === account?.id}
          credential={credential!}
          onCancel={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            accounts.retry();
          }}
        />
      )}
    </>
  );
}

function ManageAccount({
  user,
  ownAccount,
  credential,
  onCancel,
  onSaved,
}: {
  user: AdminAccount;
  ownAccount: boolean;
  credential: SessionCredential;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const editor = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = editor.current;
    sheet?.showModal();
    // Closing first hands focus back to the button that opened the sheet.
    return () => sheet?.close();
  }, []);
  const [limit, setLimit] = useState(user.daily_limit_credits?.toString() ?? '');
  const [disabled, setDisabled] = useState(user.disabled);
  const [revokeSessions, setRevokeSessions] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = limit === '' ? null : Number(limit);
    if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0)) {
      setError('Enter a non-negative whole number of credits.');
      return;
    }
    const updates: Parameters<typeof api.adminUpdateAccount>[2] = {};
    if (amount !== user.daily_limit_credits) updates.daily_limit_credits = amount;
    if (disabled !== user.disabled) updates.disabled = disabled;
    if (revokeSessions) updates.revoke_sessions = true;
    if (!Object.keys(updates).length) {
      onCancel();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api.adminUpdateAccount(credential, user.id, updates);
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }
  return (
    <dialog
      className="account-sheet"
      ref={editor}
      aria-label={`Manage ${user.email}`}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      <div className="panel-heading">
        <div>
          <h2>{user.name}</h2>
          <p>
            {user.email} · {user.role}
          </p>
        </div>
      </div>
      <form className="field-stack" onSubmit={submit}>
        <label>
          Daily spending limit (credits)
          <input
            type="number"
            min="0"
            step="1"
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
            placeholder="No daily limit"
          />
          <small className="muted">Leave blank to clear the custom limit.</small>
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            disabled={ownAccount}
            checked={disabled}
            onChange={(event) => setDisabled(event.target.checked)}
          />{' '}
          Suspend account
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            disabled={ownAccount}
            checked={revokeSessions}
            onChange={(event) => setRevokeSessions(event.target.checked)}
          />{' '}
          Revoke all sessions
        </label>
        {error && <ErrorState message={error} />}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={pending}>
            Save account changes
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
