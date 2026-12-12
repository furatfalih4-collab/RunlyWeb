import { preference, savePreference } from '../consent';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { useApp, SignOut } from '../App';
import { subscriptions, type Tier } from '../../shared/subscriptions';
import './waitlist-roster.css';
import { Help, Policies, policyTitles } from './Policies';
import { ErrorNotice, Modal, PasswordField } from '../components';
import { setReplay } from '../telemetry';
import { PageHeading } from './Library';
export function Settings() {
  const [policy, setPolicy] = useState<keyof typeof policyTitles | 'Help' | null>(null);
  const { user, localMode, config, refresh, notify } = useApp();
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
          <p className="section-overline">Personal workspace</p>
          <h1>Settings</h1>
          <p>Your profile, security, and workspace preferences.</p>
        </div>
      </header>
      {error && <ErrorNotice message={error} />}
      <section className="account-section">
        <h2>Profile</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await api('/me', {
                method: 'PATCH',
                body: JSON.stringify({ name: new FormData(e.currentTarget).get('name') }),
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
      <section className="account-section">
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
      <section className="account-section">
        <h2>Workspace</h2>
        <p>
          Use the theme control in the top bar to switch between light and dark. Tool permissions
          are managed in Plugins. Subscription details and activity are available in Usage &
          billing.
        </p>
        <div className="account-links">
          <Link to="/plugins">Plugin permissions</Link>
          <Link to="/usage">Usage & billing</Link>
          <Link to="/connect">Connected accounts</Link>
        </div>
        <label className="replay-choice">
          <input
            type="checkbox"
            checked={preference() === 'optional'}
            onChange={(e) => {
              try {
                savePreference(e.target.checked ? 'optional' : 'essential');
                window.location.reload();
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
            disabled={preference() !== 'optional'}
            checked={preference() === 'optional' && replay}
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
        <nav className="account-policies">
          <button className="button" onClick={() => setPolicy('Help')}>
            Help
          </button>
          {(Object.keys(policyTitles) as (keyof typeof policyTitles)[]).map((k) => (
            <button className="button" key={k} onClick={() => setPolicy(k)}>
              {policyTitles[k]}
            </button>
          ))}
        </nav>
        {policy && (
          <Modal
            title={policy === 'Help' ? 'Help' : policyTitles[policy]}
            close={() => setPolicy(null)}
          >
            {policy === 'Help' ? <Help signedIn /> : <Policies section={policy} />}
          </Modal>
        )}
        <SignOut />
      </section>
    </div>
  );
}
export function Usage() {
  const { user, config, localMode } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ledger, setLedger] = useState<{ reason: string; amount: number; created_at: number }[]>();
  useEffect(() => {
    api('/usage')
      .then((data) => setLedger(data.ledger))
      .catch((e) => setError(e.message));
  }, []);
  const current = subscriptions.find((p) => p.id === user.plan);
  async function billing(plan?: Tier) {
    setBusy(true);
    try {
      const result = await post(
        plan ? '/billing/checkout' : '/billing/portal',
        plan ? { plan } : {},
      );
      window.location.assign(result.url);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="page">
      <PageHeading
        title="Usage & billing"
        description={'Current plan · ' + (current?.name ?? config.plan?.name ?? 'Free')}
      />
      {error && <ErrorNotice message={error} />}
      <div className="subscription-options">
        {subscriptions.map((plan) => (
          <section key={plan.id}>
            <h2>{plan.name}</h2>
            <p>
              <strong>${plan.dollars}</strong> / month
            </p>
            <p>{plan.detail}</p>
            {current?.id === plan.id && (
              <button
                className="button"
                disabled={busy || !config.billing}
                onClick={() => void billing()}
              >
                Manage subscription
              </button>
            )}
            {!current && !localMode && config.billing && config.checkoutPlans.includes(plan.id) && (
              <button className="button" disabled={busy} onClick={() => void billing(plan.id)}>
                Choose {plan.name}
              </button>
            )}
          </section>
        ))}
      </div>
      <p className="field-note">
        Prices are in USD.{' '}
        {localMode || !config.billing
          ? 'Checkout is unavailable in this workspace.'
          : 'Subscriptions renew monthly until canceled.'}
      </p>
      {current && (
        <p>
          Remaining allowance ·{' '}
          {Math.min(100, Math.floor((user.credits * 100) / config.plan.monthlyCredits))}%
        </p>
      )}
      <div className="section-heading">
        <h2>Usage history</h2>
      </div>
      {ledger ? (
        ledger.length ? (
          <div className="ledger">
            {ledger.map((row, i) => (
              <div key={i}>
                <span>{row.reason.replace('Subscription credits', 'Monthly allowance')}</span>
                <time>{new Date(row.created_at).toLocaleString()}</time>
                <strong>{row.amount > 0 ? 'Added' : 'Used'}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p>No usage yet.</p>
        )
      ) : (
        !error && <p role="status">Loading activity…</p>
      )}
    </div>
  );
}
