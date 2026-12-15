import { ArrowUpRight, Moon, Sun } from 'lucide-react';
import { Loading } from '../components';
import { preference, savePreference } from '../consent';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { useApp, useAppearance, SignOut } from '../App';
import type { subscriptions } from '../../shared/subscriptions';
import './waitlist-roster.css';
import { avatars } from '../../shared/avatars';
import { SkyAvatar } from './SkyAvatar';
import { guidePaths } from './guideRoutes';
import { policyTitles } from './Policies';
import { ErrorNotice, PasswordField } from '../components';
import { identifyCrashReports, initializeTelemetry, setReplay } from '../telemetry';
import { PageHeading } from './Library';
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
          <p>Your profile, security, and workspace preferences.</p>
        </div>
      </header>
      <nav className="settings-nav" aria-label="Settings sections">
        {[
          ['profile', 'Profile'],
          ['security', 'Security'],
          ['appearance', 'Appearance'],
          ['workspace-tools', 'Workspace'],
          ['privacy', 'Privacy'],
        ].map(([id, label]) => (
          <a key={id} href={'#' + id}>
            {label}
          </a>
        ))}
      </nav>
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
            Your identity is managed by the organization’s authentication service. Contact support
            for account recovery.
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
              <Sun /> Light
            </button>
            <button
              className="button"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
            >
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
            Usage &amp; billing <ArrowUpRight />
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
        {config.waitlistVisible !== null && (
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
                  notify('Waitlist privacy saved');
                } catch (error) {
                  setError((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            />
            Show my display name on the member waitlist
          </label>
        )}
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
  );
}
export function Usage() {
  const { user, config } = useApp();
  const [error, setError] = useState('');

  const [allowance, setAllowance] = useState<number | null>(null);
  const [ledger, setLedger] = useState<{ reason: string; amount: number; created_at: number }[]>();
  useEffect(() => {
    api('/usage')
      .then((data) => {
        setLedger(data.ledger);
        setAllowance(data.periodAllowance);
      })
      .catch((e) => setError(e.message));
  }, []);
  const current = (config.checkoutPlans as typeof subscriptions).find((p) => p.id === user.plan);
  return (
    <div className="page">
      <PageHeading
        title="Usage & billing"
        description={'Current plan · ' + (current?.name ?? config.plan?.name ?? 'Free')}
      />
      {error && <ErrorNotice message={error} />}
      <Link className="button primary" to="/pricing">
        Compare plans and billing periods
      </Link>
      {current && allowance !== null && allowance > 0 && (
        <p>Remaining allowance · {Math.min(100, Math.floor((user.credits * 100) / allowance))}%</p>
      )}
      <div className="section-heading">
        <h2>Usage history</h2>
      </div>
      {ledger ? (
        ledger.length ? (
          <div className="ledger">
            {ledger.map((row, i) => (
              <div key={i}>
                <span>{row.reason.replace('Subscription credits', 'Plan allowance')}</span>
                <time>{new Date(row.created_at).toLocaleString()}</time>
                <strong>{row.amount > 0 ? 'Added' : 'Used'}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p>No usage yet.</p>
        )
      ) : (
        !error && <Loading />
      )}
    </div>
  );
}
