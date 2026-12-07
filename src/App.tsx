import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  lazy,
  Suspense,
  type ReactNode,
} from 'react';
import { Routes, Route, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  FolderOpen,
  Clapperboard,
  LayoutTemplate,
  Settings2,
  ChartNoAxesCombined,
  Sun,
  Moon,
  Menu,
  X,
  ShieldCheck,
  LogOut,
  BookOpen,
} from 'lucide-react';
import { api, post, ApiError } from './api';
import { readIntent, saveIntent, clearIntent, type BuildIntent } from './intake';
import type { User, Project } from '../shared/types';
import { Mark, Modal, Loading, ErrorNotice } from './components';
const Home = lazy(() => import('./pages/Library').then((module) => ({ default: module.Home })));
const Projects = lazy(() =>
  import('./pages/Library').then((module) => ({ default: module.Projects })),
);
const Templates = lazy(() =>
  import('./pages/Library').then((module) => ({ default: module.Templates })),
);
const Studio = lazy(() => import('./pages/Library').then((module) => ({ default: module.Studio })));
const Workspace = lazy(() =>
  import('./pages/Workspace').then((module) => ({ default: module.Workspace })),
);
const Settings = lazy(() =>
  import('./pages/Account').then((module) => ({ default: module.Settings })),
);
const Usage = lazy(() => import('./pages/Account').then((module) => ({ default: module.Usage })));
const Admin = lazy(() => import('./pages/Account').then((module) => ({ default: module.Admin })));
const Landing = lazy(() =>
  import('./pages/Landing').then((module) => ({ default: module.Landing })),
);
type Context = {
  user: User;
  localMode: boolean;
  config: any;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
};
const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
export function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<{ user: User; localMode: boolean } | null>(null);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const session = await api('/session');
      if (!session.user) {
        setSession(null);
        setConfig(null);
        setAuthError('Sign in to continue');
        return null;
      }
      const config = await api('/config');
      setSession(session);
      setConfig(config);
      setAuthError('');
      return session;
    } catch (e) {
      setAuthError((e as Error).message);
      if (e instanceof ApiError && e.status === 401) setSession(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  async function launch(intent: BuildIntent) {
    const result = await post('/projects/start', intent);
    try {
      clearIntent(sessionStorage);
    } catch {
      /* The server still deduplicates the intent. */
    }
    setAuthMode(null);
    setMemoryIntent(null);
    navigate('/project/' + result.project.id, {
      state: { startError: result.runError },
      replace: false,
    });
    await refresh();
  }
  async function start(prompt = '', kind: 'app' | 'automation' = 'app') {
    if (starting) return;
    setStarting(true);
    setStartError('');
    const intent: BuildIntent | null = prompt.trim()
      ? { requestId: crypto.randomUUID(), prompt: prompt.trim(), kind }
      : null;
    try {
      try {
        if (intent) saveIntent(sessionStorage, intent);
        else clearIntent(sessionStorage);
      } catch {
        /* In-memory intent below remains usable if browser storage is unavailable. */
      }
      setMemoryIntent(intent);
      const account = await api('/session');
      if (!account.user) {
        setSession(null);
        setAuthMode('signup');
        return;
      }
      setSession(account);
      if (intent) await launch(intent);
      else navigate('/workspace');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSession(null);
        setAuthMode('signup');
      } else setStartError((error as Error).message);
    } finally {
      setStarting(false);
    }
  }
  const [memoryIntent, setMemoryIntent] = useState<BuildIntent | null>(null);
  async function authenticated() {
    const account = await refresh();
    if (!account) throw new Error('Could not load your account. Please try again');
    let intent = memoryIntent;
    try {
      intent = readIntent(sessionStorage) || intent;
    } catch {
      /* Use the in-memory draft. */
    }
    if (intent) await launch(intent);
    else {
      setAuthMode(null);
      if (location.pathname === '/') navigate('/workspace');
    }
  }
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    document.title =
      location.pathname === '/'
        ? 'Runly — Build the software. Start the business.'
        : 'Runly — Your creation workspace';
  }, [location.pathname]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(''), 4500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  if (location.pathname === '/')
    return (
      <Suspense
        fallback={
          <div className="landing-loading" role="status">
            Opening Runly
          </div>
        }
      >
        <Landing
          signedIn={!!session}
          busy={starting}
          error={startError}
          onStart={start}
          onLogin={() => setAuthMode('login')}
        />
        {authMode && (
          <Modal
            title={authMode === 'signup' ? 'Start building with Runly' : 'Sign in to Runly'}
            close={() => setAuthMode(null)}
          >
            <Auth embedded initialMode={authMode} refresh={authenticated} error="" />
          </Modal>
        )}
      </Suspense>
    );
  if (loading) return <Loading />;
  if (!session) return <Auth refresh={authenticated} error={authError} />;
  return (
    <AppContext.Provider value={{ ...session, config, refresh, notify: setToast }}>
      <Shell>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/workspace" element={<Home />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/project/:id" element={<Workspace />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/usage" element={<Usage />} />
            <Route path="/admin" element={<Admin />} />
            <Route
              path="*"
              element={
                <div className="page">
                  <h1>Page not found</h1>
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
  const { user, localMode } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('runly-theme') || 'dark');
  const location = useLocation();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('runly-theme', theme);
  }, [theme]);
  useEffect(() => {
    setMobile(false);
  }, [location.pathname]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearch((v) => !v);
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  const title = location.pathname.startsWith('/project/')
    ? 'Project workspace'
    : (
        {
          '/workspace': 'Overview',
          '/projects': 'Projects',
          '/studio': 'Creative studio',
          '/templates': 'Starting points',
          '/settings': 'Settings',
          '/usage': 'Usage & billing',
          '/admin': 'Administration',
        } as Record<string, string>
      )[location.pathname] || 'Workspace';
  return (
    <div className={'shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile-open' : '')}>
      {mobile && (
        <button
          aria-label="Close navigation"
          className="mobile-backdrop"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <Link className="brand" to="/">
          <Mark />
          <span>Runly</span>
        </Link>
        <button className="sidebar-search" onClick={() => setSearch(true)}>
          <Search />
          <span>Search projects</span>
          <kbd>⌘ K</kbd>
        </button>
        <NavLink to="/workspace" end className="new-project">
          <Plus />
          <span>Create something</span>
        </NavLink>
        <div className="nav-label">Workspace</div>
        <nav>
          <NavLink to="/projects">
            <FolderOpen />
            <span>Projects</span>
          </NavLink>
          <NavLink to="/studio">
            <Clapperboard />
            <span>Creative studio</span>
          </NavLink>
          <NavLink to="/templates">
            <LayoutTemplate />
            <span>Starting points</span>
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <nav>
            <NavLink to="/usage">
              <ChartNoAxesCombined />
              <span>Usage & billing</span>
            </NavLink>
            <NavLink to="/settings">
              <Settings2 />
              <span>Settings</span>
            </NavLink>
            {user.role === 'admin' && (
              <NavLink to="/admin">
                <ShieldCheck />
                <span>Administration</span>
              </NavLink>
            )}
          </nav>
          <div className="account">
            <div className="avatar">{user.name.charAt(0).toUpperCase()}</div>
            <div>
              <strong>{user.name}</strong>
              <small>{localMode ? 'Local workspace' : 'Personal workspace'}</small>
            </div>
            <button
              className="icon-button sidebar-collapse"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div>
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span className="breadcrumb">Workspace</span>
            <span className="crumb-separator">/</span>
            <span>{title}</span>
          </div>
          <div>
            <button className="text-button help-button" onClick={() => setHelp(true)}>
              <BookOpen />
              Quick guide
            </button>
            <span className="topbar-divider" />
            <button
              className="icon-button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>
        <main>{children}</main>
      </div>
      {search && <SearchDialog close={() => setSearch(false)} />}
      {help && (
        <Modal title="Working in Runly" close={() => setHelp(false)}>
          <div className="guide">
            <p>
              Start with a brief or a working file. Each project keeps its conversation, source
              files, and generated media together.
            </p>
            <h3>Build and write</h3>
            <p>
              Choose a project, send a request, and review the saved files. Enable isolated
              execution when you want the agent to install packages or run tests.
            </p>
            <h3>Images and video</h3>
            <p>
              Use Creative studio to generate an image or a five-second video. Completed images can
              become references for edits or video generations.
            </p>
            <h3>Connect your tools</h3>
            <p>
              Settings shows which providers are configured. In this local workspace, add
              credentials to the server’s environment file and restart the app.
            </p>
            <div className="shortcut">
              <kbd>Ctrl</kbd>
              <kbd>K</kbd>
              <span>Search projects</span>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function SearchDialog({ close }: { close: () => void }) {
  const [query, setQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    api<Project[]>('/projects')
      .then(setProjects)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <Modal title="Search projects" close={close}>
      <div className="search-input">
        <Search />
        <input
          autoFocus
          placeholder="Search by name or brief"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {error && <ErrorNotice message={error} />}
      <div className="search-results">
        {projects
          .filter((p) => (p.name + ' ' + p.description).toLowerCase().includes(query.toLowerCase()))
          .map((p) => (
            <button
              key={p.id}
              onClick={() => {
                navigate('/project/' + p.id);
                close();
              }}
            >
              <FolderOpen />
              <span>
                {p.name}
                <small>{p.kind}</small>
              </span>
            </button>
          ))}
        {projects.length === 0 && <p>No saved projects yet</p>}
      </div>
    </Modal>
  );
}
function Auth({
  refresh,
  error,
  embedded = false,
  initialMode = 'login',
}: {
  refresh: () => Promise<unknown>;
  error: string;
  embedded?: boolean;
  initialMode?: 'login' | 'signup';
}) {
  const [register, setRegister] = useState(initialMode === 'signup');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className={'auth-page' + (embedded ? ' embedded-auth' : '')}>
      <Link to="/" className="brand">
        <Mark />
        <span>Runly</span>
      </Link>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage('');
          try {
            const data = Object.fromEntries(new FormData(e.currentTarget));
            await post(register ? '/auth/register' : '/auth/login', data);
            await refresh();
          } catch (e) {
            setMessage((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="eyebrow">Your creation workspace</p>
        <h1>{register ? 'Make room for your next idea.' : 'Pick up where you left off.'}</h1>
        {register && (
          <label>
            Name
            <input name="name" autoComplete="name" required maxLength={80} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={register ? 12 : 1}
            required
          />
          {register && <small>At least 12 characters</small>}
        </label>
        {(message || (error !== 'Sign in to continue' && error)) && (
          <ErrorNotice message={message || error} />
        )}
        <button className="button primary" disabled={busy}>
          {busy ? 'Please wait' : register ? 'Create account' : 'Sign in'}
        </button>
        <button type="button" className="text-button" onClick={() => setRegister(!register)}>
          {register ? 'Already have an account? Sign in' : 'Create a Runly account'}
        </button>
        <p className="auth-note">
          Projects, source files, and creative work.
          <br />
          All in the same place.
        </p>
      </form>
    </div>
  );
}
export function SignOut() {
  return (
    <button
      className="button"
      onClick={async () => {
        await post('/auth/logout');
        window.location.assign('/');
      }}
    >
      <LogOut />
      Sign out
    </button>
  );
}
