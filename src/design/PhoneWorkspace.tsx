import { SkyAvatar } from '../pages/SkyAvatar';
import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  House,
  LayoutGrid,
  MessagesSquare,
  Menu,
  CreditCard,
  Settings2,
  Zap,
  Workflow,
  ShieldCheck,
  Clock3,
  CalendarDays,
  FolderOpen,
  Layers,
  Video,
  Puzzle,
  Sun,
  Moon,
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
  const [sheet, setSheet] = useState<'account'>();
  useEffect(() => setSheet(undefined), [pathname]);
  const home = pathname === '/workspace';
  return (
    <>
      <header className="phone-mast">
        <button
          aria-label="Open navigation"
          onClick={() => window.dispatchEvent(new Event('runly:nav'))}
        >
          <Menu />
        </button>
        <button
          type="button"
          className="phone-account"
          aria-label="Account menu"
          aria-haspopup="dialog"
          onClick={() => setSheet('account')}
        >
          {user.avatar ? (
            <SkyAvatar avatar={user.avatar} />
          ) : (
            <span className="phone-account-initial" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
        </button>
      </header>
      <nav
        className="phone-dock"
        aria-label="Main navigation"
        style={{ '--at': home ? 0 : pathname === '/projects' ? 1 : 2 } as React.CSSProperties}
      >
        <NavLink to="/workspace" aria-label="New chat">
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
        <Modal title={name} close={() => setSheet(undefined)}>
          <nav className="phone-sheet">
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
            <Link to="/schedule">
              <CalendarDays />
              Schedule
            </Link>
            <Link to="/automations">
              <Clock3 />
              Automations
            </Link>
            <Link to="/editor?view=projects">
              <Video />
              Video editor
            </Link>
            <Link to="/editor?view=assets">
              <FolderOpen />
              Assets
            </Link>
            <Link to="/editor?view=templates">
              <Layers />
              Video templates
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
            <SignOut />
          </nav>
        </Modal>
      )}
    </>
  );
}
