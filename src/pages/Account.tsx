import { useEffect, useState } from 'react';
import {
  Check,
  KeyRound,
  Settings2,
  ShieldCheck,
  Terminal,
  Copy,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { api, post } from '../api';
import { useApp, SignOut } from '../App';
import { Empty, ErrorNotice, Loading, Modal, Status } from '../components';
import { PageHeading } from './Library';
const envVars: Record<string, string[]> = {
  openai: ['OPENAI_API_KEY'],
  anthropic: ['ANTHROPIC_API_KEY'],
  google: ['GEMINI_API_KEY'],
  xai: ['XAI_API_KEY', 'XAI_MODEL'],
  moonshot: ['MOONSHOT_API_KEY', 'MOONSHOT_MODEL'],
  runway: ['RUNWAYML_API_SECRET'],
  e2b: ['E2B_API_KEY'],
  stripe: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_STUDIO_PRICE_ID'],
};
const providerURLs: Record<string, string> = {
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com',
  google: 'https://aistudio.google.com/apikey',
  xai: 'https://console.x.ai',
  moonshot: 'https://platform.moonshot.ai',
  runway: 'https://dev.runwayml.com',
  e2b: 'https://e2b.dev/dashboard',
  stripe: 'https://dashboard.stripe.com',
};
export function Settings() {
  const { user, localMode, config, refresh, notify } = useApp();
  const [tab, setTab] = useState('connections');
  const [provider, setProvider] = useState<any>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <div className="page settings-page">
      <PageHeading
        title="Make the workspace yours"
        description="Your account, connections, and how Runly works with your files."
      />
      <div className="settings-tabs">
        {[
          { id: 'connections', label: 'Connections', icon: KeyRound },
          { id: 'profile', label: 'Profile', icon: Settings2 },
          { id: 'security', label: 'Security', icon: ShieldCheck },
          { id: 'tools', label: 'Skills & tools', icon: Terminal },
        ].map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'selected' : ''}
            onClick={() => setTab(t.id)}
          >
            <t.icon />
            {t.label}
          </button>
        ))}
      </div>
      {error && <ErrorNotice message={error} />}
      {tab === 'connections' && (
        <>
          <div className="settings-section-heading">
            <div>
              <h2>Connected capabilities</h2>
              <p>Credentials stay on the server. Only connection status is shown here.</p>
            </div>
            <button
              className="button subtle"
              onClick={async () => {
                await refresh();
                notify('Connection status refreshed');
              }}
            >
              <RefreshCw />
              Refresh
            </button>
          </div>
          <div className="connection-list">
            {config.providers.map((p: any) => (
              <div className="connection-row" key={p.id}>
                <div className="provider-monogram">{p.name.slice(0, 1)}</div>
                <div className="connection-description">
                  <h3>{p.name}</h3>
                  <p>{p.capabilities.join(' · ')}</p>
                </div>
                <span className={'connection-state' + (p.configured ? ' connected' : '')}>
                  {p.configured ? (
                    <>
                      <Check />
                      Configured
                    </>
                  ) : (
                    'Not connected'
                  )}
                </span>
                <button className="button small" onClick={() => setProvider(p)}>
                  {p.configured ? 'Details' : 'Set up'}
                </button>
              </div>
            ))}
          </div>
          <div className="connection-footnote">
            <ShieldCheck />
            <p>
              A configured connection means the server has credentials. The first request verifies
              that the provider accepts them and that your account has access to the selected model.
            </p>
          </div>
        </>
      )}
      {tab === 'profile' && (
        <section className="settings-section">
          <h2>Profile</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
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
                setSaving(false);
              }
            }}
          >
            <label>
              Display name
              <input name="name" defaultValue={user.name} required maxLength={80} />
            </label>
            <label>
              Email
              <input value={user.email} readOnly />
            </label>
            <p className="field-note">
              {localMode
                ? 'This local account belongs to the development workspace.'
                : 'Your email identifies this account and project invitations.'}
            </p>
            <button className="button primary" disabled={saving}>
              {saving ? 'Saving' : 'Save profile'}
            </button>
          </form>
          {!localMode && (
            <div className="settings-danger">
              <SignOut />
            </div>
          )}
        </section>
      )}
      {tab === 'security' && (
        <section className="settings-section">
          <h2>Account security</h2>
          {localMode ? (
            <div className="info-panel">
              <ShieldCheck />
              <div>
                <h3>Local workspace</h3>
                <p>
                  This instance is bound to your computer. Production mode requires sign-in and
                  secure session cookies. Password changes are available for registered accounts.
                </p>
              </div>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                setSaving(true);
                try {
                  await post('/me/password', Object.fromEntries(new FormData(form)));
                  form.reset();
                  notify('Password changed. Other sessions have been signed out');
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setSaving(false);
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
                  required
                />
              </label>
              <button className="button primary" disabled={saving}>
                Change password
              </button>
            </form>
          )}
          <h3 className="spaced">Project boundaries</h3>
          <p>
            Every request checks project access. Generated code runs in an isolated environment when
            execution is enabled. The inline HTML preview cannot read your account or contact
            external services.
          </p>
        </section>
      )}
      {tab === 'tools' && (
        <section className="settings-section full">
          <h2>Approved skills</h2>
          <p>
            These instructions are loaded by the project agent. Uploaded files cannot change the
            tool permissions.
          </p>
          <div className="simple-list">
            {config.skills.map((s: any) => (
              <div key={s.id}>
                <span>{s.id}</span>
                <p>{s.description}</p>
              </div>
            ))}
          </div>
          <h2 className="spaced">Project tools</h2>
          <div className="simple-list">
            {config.tools.map((t: any) => (
              <div key={t.name}>
                <code>{t.name}</code>
                <p>{t.description}</p>
              </div>
            ))}
          </div>
          <p className="field-note">
            Runs stop after 12 steps. Commands require explicit permission for that run and a
            configured execution sandbox.
          </p>
        </section>
      )}
      {provider && (
        <Modal title={provider.name + ' connection'} close={() => setProvider(null)}>
          <div className="provider-setup">
            <p>
              Set these variables in the server’s <code>.env</code> file, then restart Runly. Keep
              credentials out of browser code and Git.
            </p>
            <pre>{envVars[provider.id].map((k) => k + '=').join('\n')}</pre>
            <button
              className="text-button"
              onClick={async () => {
                await navigator.clipboard.writeText(
                  envVars[provider.id].map((k) => k + '=').join('\n'),
                );
                notify('Variable names copied');
              }}
            >
              <Copy />
              Copy variable names
            </button>
            <p>
              {provider.id === 'stripe'
                ? 'Configure a recurring Studio price and a signed webhook for checkout completion, paid invoices, and subscription cancellation.'
                : provider.id === 'e2b'
                  ? 'The agent creates short-lived sandboxes. Provider keys are never passed into those sandboxes.'
                  : 'An API account and available provider balance are required. Subscription access to a provider’s chat app does not necessarily include API usage.'}
            </p>
            <a
              className="button primary"
              href={providerURLs[provider.id]}
              target="_blank"
              rel="noreferrer"
            >
              Open {provider.name} console
            </a>
          </div>
        </Modal>
      )}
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
              ? 'Local files and project storage are ready to use. Connect a provider when you’re ready to generate.'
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
                : 'Subscriptions not configured'}
            </button>
          )}
        </div>
      </div>
      <div className="section-heading">
        <div>
          <h2>A clear cost for every run</h2>
          <p>Credits are separate from provider billing in your connected accounts.</p>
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
export function Admin() {
  const { user, notify } = useApp();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [grant, setGrant] = useState<any>(null);
  const load = () =>
    api('/admin')
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  if (user.role !== 'admin')
    return (
      <div className="page">
        <ErrorNotice message="Administrator access required" />
      </div>
    );
  return (
    <div className="page">
      <PageHeading
        title="Operations"
        description="Accounts, run health, and measured provider usage."
        action={
          <button className="button" onClick={() => void load()}>
            <RefreshCw />
            Refresh
          </button>
        }
      />
      {error && <ErrorNotice message={error} />}{' '}
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="admin-stats">
            <div>
              <span>Accounts</span>
              <strong>{data.users.length}</strong>
            </div>
            <div>
              <span>Active runs</span>
              <strong>
                {
                  data.jobs.filter((j: any) => ['queued', 'running', 'waiting'].includes(j.status))
                    .length
                }
              </strong>
            </div>
            <div>
              <span>Runs needing attention</span>
              <strong>{data.jobs.filter((j: any) => j.status === 'failed').length}</strong>
            </div>
          </div>
          <div className="section-heading">
            <h2>Provider costs</h2>
          </div>
          {data.costs.length ? (
            <div className="cost-table">
              <div className="table-heading">
                <span>Provider</span>
                <span>Cost recorded</span>
                <span>Unpriced records</span>
              </div>
              {data.costs.map((c: any) => (
                <div key={c.provider}>
                  <strong>{c.provider}</strong>
                  <span>{c.cost_usd === null ? 'Not available' : '$' + c.cost_usd.toFixed(4)}</span>
                  <span>{c.unpriced}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="inline-empty">No provider requests recorded</div>
          )}
          <p className="field-note">
            Text costs are estimates from the configured model rates. Unpriced image or third-party
            usage is shown explicitly and must be reconciled with provider invoices. Infrastructure
            costs are not included.
          </p>
          <div className="section-heading">
            <h2>Accounts</h2>
          </div>
          <div className="admin-users">
            {data.users.map((u: any) => (
              <div key={u.id}>
                <span>
                  <strong>{u.name}</strong>
                  <small>{u.email}</small>
                </span>
                <span>{u.plan}</span>
                <span className="mono">{u.credits.toLocaleString()} credits</span>
                <button className="button small" onClick={() => setGrant(u)}>
                  <Plus />
                  Grant credits
                </button>
              </div>
            ))}
          </div>
          <div className="section-heading">
            <h2>Recent runs</h2>
          </div>
          {data.jobs.length ? (
            <div className="admin-jobs">
              {data.jobs.map((j: any) => (
                <div key={j.id}>
                  <span>{j.kind}</span>
                  <Status status={j.status} />
                  <time>{new Date(j.created_at).toLocaleString()}</time>
                  {j.error && <p>{j.error}</p>}
                </div>
              ))}
            </div>
          ) : (
            <div className="inline-empty">No runs have been submitted</div>
          )}
        </>
      )}
      {grant && (
        <Modal title={'Grant credits to ' + grant.name} close={() => setGrant(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await post('/admin/credits', {
                  userId: grant.id,
                  amount: Number(f.get('amount')),
                  reason: f.get('reason'),
                });
                setGrant(null);
                await load();
                notify('Credits granted and recorded');
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <label>
              Credits
              <input name="amount" type="number" min="1" max="100000" required />
            </label>
            <label>
              Reason
              <input
                name="reason"
                minLength={3}
                maxLength={200}
                required
                placeholder="Testing allowance"
              />
            </label>
            <div className="modal-actions">
              <button className="button primary">Grant credits</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
