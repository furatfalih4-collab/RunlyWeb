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
  Workflow,
  ChartNoAxesColumn,
  Search,
  Image,
  Layers,
  LibraryBig,
  LayoutGrid,
  PanelLeft,
  MessageCircle,
  Link2,
  MessagesSquare,
  Send,
  Puzzle,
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

import { api, post } from './api';
import { readIntent, saveIntent, clearIntent } from './intake';
import { HistoryProvider, HistoryChat, ProjectSummary } from './design/HistoryMenu';
import type { User, Project, ProjectChat } from '../shared/types';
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
import { Atmosphere, savedTheme, useSurfaceMotion } from './design/Atmosphere';
import { PhoneBar } from './design/PhoneWorkspace';
import { ProjectIcon } from './pages/ProjectIcon';
import { useOption } from './pages/WaitlistSettings';
import { knownPage, workspacePaths, pageTitles } from './pages/guideRoutes';
import Waitlist from './pages/Waitlist';
import './design/continuity.css';
import './design/finish.css';
import './design/refinement.css';
import './design/controls.css';
import './design/workspace-tools.css';
import './design/studio-refresh.css';
import type { Queue } from './pages/WaitlistRoster';
const primaryApps = [
  ['New chat', SquarePen, '/workspace'],
  ['Library', LibraryBig, '/assets'],
  ['Plugins', Puzzle, '/plugins'],
] as const;
const moreApps = [
  ['Chats', MessageCircle, '/chats'],
  ['Images', Image, '/studio'],
  ['Video editor', Clapperboard, '/editor?view=projects'],
  ['Video templates', Layers, '/editor?view=templates'],
  ['Connectors', Link2, '/connect'],
  ['Automations', Workflow, '/automations'],
  ['Settings', Settings2, '/settings'],
] as const;
const Assets = lazy(() => import('./pages/Assets'));

const isGuest = !!document.querySelector('meta[name="runly-entry"][content="guest"]');
const ProjectForm = lazy(() =>
  import('./pages/Projects').then((m) => ({ default: m.ProjectForm })),
);
const Workspace = lazy(() => import('./pages/Workspace').then((m) => ({ default: m.Workspace })));
const Hub = lazy(() => import('./pages/Hub'));
const ChatSettings = lazy(() =>
  import('./pages/Projects').then((m) => ({ default: m.ChatSettings })),
);
const Projects = lazy(() => import('./pages/Projects'));
const Feedback = lazy(() => import('./pages/Feedback'));
const Settings = lazy(() => import('./pages/Account').then((m) => ({ default: m.Settings })));
const Usage = lazy(() => import('./pages/Account').then((m) => ({ default: m.Usage })));
const Admin = lazy(() => import('./pages/Operations'));
const FilmEditor = lazy(() => import('./pages/FilmEditor'));
const Studio = lazy(() => import('./pages/Library').then((m) => ({ default: m.Studio })));
const Templates = lazy(() => import('./pages/Library').then((m) => ({ default: m.Templates })));
type Context = {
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
  const missing = !knownPage(location.pathname);
  const title = missing ? 'Page not found' : pageTitles.get(location.pathname);
  const authRoute = ['/login', '/signup'].includes(location.pathname);
  const publicRoute = location.pathname === '/' || !!title;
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
            ? 'Build from a conversation'
            : 'Your workspace'));
  }, [title, location.pathname, waitlist, session, waiting]);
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
  if (session && !waiting && handoff?.entry === location.key && location.pathname !== handoff.path)
    return <Navigate replace to={handoff.path} state={handoff.state} />;
  if (!session || waiting) {
    if (!publicRoute && waitlist && (!authRoute || session)) return <Navigate to="/" replace />;
    if (!waitlist && !publicRoute && !authRoute)
      return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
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
  if (location.pathname === '/' || location.pathname === '/discover')
    return <Navigate to="/workspace" replace />;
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
      {publicRoute ? (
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
              <Route path={workspacePaths.home} element={<Hub section="new" />} />
              <Route path={workspacePaths.chats} element={<Hub section="chats" />} />
              <Route path={workspacePaths.chatSettings} element={<ChatSettings />} />
              <Route path={workspacePaths.projects} element={<Projects />} />
              <Route path={workspacePaths.project} element={<Projects />} />
              <Route path={workspacePaths.chat} element={<Workspace />} />
              <Route path={workspacePaths.plugins} element={<Hub section="plugins" />} />
              <Route path={workspacePaths.connect} element={<Hub section="connect" />} />
              <Route path={workspacePaths.schedule} element={<Navigate to="/connect" replace />} />
              <Route
                path={workspacePaths.automations}
                element={
                  <div className="page studio-coming">
                    <div className="coming-icon">
                      <Workflow />
                    </div>
                    <span className="coming-label">Coming soon</span>
                    <h1>Automations</h1>
                    <p>Build workflows that handle recurring tasks across your connected tools.</p>
                    <Link to="/connect" className="button primary">
                      Explore connectors <ChevronRight />
                    </Link>
                  </div>
                }
              />
              <Route path={workspacePaths.feedback} element={<Feedback />} />
              <Route path={workspacePaths.assets} element={<Assets />} />
              <Route path={workspacePaths.editor} element={<FilmEditor />} />
              <Route path={workspacePaths.studio} element={<Studio />} />
              <Route path={workspacePaths.templates} element={<Templates />} />
              <Route path={workspacePaths.settings} element={<Settings />} />
              <Route path={workspacePaths.usage} element={<Usage />} />
              <Route path={workspacePaths.admin} element={<Admin />} />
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
function Shell({ children }: { children: ReactNode }) {
  const { user, revision, config, notify } = useApp(),
    location = useLocation(),
    navigate = useNavigate();
  const [balance, showBalance] = useState<{
    tokens: { input: number; output: number };
    remaining: number;
    periodAllowance: number;
    resetAt: number | null;
  }>();
  const profileName =
    user.id === 'local' && user.name === 'Personal workspace' ? 'Account' : user.name;
  const [collapsed, setCollapsed] = useState(
      () => localStorage.getItem('runly-sidebar') === 'collapsed',
    ),
    [mobile, setMobile] = useState(false),
    [chats, setChats] = useState<ProjectChat[]>([]),
    [projects, setProjects] = useState<Project[]>([]),
    [historyReady, setHistoryReady] = useState(false),
    [moreOpen, setMoreOpen] = useState(false),
    [theme, setTheme] = useState(() => savedTheme());
  const reduceMotion = useOption('runly-reduce-motion', false);
  const plainBackground = useOption('runly-plain', false);
  const skyMotion = useOption('runly-sky-motion', true);
  const surface = useSurfaceMotion(location.pathname, reduceMotion[0]);

  const [creating, setCreating] = useState(false),
    [adding, setAdding] = useState(''),
    [created, setCreated] = useState('');
  const { refresh } = useApp();
  const phoneMain = ['/workspace', '/projects', '/chats'].includes(location.pathname);
  const isChat = location.pathname.startsWith('/chat/');
  const isProject = location.pathname === '/projects' || location.pathname.startsWith('/project/');
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width:760px)').matches);
  const sidebarAction = narrow ? 'Close navigation' : 'Collapse navigation';
  const expandToggle = useRef<HTMLButtonElement>(null);
  const movingFocus = useRef(false);
  useLayoutEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname, location.hash]);
  const mobileTrigger = useRef<HTMLElement>(null);
  const drawerToggle = useRef<HTMLButtonElement>(null);
  const moreToggle = useRef<HTMLButtonElement>(null);
  const activeApp =
    location.pathname +
    (location.pathname === '/editor' ? location.search || '?view=projects' : '');
  const moreActive = moreApps.some(([, , to]) => to === activeApp) || activeApp === '/admin';
  const openNavigation = useCallback((trigger = document.activeElement) => {
    mobileTrigger.current = trigger instanceof HTMLElement ? trigger : null;
    setMobile(true);
  }, []);
  useLayoutEffect(() => {
    if (mobile) drawerToggle.current?.focus({ preventScroll: true });
    else {
      mobileTrigger.current?.focus({ preventScroll: true });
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
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([api<ProjectChat[]>('/chats', { signal }), api<Project[]>('/projects', { signal })])
      .then(([c, p]) => {
        if (signal.aborted) return;
        setChats(c);
        setProjects(p);
      })
      .catch(() => {})
      .finally(() => {
        if (!signal.aborted) setHistoryReady(true);
      });
    return () => controller.abort();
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
          ) {
            const restoreFocus =
              event instanceof KeyboardEvent && menu.contains(document.activeElement);
            menu.open = false;
            if (restoreFocus) menu.querySelector('summary')?.focus({ preventScroll: true });
          }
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
    setMoreOpen(false);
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
      }
    };
    if (narrow) window.addEventListener('runly:nav', nav);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('runly:nav', nav);
      window.removeEventListener('keydown', key);
    };
  }, [navigate, narrow, openNavigation]);
  useLayoutEffect(() => {
    if (narrow || !movingFocus.current) return;
    movingFocus.current = false;
    if (collapsed) expandToggle.current?.focus({ preventScroll: true });
    else drawerToggle.current?.focus({ preventScroll: true });
  }, [collapsed, narrow]);
  function collapse() {
    movingFocus.current = true;
    localStorage.setItem('runly-sidebar', collapsed ? 'open' : 'collapsed');
    setCollapsed(!collapsed);
  }
  return (
    <div
      ref={surface}
      data-theme={theme}
      data-reduce={reduceMotion[0]}
      data-plain={plainBackground[0]}
      data-phone={phoneMain ? location.pathname.slice(1) : undefined}
      data-home={location.pathname === '/workspace'}
      className={
        'runly-app' +
        (collapsed && !narrow ? ' tucked' : '') +
        (mobile ? ' nav-open' : '') +
        (isChat ? ' conversation-route' : '') +
        (isProject ? ' project-route' : '')
      }
    >
      {(isChat ||
        ['/workspace', '/connect', '/plugins', '/schedule', '/automations'].includes(
          location.pathname,
        )) && (
        <Atmosphere
          theme={theme}
          plain={plainBackground[0]}
          paused={!skyMotion[0] || reduceMotion[0]}
        />
      )}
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
            ref={expandToggle}
            aria-controls="workspace-navigation"
            aria-expanded={false}
            onClick={collapse}
          >
            <PanelLeft />
          </button>
        </>
      )}
      {narrow && (
        <button
          className="app-scrim"
          aria-label="Dismiss navigation"
          tabIndex={-1}
          inert={!mobile}
          onClick={() => setMobile(false)}
        />
      )}
      <HistoryProvider projects={projects}>
        <aside
          className="app-sidebar"
          id="workspace-navigation"
          aria-label="Workspace navigation"
          inert={narrow ? !mobile : collapsed}
        >
          <div className="side-brand">
            <span className="sidebar-wordmark">Runly</span>
            <div>
              <Link
                className="icon-button"
                to="/chats?search=1"
                title="Search chats"
                aria-label="Search chats"
              >
                <Search />
              </Link>
              <button
                ref={drawerToggle}
                className="icon-button"
                onClick={narrow ? () => setMobile(false) : collapse}
                aria-label={sidebarAction}
                aria-controls="workspace-navigation"
                aria-expanded
                title={narrow ? undefined : sidebarAction}
              >
                <PanelLeft />
              </button>
            </div>
          </div>
          <div className="side-history">
            <nav className="side-nav" aria-label="Studio apps">
              {primaryApps.map(([label, Icon, to]) => (
                <Link key={to} to={to} aria-current={activeApp === to ? 'page' : undefined}>
                  <Icon aria-hidden="true" />
                  {label}
                </Link>
              ))}
              <div
                className="side-more"
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && moreOpen) {
                    event.stopPropagation();
                    setMoreOpen(false);
                    moreToggle.current?.focus();
                  }
                }}
              >
                <button
                  type="button"
                  className="side-more-toggle"
                  ref={moreToggle}
                  aria-expanded={moreOpen}
                  aria-controls="workspace-more-apps"
                  data-current={moreActive}
                  onClick={() => setMoreOpen((open) => !open)}
                >
                  <LayoutGrid aria-hidden="true" />
                  <span>More</span>
                  <ChevronRight className="more-chevron" aria-hidden="true" />
                </button>
                <div className="side-more-links" id="workspace-more-apps" hidden={!moreOpen}>
                  {moreApps.map(([label, Icon, to]) => (
                    <Link key={to} to={to} aria-current={activeApp === to ? 'page' : undefined}>
                      <Icon aria-hidden="true" />
                      {label}
                    </Link>
                  ))}
                  {user.role === 'admin' && (
                    <NavLink className="side-admin" to="/admin" title="Admin dashboard">
                      <ShieldCheck aria-hidden="true" />
                      <span>Admin dashboard</span>
                    </NavLink>
                  )}
                  <button
                    type="button"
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
                    <Send aria-hidden="true" />
                    <span>Share Runly</span>
                  </button>
                </div>
              </div>
            </nav>
            <div className="side-label folder-heading">
              <Link to="/projects" aria-label="Manage projects">
                Projects
              </Link>
              <button aria-label="New project" onClick={() => setCreating(true)}>
                <Plus />
              </button>
            </div>
            {!historyReady ? (
              <div className="side-history-loading" aria-hidden="true">
                <span />
              </div>
            ) : (
              !projects.length && (
                <button className="side-empty" onClick={() => setCreating(true)}>
                  Create a project
                </button>
              )
            )}
            {projects.map((p) => (
              <details
                className="history-project"
                key={p.id}
                open={
                  created === p.id ||
                  location.pathname === '/project/' + p.id ||
                  chats.some(
                    (c) => c.project_id === p.id && location.pathname === '/chat/' + c.id,
                  ) ||
                  undefined
                }
              >
                <ProjectSummary project={p} current={location.pathname === '/project/' + p.id}>
                  <ChevronRight className="folder-chevron" aria-hidden="true" />
                  <ProjectIcon name={p.icon} />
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
                </ProjectSummary>
                <div className="folder-chats">
                  {chats
                    .filter((c) => c.project_id === p.id)
                    .slice(0, 8)
                    .map((c) => (
                      <HistoryChat key={c.id} chat={c} />
                    ))}
                </div>
              </details>
            ))}
            <div className="side-label recents-label">Recents</div>
            {!historyReady ? (
              <div className="side-history-loading" role="status" aria-label="Loading recent chats">
                <span />
                <span />
                <span />
                <span />
              </div>
            ) : (
              !chats.some((c) => c.is_workspace) && <p className="side-empty">No recent chats</p>
            )}
            {chats
              .filter((c) => c.is_workspace)
              .slice(0, 30)
              .map((c) => (
                <HistoryChat key={c.id} chat={c} />
              ))}
          </div>
          <div className="side-footer">
            <details
              className="profile-menu"
              onToggle={(e) => {
                if (e.currentTarget.open)
                  void api('/usage')
                    .then(showBalance)
                    .catch(() => showBalance(undefined));
              }}
            >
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
                  <small>{config.plan?.name ?? 'Personal workspace'}</small>
                </div>
                <MoreHorizontal />
              </summary>
              <div className="profile-popover">
                <div className="profile-email">
                  <strong>{profileName}</strong>
                  <span>{user.email}</span>
                </div>
                {balance && (
                  <Link className="account-balance" to="/usage">
                    <strong>
                      {(
                        Number(balance.tokens.input) + Number(balance.tokens.output)
                      ).toLocaleString()}{' '}
                      tokens used
                    </strong>
                    {balance.periodAllowance > 0 && (
                      <progress
                        value={Math.max(0, balance.periodAllowance / 100 - balance.remaining)}
                        max={balance.periodAllowance / 100}
                        aria-label="Monthly allowance used or reserved"
                      />
                    )}
                    <small>
                      {balance.resetAt
                        ? 'Resets ' +
                          new Date(balance.resetAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })
                        : 'View spending'}
                    </small>
                  </Link>
                )}
                <Link to="/settings">
                  <Settings2 />
                  Account settings
                </Link>
                <Link to="/usage">
                  <ChartNoAxesColumn />
                  Plan & token usage
                </Link>
                <Link to="/pricing">
                  <CreditCard />
                  Pricing
                </Link>
                <hr />
                <Link to="/docs">
                  <BookOpen />
                  Documentation
                </Link>
                <Link to="/help">
                  <CircleHelp />
                  Help center
                </Link>
                <Link to="/feedback">
                  <MessagesSquare />
                  Feedback
                </Link>
                <hr />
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
          {!isChat && narrow && !phoneMain && (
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
              </div>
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
              <AppearanceContext.Provider
                value={{ theme, setTheme, reduceMotion, plainBackground, skyMotion }}
              >
                {children}
              </AppearanceContext.Provider>
            )}
          </main>
        </div>
      </HistoryProvider>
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
