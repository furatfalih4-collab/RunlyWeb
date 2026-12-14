import { SkyAvatar } from './pages/SkyAvatar';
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
  MoreHorizontal,
  BookOpen,
  CircleHelp,
  ChevronRight,
  Clapperboard,
  LayoutTemplate,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  MessagesSquare,
  Clock3,
  Puzzle,
  Workflow,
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
import { Choice } from './design/Choice';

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
import { Atmosphere, savedTheme, useSurfaceMotion } from './design/Atmosphere';
import { PhoneBar } from './design/PhoneWorkspace';
import { ProjectIcon } from './pages/ProjectIcon';
import Waitlist from './pages/Waitlist';
import './design/continuity.css';
import type { Queue } from './pages/WaitlistRoster';
const isGuest = !!document.querySelector('meta[name="runly-entry"][content="guest"]');
const ProjectForm = lazy(() =>
  import('./pages/Projects').then((m) => ({ default: m.ProjectForm })),
);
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
    document.documentElement.dataset.theme = savedTheme();
  }, []);
  const navigate = useNavigate(),
    location = useLocation();
  const support = location.pathname === '/help';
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
    document.title = support
      ? 'Runly — Help center'
      : location.pathname === '/docs' && session && !waiting
        ? 'Runly — Documentation'
        : location.pathname === '/pricing' && session && !waiting
          ? 'Runly — Pricing'
          : waitlist && (!session || waiting)
            ? 'Runly — Beta waitlist'
            : (publicTitles[location.pathname] ?? 'Runly — Your workspace');
  }, [location.pathname, waitlist, session, waiting]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const [handoff, setHandoff] = useState<{ entry: string; path: string; state?: object }>();
  async function enter() {
    setEntering(true);
    try {
      const current = await refresh();
      if (!current.user)
        throw new Error('Your session could not be verified. Please sign in again.');
      if (current.waiting) return;
      const intent = readIntent(sessionStorage);
      if (!intent) {
        if (waiting) setHandoff({ entry: location.key, path: '/workspace' });
        return;
      }
      try {
        const result = await post('/projects/start', intent);
        clearIntent(sessionStorage);
        setHandoff({
          entry: location.key,
          path: '/chat/' + result.chat.id,
          state: {
            startError: result.runError,
            startMode: 'agent',
            draft: result.runError ? intent.prompt : '',
          },
        });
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
  if (session && !waiting && handoff?.entry === location.key && location.pathname !== handoff.path)
    return <Navigate replace to={handoff.path} state={handoff.state} />;
  if (!session || waiting) {
    if (!support && waitlist && location.pathname !== '/' && (!authRoute || session))
      return <Navigate to="/" replace />;
    if (!support && !waitlist && !publicRoute && !authRoute)
      return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    return (
      <Waitlist
        user={session?.user}
        initial={session?.queue}
        onEnter={enter}
        launch={{ start, busy, error }}
        gated={waitlist}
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
  if (authRoute) return <Navigate to={workspaceReturn(location.state)} replace />;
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
      {publicRoute || ['/pricing', '/discover', '/help', '/docs'].includes(location.pathname) ? (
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
        <Shell>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/workspace" element={<Hub section="new" />} />
              <Route path="/chats" element={<Hub section="chats" />} />
              <Route path="/projects" element={<ProjectRoute />} />
              <Route path="/project/:id" element={<ProjectRoute />} />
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
      )}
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
function ProjectRoute() {
  return (
    <>
      <div className="project-underlay" inert>
        <Hub section="new" />
      </div>
      <Projects />
    </>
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
    [theme, setTheme] = useState(() => savedTheme());
  const surface = useSurfaceMotion(location.pathname);
  const [creating, setCreating] = useState(false),
    [adding, setAdding] = useState(''),
    [drawer, setDrawer] = useState(false),
    [created, setCreated] = useState('');
  const { refresh } = useApp();
  const phoneMain = ['/workspace', '/projects', '/chats'].includes(location.pathname);
  const isChat = location.pathname.startsWith('/chat/');
  const isProject = location.pathname === '/projects' || location.pathname.startsWith('/project/');
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width:760px)').matches);
  const sidebarAction = narrow
    ? 'Close navigation'
    : collapsed
      ? 'Pin navigation'
      : 'Collapse navigation';
  const mobileTrigger = useRef<HTMLElement>(null);
  const drawerToggle = useRef<HTMLButtonElement>(null);
  const openNavigation = useCallback((trigger = document.activeElement) => {
    mobileTrigger.current = trigger instanceof HTMLElement ? trigger : null;
    setMobile(true);
  }, []);
  useLayoutEffect(() => {
    if (mobile) drawerToggle.current?.focus();
    else {
      mobileTrigger.current?.focus();
      mobileTrigger.current = null;
    }
  }, [mobile]);
  useEffect(() => {
    const media = matchMedia('(max-width:760px)'),
      change = () => {
        setNarrow(media.matches);
        if (!media.matches) setMobile(false);
      };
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
    localStorage.setItem('runly-sky', theme === 'light' ? 'day' : 'night');
  }, [theme]);
  useEffect(() => {
    mobileTrigger.current = null;
    setMobile(false);
    setDrawer(false);
    document
      .querySelectorAll<HTMLDetailsElement>('.profile-menu[open]')
      .forEach((d) => (d.open = false));
  }, [location.key]);
  useEffect(() => {
    const nav = () => openNavigation();
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        navigate('/workspace');
      }
      if (e.key === 'Escape') {
        setMobile(false);
        setDrawer(false);
      }
    };
    if (narrow) window.addEventListener('runly:nav', nav);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('runly:nav', nav);
      window.removeEventListener('keydown', key);
    };
  }, [navigate, narrow, openNavigation]);
  const [floating, setFloating] = useState(false);
  useEffect(() => {
    if (!drawer && floating) {
      const timer = window.setTimeout(() => setFloating(false), 240);
      return () => window.clearTimeout(timer);
    }
  }, [drawer, floating]);
  const closeTimer = useRef<number>(undefined);
  const hold = () => window.clearTimeout(closeTimer.current);
  function leave() {
    hold();
    closeTimer.current = window.setTimeout(() => {
      if (!document.querySelector('.app-sidebar:hover,.open-drawer:hover,.choice-list:hover'))
        setDrawer(false);
    }, 180);
  }
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  function collapse() {
    hold();
    setDrawer(false);
    setCollapsed((v) => {
      localStorage.setItem('runly-sidebar', v ? 'open' : 'collapsed');
      return !v;
    });
  }
  return (
    <div
      ref={surface}
      data-theme={theme}
      data-reduce={localStorage.getItem('runly-reduce-motion') === 'yes'}
      data-plain={localStorage.getItem('runly-plain') === 'yes'}
      data-phone={phoneMain ? location.pathname.slice(1) : undefined}
      data-home={location.pathname === '/workspace'}
      className={
        'runly-app' +
        (collapsed && !narrow ? ' tucked' : '') +
        (floating ? ' floating' : '') +
        (drawer ? ' drawer-open' : '') +
        (mobile ? ' nav-open' : '') +
        (isChat ? ' conversation-route' : '') +
        (isProject ? ' project-route' : '')
      }
    >
      <Atmosphere theme={theme} />
      {creating && (
        <Suspense fallback={null}>
          <ProjectForm
            close={() => setCreating(false)}
            save={async (values) => {
              const project = await post('/projects', { ...values, kind: 'app' });
              setCreated(project.id);
              setCreating(false);
              await refresh();
            }}
          />
        </Suspense>
      )}
      {collapsed && !narrow && (
        <>
          <button
            className="open-drawer icon-button"
            aria-label="Expand navigation"
            aria-expanded={drawer}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') {
                hold();
                setFloating(true);
                setDrawer(true);
              }
            }}
            onPointerLeave={leave}
            onClick={collapse}
          >
            <PanelLeftOpen />
          </button>
        </>
      )}
      {mobile && (
        <button
          className="app-scrim"
          aria-label="Dismiss navigation"
          tabIndex={-1}
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        className="app-sidebar"
        id="workspace-navigation"
        onPointerEnter={hold}
        onPointerLeave={leave}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) leave();
        }}
        aria-label="Workspace navigation"
        inert={narrow ? !mobile : collapsed && !drawer}
      >
        <div className="side-brand">
          <Link className="brand" to="/" aria-label="Runly home">
            <Mark />
          </Link>
          <div>
            <button
              ref={drawerToggle}
              className="icon-button"
              onClick={narrow ? () => setMobile(false) : collapse}
              aria-label={sidebarAction}
              title={narrow ? undefined : sidebarAction}
            >
              {collapsed && !narrow ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
          </div>
        </div>
        <Choice
          label="Workspace shortcuts"
          className="studio-switch"
          value=""
          change={navigate}
          options={[
            ['/', 'Home'],
            ['/workspace', 'New chat'],
            ['/settings', 'Settings'],
            ['/plugins', 'Plugins'],
            ['/pricing', 'Pricing'],
            ['/usage', 'Usage and billing'],
            ['/projects', 'Manage projects'],
          ]}
        >
          <b>
            {user.avatar ? <SkyAvatar avatar={user.avatar} /> : profileName.charAt(0).toUpperCase()}
          </b>
          <span>{profileName}’s Runly</span>
        </Choice>
        <Link className="side-new" to="/workspace" title="New chat">
          <SquarePen />
          <span>New</span>
        </Link>
        <nav className="side-nav">
          {[
            [Search, 'Search', '/chats'],
            [Workflow, 'Connectors', '/connect'],
            [Clock3, 'Automations', '/automations'],
          ].map(([Icon, label, path]: any) => (
            <NavLink key={path} to={path}>
              <Icon />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-history">
          <div className="side-label folder-heading">
            <Link to="/projects" aria-label="Manage projects">
              Projects
            </Link>
            <button aria-label="New project" onClick={() => setCreating(true)}>
              <Plus />
            </button>
          </div>
          {!projects.length && (
            <button className="side-empty" onClick={() => setCreating(true)}>
              Create a project
            </button>
          )}
          {projects.map((p) => (
            <details
              className="history-project"
              key={p.id}
              open={
                created === p.id ||
                location.pathname === '/project/' + p.id ||
                chats.some((c) => c.project_id === p.id && location.pathname === '/chat/' + c.id) ||
                undefined
              }
            >
              <summary data-current={location.pathname === '/project/' + p.id}>
                <ChevronRight className="folder-chevron" aria-hidden="true" />
                {!p.icon || p.icon === 'folder' ? (
                  <b aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</b>
                ) : (
                  <ProjectIcon name={p.icon} />
                )}
                <span className="folder-name" title={p.name}>
                  {p.name}
                </span>
                {p.role !== 'viewer' && (
                  <button
                    disabled={!!adding}
                    aria-label={'New chat in ' + p.name}
                    onClick={async (e) => {
                      e.preventDefault();
                      setAdding(p.id);
                      try {
                        const c = await post('/chats', { projectId: p.id });
                        navigate('/chat/' + c.id);
                      } catch (e) {
                        notify((e as Error).message);
                      } finally {
                        setAdding('');
                      }
                    }}
                  >
                    <Plus />
                  </button>
                )}
                <Link aria-label={'Manage ' + p.name} to={'/project/' + p.id}>
                  <MoreHorizontal />
                </Link>
              </summary>
              <div className="folder-chats">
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
              </div>
            </details>
          ))}
          {chats.some((c) => c.is_workspace) && (
            <div className="side-label recents-label">Recents</div>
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
          <button
            className="side-feedback"
            onClick={async () => {
              const url = window.location.origin + '/';
              try {
                if (navigator.share) await navigator.share({ title: 'Runly', url });
                else {
                  await navigator.clipboard.writeText(url);
                  notify('Waitlist link copied');
                }
              } catch (e) {
                if ((e as Error).name !== 'AbortError')
                  window.prompt('Copy this waitlist link', url);
              }
            }}
          >
            <div>
              <strong>Share Runly</strong>
              <span>Invite friends to the waitlist</span>
            </div>
          </button>
          <NavLink
            className="feedback-link icon-button"
            to="/feedback"
            aria-label="Feedback"
            title="Feedback"
          >
            <MessagesSquare />
          </NavLink>
          <details className="profile-menu">
            <summary aria-label={`Account menu for ${profileName}`}>
              <div className="avatar" aria-hidden="true">
                {user.avatar ? (
                  <SkyAvatar avatar={user.avatar} />
                ) : (
                  profileName.charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <strong>{profileName}</strong>
              </div>
              <MoreHorizontal />
            </summary>
            <div className="profile-popover">
              <div className="profile-email">{user.email}</div>
              <Link to="/docs">
                <BookOpen />
                Documentation
              </Link>
              <Link to="/help">
                <CircleHelp />
                Help center
              </Link>
              <Link to="/settings">
                <Settings2 />
                Settings
              </Link>
              <Link to="/pricing">
                <CreditCard />
                Pricing
              </Link>
              <Link to="/usage">
                <CreditCard />
                Usage & billing
              </Link>
              <Link to="/plugins">
                <Puzzle />
                Plugins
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
        {narrow && phoneMain && <PhoneBar name={profileName} theme={theme} change={setTheme} />}
        {!isChat && !(narrow && phoneMain) && (
          <header className="app-topbar">
            <div>
              <button
                className="icon-button mobile-menu"
                aria-label="Open navigation"
                aria-controls="workspace-navigation"
                aria-expanded={mobile}
                onClick={(e) => openNavigation(e.currentTarget)}
              >
                <Menu />
              </button>
              <span>
                {(
                  {
                    '/workspace': '',
                    '/chats': '',
                    '/projects': 'Projects',
                    '/plugins': 'Plugins',
                    '/connect': '',
                    '/automations': '',
                    '/feedback': 'Feedback',
                    '/settings': 'Settings',
                    '/usage': 'Usage & billing',
                    '/admin': 'Operations',
                    '/studio': 'Creative studio',
                    '/templates': 'Starting points',
                  } as any
                )[location.pathname] ?? 'Project'}
              </span>
            </div>
            <nav className="app-quick" aria-label="Quick links">
              <Link to="/">Home</Link>
              <Link to="/pricing">Pricing</Link>
              <button
                className="icon-button theme-button"
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <Sun /> : <Moon />}
              </button>
            </nav>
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
          <SocialSignIn register={register} />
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
