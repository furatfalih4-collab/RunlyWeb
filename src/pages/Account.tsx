import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { useApp, SignOut } from '../App';
import { ErrorNotice, Loading, Empty } from '../components';
import { setReplay } from '../telemetry';
import { PageHeading } from './Library';
export function Settings() {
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
            <label>
              Current password
              <input name="current" type="password" autoComplete="current-password" required />
            </label>
            <label>
              New password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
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
          are managed in Plugins. Subscription details and credit history are available in Usage &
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
            checked={replay}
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
        <SignOut />
      </section>
    </div>
  );
}
export function Usage() {
  const { user, config, localMode } = useApp();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/usage')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  async function billing(action: string) {
    setBusy(true);
    try {
      const result = await post('/billing/' + action);
      window.location.assign(result.url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page">
      <PageHeading
        title="Usage & billing"
        description="Know what each run uses, before you start it."
      />
      {error && <ErrorNotice message={error} />}
      <div className="usage-overview">
        <div>
          <span className="eyebrow">
            {localMode ? 'Local testing balance' : 'Available credits'}
          </span>
          <div className="credit-number">
            {data?.balance?.toLocaleString() ?? user.credits.toLocaleString()}
            <span>credits</span>
          </div>
          <p>
            {localMode
              ? 'Development allowance. These are not purchased credits.'
              : 'Credits are reserved when a run enters the queue.'}
          </p>
        </div>
        <div className="plan-summary">
          <span>Your plan</span>
          <h2>{config.plan?.name || 'Personal'}</h2>
          <p>
            {localMode
              ? 'Local files and project storage are ready to use.'
              : 'Your projects and files remain available when your credit balance runs out.'}
          </p>
          {!localMode && (
            <button
              className="button"
              disabled={busy || !config.billing}
              onClick={() => void billing(user.plan === 'studio' ? 'portal' : 'checkout')}
            >
              {config.billing
                ? user.plan === 'studio'
                  ? 'Manage subscription'
                  : 'Subscribe to Studio'
                : 'Subscriptions currently unavailable'}
            </button>
          )}
        </div>
      </div>
      <div className="section-heading">
        <div>
          <h2>A clear cost for every run</h2>
          <p>Credits measure your use of Runly. Your credit activity is listed below.</p>
        </div>
      </div>
      <div className="cost-table">
        <div className="table-heading">
          <span>Operation</span>
          <span>Scope</span>
          <span>Credits</span>
        </div>
        {[
          { id: 'chat', name: 'Discuss', scope: 'One model response' },
          { id: 'agent', name: 'Build', scope: 'Up to 12 agent steps' },
          { id: 'image', name: 'Generate or edit an image', scope: 'One PNG image' },
          { id: 'video', name: 'Generate a video', scope: 'One 5-second video' },
        ].map((row) => (
          <div key={row.id}>
            <strong>{row.name}</strong>
            <span>{row.scope}</span>
            <span className="mono">{config.operationCredits[row.id]}</span>
          </div>
        ))}
      </div>
      <p className="field-note">
        Queued cancellations are refunded. An interrupted or failed provider request may already
        have incurred a cost; ambiguous requests are held for operator review rather than
        automatically resubmitted.
      </p>
      <div className="section-heading">
        <h2>Credit activity</h2>
      </div>
      {!data ? (
        <Loading />
      ) : data.ledger.length ? (
        <div className="ledger">
          {data.ledger.map((row: any, i: number) => (
            <div key={i}>
              <span>{row.reason}</span>
              <time>{new Date(row.created_at).toLocaleString()}</time>
              <strong className="mono">
                {row.amount > 0 ? '+' : ''}
                {row.amount}
              </strong>
            </div>
          ))}
        </div>
      ) : (
        <Empty title="No credits used yet">
          Your reservations, refunds, and subscription credits will appear here.
        </Empty>
      )}
    </div>
  );
}
