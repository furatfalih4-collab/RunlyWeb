import { SkyAvatar } from '../pages/SkyAvatar';
import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  House,
  LayoutGrid,
  MessagesSquare,
  ChevronsUpDown,
  CreditCard,
  Settings2,
  Zap,
  Workflow,
  ShieldCheck,
  Clock3,
  Puzzle,
  Sun,
  Moon,
  Compass,
  Search,
  ListFilter,
  X,
  Clapperboard,
  LayoutTemplate,
} from 'lucide-react';
import { useApp, SignOut } from '../App';
import { Modal } from '../components';
import './phone-workspace.css';

export function PhoneBar({
  name,
  theme,
  change,
}: {
  name: string;
  theme: string;
  change: (theme: string) => void;
}) {
  const { user, config } = useApp();
  const { pathname } = useLocation();
  const [sheet, setSheet] = useState<'account' | 'workspace'>();
  useEffect(() => setSheet(undefined), [pathname]);
  const home = pathname === '/workspace';
  const initial = user.avatar ? <SkyAvatar avatar={user.avatar} /> : name.charAt(0).toUpperCase();
  return (
    <>
      {home && (
        <header className="phone-mast">
          <button aria-label="Workspace menu" onClick={() => setSheet('workspace')}>
            <b>{initial}</b>
            <span>{name}’s Runly</span>
            <ChevronsUpDown />
          </button>
          <button aria-label="Account menu" onClick={() => setSheet('account')}>
            {initial}
          </button>
        </header>
      )}
      <nav
        className="phone-dock"
        aria-label="Main navigation"
        style={{ '--at': home ? 0 : pathname === '/projects' ? 1 : 2 } as React.CSSProperties}
      >
        <NavLink to="/workspace" aria-label="Home">
          <House />
        </NavLink>
        <NavLink to="/projects" aria-label="Projects">
          <LayoutGrid />
        </NavLink>
        <NavLink to="/chats" aria-label="Chats">
          <MessagesSquare />
        </NavLink>
      </nav>
      {sheet && (
        <Modal
          title={sheet === 'workspace' ? name + '’s Runly' : name}
          close={() => setSheet(undefined)}
        >
          <nav className="phone-sheet">
            {sheet === 'account' ? (
              <>
                <p>{user.email}</p>
                <Link to="/settings">
                  <Settings2 />
                  Account settings
                </Link>
                <Link to="/connect">
                  <Workflow />
                  Connectors
                </Link>
                <Link to="/plugins">
                  <Puzzle />
                  Plugins
                </Link>
                <Link to="/automations">
                  <Clock3 />
                  Automations
                </Link>
                <Link to="/pricing">
                  <Zap />
                  Pricing
                </Link>
                <Link to="/docs">Documentation</Link>
                <Link to="/help">Help center</Link>
                <Link to="/feedback">
                  <MessagesSquare />
                  Feedback
                </Link>
                <button onClick={() => change(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? <Sun /> : <Moon />}
                  {theme === 'dark' ? 'Light appearance' : 'Dark appearance'}
                </button>
                {user.role === 'admin' && (
                  <Link to="/admin">
                    <ShieldCheck />
                    Admin dashboard
                  </Link>
                )}
                <SignOut />
              </>
            ) : (
              <>
                <Link to="/usage">
                  <CreditCard />
                  {config.plan?.name} · Usage & billing
                </Link>
                <Link to="/projects">
                  <LayoutGrid />
                  Projects
                </Link>
                <Link to="/templates">
                  <LayoutTemplate />
                  Starting points
                </Link>
                <Link to="/studio">
                  <Clapperboard />
                  Creative studio
                </Link>
                <Link to="/discover">
                  <Compass />
                  Explore Runly
                </Link>
                <Link to="/settings">
                  <Settings2 />
                  Workspace settings
                </Link>
              </>
            )}
          </nav>
        </Modal>
      )}
    </>
  );
}

export function ListControls({
  name,
  query,
  search,
  archived,
  filter,
}: {
  name: string;
  query: string;
  search: (text: string) => void;
  archived: boolean;
  filter: (value: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header className="phone-list-title">
      {open ? (
        <input
          type="search"
          autoFocus
          aria-label={'Find ' + name}
          placeholder={'Search ' + name.toLowerCase()}
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              search('');
            }
          }}
        />
      ) : (
        <h1>
          {archived ? 'Archived ' : ''}
          {name}
        </h1>
      )}
      <button
        aria-label={open ? 'Close search' : 'Find ' + name}
        onClick={() => {
          if (open) search('');
          setOpen(!open);
        }}
      >
        {open ? <X /> : <Search />}
      </button>
      <button
        aria-label={archived ? 'Show active' : 'Show archived'}
        aria-pressed={archived}
        onClick={() => filter(!archived)}
      >
        <ListFilter />
      </button>
    </header>
  );
}
