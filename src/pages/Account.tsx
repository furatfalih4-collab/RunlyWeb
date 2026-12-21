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
import { preference, savePreference } from '../consent';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { useApp, useAppearance, SignOut } from '../App';
import './waitlist-roster.css';
import { avatars } from '../../shared/avatars';
import { SkyAvatar } from './SkyAvatar';
import { guidePaths } from './guideRoutes';
import { policyTitles } from './Policies';
import { ErrorNotice, PasswordField } from '../components';
import { identifyCrashReports, initializeTelemetry, setReplay } from '../telemetry';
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
export { Usage } from './Usage';
