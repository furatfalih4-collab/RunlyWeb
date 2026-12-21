import { AccountSite } from './pages/DesktopAccount';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useLayoutEffect,
  lazy,
  Suspense,
} from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Info, X, LogOut } from 'lucide-react';
import { clearIntent } from './intake';
import type { User } from '../shared/types';
import { Agreement, SocialSignIn } from './pages/WaitlistAuth';
import { policyVersion } from '../shared/access';

import { api, post } from './api';
import { Loading, ErrorNotice, PasswordField } from './components';
import {
  clearTelemetryIdentity,
  getLaunchConfig,
  identifyCrashReports,
  initializeTelemetry,
  recordPage,
} from './telemetry';
import './workspace-shell.css';
import './pages/projects.css';
import './design/interaction.css';
import './design/studio.css';
import { savedTheme } from './design/Atmosphere';
import { useOption } from './pages/WaitlistSettings';
import { knownPage, pageTitles } from './pages/guideRoutes';
import Waitlist from './pages/Waitlist';
import './design/continuity.css';
import './design/finish.css';
import './design/refinement.css';
import './design/controls.css';
import './design/workspace-tools.css';
import './design/desktop.css';
import './design/windows.css';
import './design/notice.css';
import type { Queue } from './pages/WaitlistRoster';
const isGuest = !!document.querySelector('meta[name="runly-entry"][content="guest"]');
const Usage = lazy(() => import('./pages/Account').then((m) => ({ default: m.Usage })));
const Admin = lazy(() => import('./pages/Operations'));
type Context = {
  deviceLinked?: boolean;
  user: User;
  localMode: boolean;
  config: any;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
  revision: number;
  invalidateHistory: () => void;
};
const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
type AppearanceOption = ReturnType<typeof useOption>;
const AppearanceContext = createContext<{
  theme: string;
  setTheme: (theme: string) => void;
  reduceMotion: AppearanceOption;
  plainBackground: AppearanceOption;
  skyMotion: AppearanceOption;
}>(null!);
export const useAppearance = () => useContext(AppearanceContext);

export function App() {
  const [waitlist, setWaitlist] = useState<boolean | null>(isGuest ? true : null);
  const [waiting, setWaiting] = useState(false);
  const [localLogin, setLocalLogin] = useState(false);

  const [session, setSession] = useState<{ user: User; localMode: boolean; queue?: Queue } | null>(
      null,
    ),
    [config, setConfig] = useState<any>(null),
    [loading, setLoading] = useState(!isGuest),
    [error, setError] = useState(''),
    [toast, setToast] = useState(''),
    [busy] = useState(false),
    [entering, setEntering] = useState(false),
    [revision, setRevision] = useState(0);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = savedTheme();
  }, []);
  const navigate = useNavigate(),
    location = useLocation();
  const desktopChallenge =
    location.pathname === '/account' ? new URLSearchParams(location.search).get('desktop') : null;
  useEffect(() => {
    if (desktopChallenge && /^[a-f0-9]{64}$/.test(desktopChallenge))
      sessionStorage.setItem('runly:desktop-signin', desktopChallenge);
  }, [desktopChallenge]);
  const missing = !knownPage(location.pathname);
  const title = missing ? 'Page not found' : pageTitles.get(location.pathname);
  const authRoute = ['/login', '/signup'].includes(location.pathname);
  const publicRoute = location.pathname === '/' || location.pathname === '/discover' || !!title;
  const refresh = useCallback(async () => {
    let s = await api('/session');
    const url = new URL(window.location.href);
    if (
      s.localMode &&
      !s.waitlist &&
      url.searchParams.get('local') === '1' &&
      ['localhost', '127.0.0.1'].includes(url.hostname)
    ) {
      url.searchParams.delete('local');
      window.history.replaceState(window.history.state, '', url);
      if (!s.user) {
        await post('/auth/local');
        s = await api('/session');
      }
    }
    setWaitlist(s.waitlist);
    setWaiting(!!s.waiting);
    setLocalLogin(s.localMode);
    setSession(s.user ? s : null);
    if (s.user && !s.waiting) setConfig(await api('/config'));
    else setConfig(null);
    setRevision((v) => v + 1);
    setLoading(false);
    return s;
  }, []);
  useEffect(() => {
    if (isGuest) return;
    refresh().catch((e) => {
      setError(e.message);
      setLoading(false);
    });
  }, [refresh]);
  useEffect(() => {
    if (!session?.user || waiting || !waitlist || session.user.role === 'admin') return;
    const updates = new EventSource('/api/waitlist/updates');
    const verify = () => {
      if (!document.hidden)
        void api('/session')
          .then((s) => {
            if (!s.user || s.waiting) window.location.replace('/');
          })
          .catch(() => {});
    };
    updates.onmessage = verify;
    document.addEventListener('visibilitychange', verify);
    return () => {
      updates.close();
      document.removeEventListener('visibilitychange', verify);
    };
  }, [session?.user?.id, waiting, waitlist]);
  useEffect(() => {
    void identifyCrashReports(session?.user.id);
  }, [session?.user.id]);
  useEffect(() => {
    if (!session?.user || waiting) return;
    let current = true;
    void initializeTelemetry(session.user.id)
      .then(() => {
        if (current) recordPage(location.pathname);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [location.pathname, session?.user.id, waiting]);
  useEffect(() => {
    document.title =
      'Runly — ' +
      (title ??
        (waitlist && (!session || waiting)
          ? 'Beta waitlist'
          : location.pathname === '/'
            ? 'Runly for Windows'
            : 'Your account'));
  }, [title, location.pathname, waitlist, session, waiting]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function enter() {
    setEntering(true);
    try {
      const current = await refresh();
      if (!current.user)
        throw new Error('Your session could not be verified. Please sign in again.');
      if (current.waiting) return;
      if (waiting) navigate('/account', { replace: true });
      clearIntent(sessionStorage);
    } finally {
      setEntering(false);
    }
  }
  async function start() {
    navigate('/');
  }
  useEffect(() => {
    if (!session) return;
    const out = () => window.location.replace('/login');
    const sync = (e: StorageEvent) => {
      if (e.key === 'runly-logout') out();
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('storage', sync);
    window.addEventListener('pageshow', restore);
    window.addEventListener('runly:expired', out);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('runly:expired', out);
    };
  }, [session]);
  useEffect(() => {
    if (!session?.user || waiting) return;
    const events = new EventSource('/api/plan-events');
    events.onmessage = (event) => {
      const next = JSON.parse(event.data);
      if (next.id === session.user.id && next.plan !== session.user.plan)
        void refresh().catch(() => setToast('Could not refresh your plan.'));
    };
    return () => events.close();
  }, [session?.user.id, session?.user.plan, waiting, refresh]);
  if (loading || (entering && session && !waiting)) return <Loading />;
  if (waitlist === null)
    return (
      <div className="page">
        <ErrorNotice message={error || 'Could not load Runly.'} />
        <button className="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  const webAccount = ['/account', '/usage', '/admin', '/pricing'].includes(location.pathname);
  if (
    !missing &&
    !webAccount &&
    !authRoute &&
    ![
      '/',
      '/discover',
      '/announcement',
      '/updates',
      '/terms',
      '/privacy',
      '/refund',
      '/cookies',
      '/preferences',
      '/help',
      '/docs',
    ].includes(location.pathname)
  )
    return <Navigate to="/" replace />;

  if (!session || waiting) {
    if (webAccount)
      return (
        <Navigate
          to={session ? '/' : '/login'}
          replace
          state={{ from: location.pathname + location.search }}
        />
      );
    if (!publicRoute && waitlist && (!authRoute || session)) return <Navigate to="/" replace />;
    if (!waitlist && !publicRoute && !authRoute)
      return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    return (
      <Waitlist
        user={session?.user}
        initial={session?.queue}
        onEnter={enter}
        launch={{ start, busy, error }}
      >
        {!session && authRoute && (
          <Auth
            key={location.pathname}
            register={location.pathname === '/signup'}
            localLogin={localLogin}
            authenticated={enter}
            waitlist={waitlist}
          />
        )}
      </Waitlist>
    );
  }
  if (authRoute) {
    const from = (location.state as { from?: string } | null)?.from;
    return (
      <Navigate
        to={
          typeof from === 'string' && /^\/(pricing|usage|admin|account)(\?|$)/.test(from)
            ? from
            : '/account'
        }
        replace
      />
    );
  }
  if (sessionStorage.getItem('runly:desktop-signin') && location.pathname !== '/account')
    return <Navigate replace to="/account" />;
  if (!config)
    return error ? (
      <div className="page">
        <ErrorNotice message={error} />
        <button className="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    ) : (
      <Loading />
    );
  return (
    <AppContext.Provider
      value={{
        ...session,
        config,
        refresh,
        notify: setToast,
        revision,
        invalidateHistory: () => setRevision((n) => n + 1),
      }}
    >
      {['/account', '/admin', '/usage'].includes(location.pathname) ? (
        <Suspense fallback={<Loading />}>
          <AccountSite>
            {location.pathname === '/admin' ? (
              session.user.role === 'admin' ? (
                <Admin />
              ) : (
                <Navigate to="/account" replace />
              )
            ) : location.pathname === '/usage' ? (
              <Usage />
            ) : undefined}
          </AccountSite>
        </Suspense>
      ) : publicRoute ? (
        <Waitlist
          key={location.pathname}
          access
          launch={{ start, busy, error }}
          user={session.user}
          onEnter={enter}
        >
          {null}
        </Waitlist>
      ) : (
        <Navigate to="/account" replace />
      )}
      {toast && (
        <div role="status" key={toast} className="toast runly-notice">
          <Info aria-hidden="true" />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast('')}
          >
            <X />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}
function Auth({
  register,
  waitlist = false,
  localLogin,
  authenticated,
}: {
  register: boolean;
  waitlist?: boolean;
  localLogin: boolean;
  authenticated: () => Promise<void>;
}) {
  const { state } = useLocation();
  const [needsPolicies, requestPolicies] = useState(false);
  const initialEmail = typeof state?.email === 'string' ? state.email : '';

  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [verification, setVerification] = useState<string>(),
    [address, setAddress] = useState(initialEmail),
    [resent, setResent] = useState(false),
    [welcomeAvailable, setWelcomeAvailable] = useState(false);
  useEffect(() => {
    if (!register || waitlist) return;
    let current = true;
    void getLaunchConfig()
      .then((config) => {
        if (current) setWelcomeAvailable(config.welcomeAvailable);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [register, waitlist]);
  const form = (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          if (verification) {
            await post('/auth/resend', { token: verification });
            setResent(true);
            return;
          }
          const data = new FormData(e.currentTarget);
          const { email, password, name } = Object.fromEntries(data);
          const result = await post(register ? '/auth/register' : '/auth/login', {
            email,
            password,
            ...(data.has('agreement') ? { acceptedPolicies: policyVersion } : {}),
            ...(register ? { name, welcomeOptIn: data.has('welcome') } : {}),
          });
          if (result.verificationRequired) {
            setAddress(String(email).trim());
            setVerification(result.resendToken);
            setResent(false);
          } else await authenticated();
        } catch (e) {
          if ((e as Error).message.includes('accept the current policies')) requestPolicies(true);
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>
        {verification
          ? 'Check your email'
          : register
            ? waitlist
              ? 'Join the waitlist'
              : 'Create your account'
            : 'Sign in'}
      </h1>
      <p>
        {verification ? (
          <>
            Open the confirmation link sent to <strong>{address}</strong>, then return here to sign
            in.
          </>
        ) : waitlist ? (
          register ? (
            'Create your account to reserve a spot.'
          ) : (
            'Sign in with the account you used to join the waitlist.'
          )
        ) : register ? (
          'Start free. No credit card required.'
        ) : sessionStorage.getItem('runly:desktop-signin') ? (
          'Continue to Runly for Windows.'
        ) : (
          'Use your Runly account to continue.'
        )}
      </p>
      {verification && (
        <>
          {resent && (
            <p role="status">
              Another confirmation email was requested. Check your inbox and spam folder.
            </p>
          )}
          {error && <ErrorNotice message={error} />}
          {register ? (
            <Link
              className="auth-submit daisy-btn"
              to="/login"
              state={{ ...state, email: address }}
            >
              Continue to sign in
            </Link>
          ) : (
            <button
              type="button"
              className="auth-submit daisy-btn"
              onClick={() => {
                setVerification(undefined);
                setError('');
              }}
            >
              Back to sign in
            </button>
          )}
          {!resent && (
            <button type="submit" disabled={busy} className="resend-confirmation">
              {busy ? 'Requesting email…' : 'Resend confirmation email'}
            </button>
          )}
        </>
      )}
      {!verification && (
        <>
          <SocialSignIn register={register} />
          {localLogin && !register && !sessionStorage.getItem('runly:desktop-signin') && (
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await post('/auth/local');
                  await authenticated();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Use local test account
            </button>
          )}
          {register && (
            <label>
              Display name
              <input
                className="daisy-input"
                name="name"
                autoComplete="name"
                required
                maxLength={80}
              />
            </label>
          )}
          <label>
            Email address
            <input
              className="daisy-input"
              name="email"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <PasswordField
            key={register ? 'signup' : 'login'}
            label="Password"
            hint={register ? 'Use at least 12 characters.' : undefined}
            className="daisy-input"
            name="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={register ? 12 : 1}
            maxLength={128}
            required
          />
          {(register || needsPolicies) && <Agreement />}
          {register && welcomeAvailable && (
            <label className="auth-email-choice">
              <input type="checkbox" name="welcome" />
              Send me two emails to help me get started with Runly.
            </label>
          )}
          {error && <ErrorNotice message={error} />}
          <button className="daisy-btn auth-submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : register
                ? waitlist
                  ? 'Reserve my spot'
                  : 'Create account'
                : 'Sign in'}
          </button>
        </>
      )}
      {!verification && (
        <p className="auth-switch">
          {register ? 'Already have an account?' : 'New to Runly?'}{' '}
          <Link to={register ? '/login' : '/signup'} state={{ ...state, email: address }}>
            {register ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      )}
    </form>
  );
  return form;
}
export function SignOut({ compact = false }: { compact?: boolean }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={compact ? 'icon-button' : 'button'}
      title={compact ? 'Sign out' : undefined}
      aria-label="Sign out"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await post('/auth/logout');
          try {
            clearIntent(sessionStorage);
            localStorage.setItem('runly-logout', String(Date.now()));
            clearTelemetryIdentity();
          } finally {
            window.location.replace('/login');
          }
        } catch (e) {
          notify((e as Error).message);
          setBusy(false);
        }
      }}
    >
      <LogOut />
      {!compact && 'Sign out'}
    </button>
  );
}
