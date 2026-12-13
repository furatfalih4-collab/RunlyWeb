import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useLayoutEffect,
  lazy,
  Suspense,
  type ReactNode,
} from 'react';
import { Routes, Route, Link, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom';
import {
  Plus,
  SquarePen,
  ChevronDown,
  MoreHorizontal,
  Clapperboard,
  LayoutTemplate,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  MessagesSquare,
  Clock3,
  FolderOpen,
  Puzzle,
  Link2,
  Settings2,
  Sun,
  Moon,
  Menu,
  X,
  ShieldCheck,
  LogOut,
  CreditCard,
} from 'lucide-react';
import { Agreement, SocialSignIn } from './pages/WaitlistAuth';
import { policyVersion } from '../shared/access';
import { gsap } from 'gsap';
import { api, post } from './api';
import { readIntent, saveIntent, clearIntent } from './intake';
import type { User } from '../shared/types';
import { Mark, Loading, ErrorNotice, PasswordField } from './components';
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
import { ProjectIcon } from './pages/ProjectIcon';
import Waitlist from './pages/Waitlist';
import type { Queue } from './pages/WaitlistRoster';
const isGuest = !!document.querySelector('meta[name="runly-entry"][content="guest"]');
const Landing = lazy(() => import('./pages/Landing').then((m) => ({ default: m.Landing })));
const Workspace = lazy(() => import('./pages/Workspace').then((m) => ({ default: m.Workspace })));
const Hub = lazy(() => import('./pages/Hub'));
const Projects = lazy(() => import('./pages/Projects'));
const Feedback = lazy(() => import('./pages/Feedback'));
const Settings = lazy(() => import('./pages/Account').then((m) => ({ default: m.Settings })));
const Usage = lazy(() => import('./pages/Account').then((m) => ({ default: m.Usage })));
const Admin = lazy(() => import('./pages/Operations'));
const Studio = lazy(() => import('./pages/Library').then((m) => ({ default: m.Studio })));
const Templates = lazy(() => import('./pages/Library').then((m) => ({ default: m.Templates })));
type Context = {
  user: User;
  localMode: boolean;
  config: any;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
  revision: number;
};
const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
const publicTitles: Record<string, string> = {
  '/': 'Runly — Build from a conversation',
  '/product': 'Runly — Product',
  '/resources': 'Runly — Resources',
  '/pricing': 'Runly — Pricing',
};
function workspaceReturn(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//') &&
    !from.includes('\\')
    ? from
    : '/workspace';
}
export function App() {
  const [waitlist, setWaitlist] = useState<boolean | null>(isGuest ? true : null);
  const [waiting, setWaiting] = useState(false);
  const [localLogin, setLocalLogin] = useState(false);
  const [startedChat, setStartedChat] = useState<{
    entryKey: string;
    id: string;
    runError?: string;
  } | null>(null);
  const [session, setSession] = useState<{ user: User; localMode: boolean; queue?: Queue } | null>(
      null,
    ),
    [config, setConfig] = useState<any>(null),
    [loading, setLoading] = useState(!isGuest),
    [error, setError] = useState(''),
    [toast, setToast] = useState(''),
    [busy, setBusy] = useState(false),
    [entering, setEntering] = useState(false),
    [revision, setRevision] = useState(0);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = localStorage.getItem('runly-theme') || 'dark';
  }, []);
  const navigate = useNavigate(),
    location = useLocation();
  const authRoute = ['/login', '/signup'].includes(location.pathname);
  const publicRoute = Object.hasOwn(publicTitles, location.pathname);
  const refresh = useCallback(async () => {
    const s = await api('/session');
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
      waitlist && (!session || waiting) && location.pathname !== '/pricing'
        ? 'Runly — Beta waitlist'
        : (publicTitles[location.pathname] ?? 'Runly — Your workspace');
  }, [location.pathname, waitlist, session, waiting]);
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
      if (current.waiting) {
        clearIntent(sessionStorage);
        return;
      }
      const intent = readIntent(sessionStorage);
      if (!intent) return;
      try {
        const result = await post('/projects/start', intent);
        setStartedChat({
          entryKey: location.key,
          id: result.chat.id,
          runError: result.runError,
        });
        clearIntent(sessionStorage);
      } catch (error) {
        setToast((error as Error).message);
      }
    } finally {
      setEntering(false);
    }
  }
  async function start(prompt = '', kind: 'app' | 'automation' = 'app') {
    setBusy(true);
    setError('');
    try {
      if (prompt.trim())
        saveIntent(sessionStorage, { requestId: crypto.randomUUID(), prompt: prompt.trim(), kind });
      if (session) await enter();
      else navigate('/signup');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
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
  if (loading || (entering && session && !waiting))
    return (
      <div
        className="entry-sky"
        data-plain={localStorage.getItem('runly-plain') === 'yes'}
        data-sky={localStorage.getItem('runly-sky') || 'day'}
        data-still={localStorage.getItem('runly-reduce-motion') === 'yes'}
        aria-busy="true"
      >
        <div aria-hidden>
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  if (waitlist === null)
    return (
      <div className="page">
        <ErrorNotice message={error || 'Could not load Runly.'} />
        <button className="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  if (waitlist && (!session || waiting)) {
    if (!['/', '/pricing'].includes(location.pathname) && (!authRoute || session))
      return <Navigate to="/" replace />;
    return (
      <Waitlist
        initial={session?.queue}
        user={session?.user}
        onEnter={async () => {
          await refresh();
        }}
      >
        {!session && authRoute && (
          <Auth
            key={location.pathname}
            register={location.pathname === '/signup'}
            localLogin={false}
            authenticated={enter}
            waitlist
          />
        )}
      </Waitlist>
    );
  }
  if (!session) {
    if (publicRoute)
      return (
        <Suspense fallback={<Loading />}>
          <Landing busy={busy} error={error} onStart={start} onLogin={() => navigate('/login')} />
        </Suspense>
      );
    if (!authRoute) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    return (
      <Auth
        key={location.pathname}
        register={location.pathname === '/signup'}
        localLogin={localLogin}
        authenticated={enter}
      />
    );
  }
  if (publicRoute || authRoute) {
    const chat = startedChat?.entryKey === location.key ? startedChat : null;
    return (
      <Navigate
        to={chat ? '/chat/' + chat.id : workspaceReturn(location.state)}
        state={chat && { startError: chat.runError, startMode: 'agent' }}
        replace
      />
    );
  }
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
    <AppContext.Provider value={{ ...session, config, refresh, notify: setToast, revision }}>
      <Shell>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/workspace" element={<Hub section="new" />} />
            <Route path="/chats" element={<Hub section="chats" />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/project/:id" element={<Projects />} />
            <Route path="/chat/:chatId" element={<Workspace />} />
            <Route path="/plugins" element={<Hub section="plugins" />} />
            <Route path="/connect" element={<Hub section="connect" />} />
            <Route path="/automations" element={<Hub section="automations" />} />
            <Route path="/feedback" element={<Feedback />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/usage" element={<Usage />} />
            <Route path="/admin" element={<Admin />} />
            <Route
              path="*"
              element={
                <div className="page">
                  <h1>This page isn’t here</h1>
                  <Link to="/workspace">Open your workspace</Link>
                </div>
              }
            />
          </Routes>
        </Suspense>
      </Shell>
      {toast && (
        <div role="status" className="toast">
          {toast}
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
function Shell({ children }: { children: ReactNode }) {
  const { user, revision, config, notify } = useApp(),
    location = useLocation(),
    navigate = useNavigate();
  const profileName =
    user.id === 'local' && user.name === 'Personal workspace' ? 'Account' : user.name;
  const [collapsed, setCollapsed] = useState(
      () => localStorage.getItem('runly-sidebar') === 'collapsed',
    ),
    [mobile, setMobile] = useState(false),
    [chats, setChats] = useState<any[]>([]),
    [projects, setProjects] = useState<any[]>([]),
    [theme, setTheme] = useState(() => localStorage.getItem('runly-theme') || 'dark');
  const isChat = location.pathname.startsWith('/chat/');
  const isProject = location.pathname === '/projects' || location.pathname.startsWith('/project/');
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width:760px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width:760px)'),
      change = () => setNarrow(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    Promise.all([api('/chats'), api('/projects')])
      .then(([c, p]) => {
        setChats(c);
        setProjects(p);
      })
      .catch(() => {});
  }, [revision, location.pathname]);
  useEffect(() => {
    function dismiss(event: Event) {
      document
        .querySelectorAll<HTMLDetailsElement>(
          '.profile-menu[open],.workspace-menu[open],.project-menu[open]',
        )
        .forEach((menu) => {
          if (
            event instanceof KeyboardEvent
              ? event.key === 'Escape'
              : !menu.contains(event.target as Node) ||
                (event.target as Element).closest('a,button')
          )
            menu.open = false;
        });
    }
    document.addEventListener('click', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('click', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('runly-theme', theme);
  }, [theme]);
  useEffect(() => {
    setMobile(false);
    document
      .querySelectorAll<HTMLDetailsElement>('.profile-menu[open]')
      .forEach((d) => (d.open = false));
  }, [location.pathname]);
  useEffect(() => {
    const nav = () => setMobile(true),
      key = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
          e.preventDefault();
          navigate('/workspace');
        }
        if (e.key === 'Escape') setMobile(false);
      };
    window.addEventListener('runly:nav', nav);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('runly:nav', nav);
      window.removeEventListener('keydown', key);
    };
  }, [navigate]);
  function collapse() {
    setCollapsed((v) => {
      localStorage.setItem('runly-sidebar', v ? 'open' : 'collapsed');
      return !v;
    });
  }
  return (
    <div
      className={
        'runly-app' +
        (collapsed ? ' compact' : '') +
        (mobile ? ' nav-open' : '') +
        (isChat ? ' conversation-route' : '') +
        (isProject ? ' project-route' : '')
      }
    >
      {mobile && (
        <button
          className="app-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="app-sidebar" aria-label="Workspace navigation" inert={narrow && !mobile}>
        <div className="side-brand">
          <Link className="brand" to="/workspace">
            <Mark />
            <span>Runly</span>
          </Link>
          <div>
            <button
              className="icon-button"
              onClick={collapse}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
          </div>
        </div>
        <label className="studio-switch">
          <b>{profileName.charAt(0).toUpperCase()}</b>
          <span>{profileName}’s Runly</span>
          <ChevronDown />
          <select
            aria-label="Workspace shortcuts"
            value=""
            onChange={(e) => navigate(e.target.value)}
          >
            <option disabled value="">
              {profileName}’s Runly
            </option>
            <option value="/workspace">New chat</option>
            <option value="/settings">Settings</option>
            <option value="/usage">Usage and billing</option>
            {projects.length > 0 && (
              <optgroup label="Projects">
                {projects.map((p) => (
                  <option key={p.id} value={'/project/' + p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <Link className="side-new" to="/workspace" title="New chat">
          <SquarePen />
          <span>New chat</span>
        </Link>
        <nav className="side-nav">
          {[
            [Search, 'Search chats', '/chats'],
            [FolderOpen, 'Projects', '/projects'],
            [Link2, 'Connectors', '/connect'],
            [Clock3, 'Automations', '/automations'],
            [Puzzle, 'Plugins', '/plugins'],
          ].map(([Icon, label, path]: any) => (
            <NavLink key={path} to={path} title={label}>
              <Icon />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-history">
          <div className="side-label">Projects</div>
          {!projects.length && (
            <Link className="side-empty" to="/projects">
              Create a project
            </Link>
          )}
          {projects.slice(0, 8).map((p) => (
            <details
              className="history-project"
              key={p.id}
              open={
                location.pathname === '/project/' + p.id ||
                chats.some((c) => c.project_id === p.id && location.pathname === '/chat/' + c.id) ||
                undefined
              }
            >
              <summary>
                {!p.icon || p.icon === 'folder' ? (
                  <b aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</b>
                ) : (
                  <ProjectIcon name={p.icon} />
                )}
                <Link
                  to={'/project/' + p.id}
                  aria-current={location.pathname === '/project/' + p.id ? 'page' : undefined}
                >
                  {p.name}
                </Link>
                <ChevronDown />
              </summary>
              <div>
                {chats
                  .filter((c) => c.project_id === p.id)
                  .slice(0, 8)
                  .map((c) => (
                    <NavLink
                      className="history-chat"
                      to={'/chat/' + c.id}
                      key={c.id}
                      title={c.name}
                    >
                      {c.name}
                    </NavLink>
                  ))}
                {p.role !== 'viewer' && (
                  <button
                    className="project-new-chat"
                    onClick={async () => {
                      try {
                        const c = await post('/chats', { projectId: p.id });
                        navigate('/chat/' + c.id);
                      } catch (e) {
                        notify((e as Error).message);
                      }
                    }}
                  >
                    <Plus />
                    New chat
                  </button>
                )}
              </div>
            </details>
          ))}
          <div className="side-label recents-label">Recents</div>
          {!chats.filter((c) => c.is_workspace).length && (
            <p className="side-empty">Your chats will appear here.</p>
          )}
          {chats
            .filter((c) => c.is_workspace)
            .slice(0, 30)
            .map((c) => (
              <NavLink className="history-chat" to={'/chat/' + c.id} key={c.id} title={c.name}>
                {c.name}
              </NavLink>
            ))}
        </div>
        <div className="side-footer">
          {user.role === 'admin' && (
            <NavLink className="side-admin" to="/admin" title="Admin dashboard">
              <ShieldCheck />
              <span>Admin dashboard</span>
              <small>Admin</small>
            </NavLink>
          )}
          <NavLink className="side-feedback" to="/feedback" aria-label="Feedback" title="Feedback">
            <div>
              <strong>Feedback</strong>
              <span>Report a bug or vote on ideas</span>
            </div>
            <MessagesSquare />
          </NavLink>
          <details className="profile-menu">
            <summary aria-label={`Account menu for ${profileName}`}>
              <div className="avatar" aria-hidden="true">
                {profileName.charAt(0).toUpperCase()}
              </div>
              <div>
                <strong>{profileName}</strong>
              </div>
              <MoreHorizontal />
            </summary>
            <div className="profile-popover">
              <div className="profile-email">{user.email}</div>
              <Link to="/settings">
                <Settings2 />
                Settings
              </Link>
              <Link to="/usage">
                <CreditCard />
                Usage & billing
              </Link>
              <Link to="/studio">
                <Clapperboard />
                Creative studio
              </Link>
              <Link to="/templates">
                <LayoutTemplate />
                Starting points
              </Link>
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                {theme === 'dark' ? <Sun /> : <Moon />}
                {theme === 'dark' ? 'Light appearance' : 'Dark appearance'}
              </button>
              <SignOut />
            </div>
          </details>
        </div>
      </aside>
      <div className="app-main" inert={narrow && mobile}>
        {!isChat && (
          <header className="app-topbar">
            <div>
              <button
                className="icon-button mobile-menu"
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu />
              </button>
              <span>
                {(
                  {
                    '/workspace': 'Runly',
                    '/chats': 'Chats',
                    '/projects': 'Projects',
                    '/plugins': 'Plugins',
                    '/connect': 'Connectors',
                    '/automations': 'Automations',
                    '/feedback': 'Feedback',
                    '/settings': 'Settings',
                    '/usage': 'Usage & billing',
                    '/admin': 'Operations',
                    '/studio': 'Creative studio',
                    '/templates': 'Starting points',
                  } as any
                )[location.pathname] || 'Project'}
              </span>
            </div>
            <button
              className="icon-button theme-button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun /> : <Moon />}
            </button>
          </header>
        )}
        {config.announcement && (
          <div role="status" className="announcement">
            {config.announcement}
          </div>
        )}
        <main key={location.pathname} className="app-content">
          {config.maintenance && user.role !== 'admin' ? (
            <div className="hub-page">
              <h1>Maintenance in progress</h1>
              <p>Your work is saved. Refresh to check availability.</p>
              <SignOut />
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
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
  const authRoot = useRef<HTMLDivElement>(null);
  const { state } = useLocation();
  const initialEmail = typeof state?.email === 'string' ? state.email : '';
  useLayoutEffect(() => {
    if (waitlist) return;
    const c = gsap.matchMedia();
    c.add(
      '(prefers-reduced-motion:no-preference)',
      () => {
        gsap
          .timeline()
          .from('.auth-world-copy h2', { y: 8, opacity: 0.3, duration: 0.32, ease: 'power3.out' })
          .from(
            '.auth-form-side form>*',
            { y: 5, opacity: 0.3, duration: 0.23, stagger: 0.018, ease: 'power3.out' },
            0.04,
          );
      },
      authRoot,
    );
    return () => c.revert();
  }, [waitlist]);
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
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {!waitlist && (
        <div className="auth-symbol">
          <Mark />
        </div>
      )}
      <h1>
        {verification
          ? 'Check your email'
          : waitlist
            ? register
              ? 'Join the waitlist'
              : 'Sign in'
            : register
              ? 'Make space for your ideas.'
              : 'Welcome back.'}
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
          'Create your Runly account and start a conversation.'
        ) : (
          'Sign in to your Runly workspace.'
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
          {waitlist && <SocialSignIn register={register} />}
          {localLogin && !register && (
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
              Open local workspace
            </button>
          )}
          {register && (
            <label>
              {waitlist ? 'Display name' : 'Your name'}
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
          {register && waitlist && <Agreement />}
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
      {!waitlist && (
        <div className="auth-trust">
          Your work stays in your account.
          <br />
          You decide what to share.
        </div>
      )}
    </form>
  );
  if (waitlist) return form;
  return (
    <div className="full-auth" ref={authRoot}>
      <aside className="auth-world">
        <Link to="/" className="brand">
          <Mark />
          <span>Runly</span>
        </Link>
        <div className="auth-world-copy">
          <p>Your work has a home.</p>
          <h2>
            Every idea needs
            <br />
            somewhere to go.
          </h2>
          <span>
            Your conversations, projects, and tools.
            <br />
            One workspace to keep moving.
          </span>
        </div>
        <div className="auth-brand-imprint" aria-hidden="true">
          <Mark large />
        </div>
        <div className="auth-world-bottom">From the first thought to the working thing.</div>
      </aside>
      <section className="auth-form-side">
        <Link className="auth-back" to="/">
          Runly home
        </Link>
        {form}
      </section>
    </div>
  );
}
export function SignOut({ compact = false }: { compact?: boolean }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={compact ? 'icon-button' : 'button'}
      title="Sign out"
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
