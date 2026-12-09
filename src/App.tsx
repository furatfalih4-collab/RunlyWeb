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
  MessageSquare,
  MessagesSquare,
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
import { gsap } from 'gsap';
import { api, post } from './api';
import { readIntent, saveIntent, clearIntent } from './intake';
import type { User } from '../shared/types';
import { Mark, Loading, ErrorNotice } from './components';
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
import { ProjectIcon } from './pages/ProjectIcon';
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
  const [localLogin, setLocalLogin] = useState(false);
  const [startedChat, setStartedChat] = useState<{
    entryKey: string;
    id: string;
    runError?: string;
  } | null>(null);
  const [session, setSession] = useState<{ user: User; localMode: boolean } | null>(null),
    [config, setConfig] = useState<any>(null),
    [loading, setLoading] = useState(true),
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
    setLocalLogin(s.localMode);
    setSession(s.user ? s : null);
    if (s.user) setConfig(await api('/config'));
    setRevision((v) => v + 1);
    setLoading(false);
  }, []);
  useEffect(() => {
    refresh().catch((e) => {
      setError(e.message);
      setLoading(false);
    });
  }, [refresh]);
  useEffect(() => {
    void identifyCrashReports(session?.user.id);
  }, [session?.user.id]);
  useEffect(() => {
    if (!session?.user) return;
    let current = true;
    void initializeTelemetry(session.user.id)
      .then(() => {
        if (current) recordPage(location.pathname);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [location.pathname, session?.user.id]);
  useEffect(() => {
    document.title = publicTitles[location.pathname] ?? 'Runly — Your workspace';
  }, [location.pathname]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function enter() {
    setEntering(true);
    try {
      await refresh();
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
  if (loading || (entering && session)) return <Loading />;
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
            <Link
              className="icon-button"
              to="/chats"
              aria-label="Search conversations"
              title="Search conversations"
            >
              <Search />
            </Link>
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
        <Link className="side-new" to="/workspace" title="New chat">
          <SquarePen />
          <span>New chat</span>
        </Link>
        <nav className="side-nav">
          {[
            [MessageSquare, 'Chats', '/chats'],
            [FolderOpen, 'Projects', '/projects'],
            [Puzzle, 'Plugins', '/plugins'],
            [Link2, 'Connect', '/connect'],
            [MessagesSquare, 'Feedback', '/feedback'],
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
                <ProjectIcon name={p.icon} />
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
                    '/connect': 'Connect',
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
  localLogin,
  authenticated,
}: {
  register: boolean;
  localLogin: boolean;
  authenticated: () => Promise<void>;
}) {
  const authRoot = useRef<HTMLDivElement>(null);
  const { state } = useLocation();
  useLayoutEffect(() => {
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
  }, []);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [verification, setVerification] = useState(false),
    [welcomeAvailable, setWelcomeAvailable] = useState(false);
  useEffect(() => {
    if (!register) return;
    let current = true;
    void getLaunchConfig()
      .then((config) => {
        if (current) setWelcomeAvailable(config.welcomeAvailable);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [register]);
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
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              const data = new FormData(e.currentTarget);
              const { email, password, name } = Object.fromEntries(data);
              const result = await post(register ? '/auth/register' : '/auth/login', {
                email,
                password,
                ...(register ? { name, welcomeOptIn: data.has('welcome') } : {}),
              });
              if (result.verificationRequired) setVerification(true);
              else await authenticated();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="auth-symbol">
            <Mark />
          </div>
          <h1>
            {verification
              ? 'Check your email'
              : register
                ? 'Make space for your ideas.'
                : 'Welcome back.'}
          </h1>
          <p>
            {verification
              ? 'Open the verification link, then return here to sign in.'
              : register
                ? 'Create your Runly account and start a conversation.'
                : 'Sign in to your Runly workspace.'}
          </p>
          {!verification && (
            <>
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
                  Your name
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
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>
              <label>
                Password
                <input
                  className="daisy-input"
                  name="password"
                  type="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  minLength={register ? 12 : 1}
                  maxLength={128}
                  required
                />
                {register && <small>Use at least 12 characters.</small>}
              </label>
              {register && welcomeAvailable && (
                <label className="auth-email-choice">
                  <input type="checkbox" name="welcome" />
                  Send me two emails to help me get started with Runly.
                </label>
              )}
              {error && <ErrorNotice message={error} />}
              <button className="daisy-btn auth-submit" disabled={busy}>
                {busy ? 'Opening your workspace…' : register ? 'Create account' : 'Sign in'}
              </button>
            </>
          )}
          <p className="auth-switch">
            {register ? 'Already have an account?' : 'New to Runly?'}{' '}
            <Link to={register ? '/login' : '/signup'} state={state}>
              {register ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
          <div className="auth-trust">
            Your work stays in your account.
            <br />
            You decide what to share.
          </div>
        </form>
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
