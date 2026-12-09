import { useState, useEffect } from 'react';
import { api, post } from '../api';
import { useApp } from '../App';
import { Modal, Loading, ErrorNotice } from '../components';

type Account = {
  id: string;
  name: string;
  email: string;
  role: string;
  plan: string;
  credits: number;
  suspended: number;
  daily_limit: number | null;
  billed: number;
};
type Policy = {
  maintenance: boolean;
  registration: boolean;
  builds: boolean;
  media: boolean;
  dailyLimit: number;
  announcement: string;
};
type ManagementData = {
  preferred: { chat: string; agent: string };
  users: Account[];
  resources: { id: string; name: string; owner: string; kind: string; archived: number }[];
  models: {
    id: string;
    tier: string;
    model: string;
    provider: string;
    enabled: boolean;
    configured: boolean;
    override: boolean;
  }[];
  policy: Policy;
  vault: boolean;
  audit: { id: string; actor: string; action: string; resource: string; created_at: number }[];
};
const flags = {
  maintenance: 'Maintenance mode · block member access',
  registration: 'Allow new accounts',
  builds: 'Allow software builds',
  media: 'Allow image and video generation',
};
export function Management({ section, grant }: { section: string; grant: (a: Account) => void }) {
  const { user, refresh, notify } = useApp();
  const [data, setData] = useState<ManagementData>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [query, search] = useState(''),
    [account, edit] = useState<Account>(),
    [provider, choose] = useState(''),
    [subscription, setSubscription] = useState<{
      accountId: string;
      status: string;
      cancelling: boolean;
    }>();
  const url = '/admin/management';
  useEffect(() => {
    const controller = new AbortController();
    api<ManagementData>(url, { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  function close() {
    edit(undefined);
    choose('');
    setSubscription(undefined);
    setError('');
  }
  async function save(body: object, path = url) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await post(path, body);
      close();
      notify('Change recorded in the activity log');
      setData(await api(url));
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return error ? <ErrorNotice message={error} /> : <Loading />;
  const matches = (...fields: string[]) =>
    fields.join(' ').toLowerCase().includes(query.toLowerCase());
  const policy = data.policy;
  const results =
    section === 'Accounts & billing'
      ? data.users
          .filter((u) => matches(u.name, u.email, u.plan))
          .map((u) => (
            <li key={u.id}>
              <div>
                <strong>{u.name}</strong>
                <small>
                  {u.email} · {u.role}
                </small>
              </div>
              <div>
                {u.suspended ? 'Suspended' : 'Active'} · {u.plan}
                <small>
                  {u.credits.toLocaleString()} credits · {u.daily_limit ?? 'Platform'} limit
                </small>
              </div>
              <button className="button small" onClick={() => edit(u)}>
                Manage
              </button>
              <button className="button small" onClick={() => grant(u)}>
                Grant credits
              </button>
            </li>
          ))
      : section === 'Projects & chats'
        ? data.resources
            .filter((r) => matches(r.owner, r.name, r.kind))
            .map((r) => (
              <li key={r.kind + r.id}>
                <div>
                  <strong>{r.name}</strong>
                  <small>
                    {r.kind === 'chat' ? 'Conversation' : 'Project'} · {r.owner}
                  </small>
                </div>
                <button
                  className="button small"
                  disabled={busy}
                  onClick={() =>
                    void save({ action: 'archive', id: r.id, kind: r.kind, archived: !r.archived })
                  }
                >
                  {r.archived ? 'Restore' : 'Archive'}
                </button>
              </li>
            ))
        : data.audit
            .filter((a) => matches(a.action, a.actor, a.resource))
            .map((a) => (
              <li key={a.id}>
                <div>
                  <strong>{a.action}</strong>
                  <small>
                    {a.actor} · {a.resource}
                  </small>
                </div>
                <time>{new Date(a.created_at).toLocaleString()}</time>
              </li>
            ));
  return (
    <section className="admin-section">
      <h2>{section}</h2>
      {error && !account && !provider && <ErrorNotice message={error} />}
      {section === 'System' ? (
        <form
          className="policy-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void save({
              action: 'system',
              policy: {
                ...Object.fromEntries(Object.keys(flags).map((k) => [k, form.has(k)])),
                announcement: form.get('announcement'),
                dailyLimit: Number(form.get('limit')),
              },
            });
          }}
        >
          <label>
            Workspace announcement
            <textarea
              name="announcement"
              maxLength={240}
              rows={2}
              defaultValue={policy.announcement}
            />
          </label>
          <label>
            Platform credit limit per rolling 24 hours
            <input
              name="limit"
              type="number"
              min="0"
              max="100000000"
              required
              defaultValue={policy.dailyLimit}
            />
          </label>
          {(Object.keys(flags) as Array<keyof typeof flags>).map((k) => (
            <label className="admin-switch" key={k}>
              <input type="checkbox" name={k} defaultChecked={policy[k]} />
              {flags[k]}
            </label>
          ))}
          <button className="button primary" disabled={busy}>
            Save settings
          </button>
        </form>
      ) : section === 'Models & keys' ? (
        <>
          <p>
            Only enabled models with a configured credential appear in chat. Automatic routing uses
            your preferred model first, then the server’s fallback order.
          </p>
          <div className="routing">
            {(['chat', 'agent'] as const).map((kind) => (
              <label key={kind}>
                {kind === 'agent' ? 'Build priority' : 'Discuss priority'}
                <select
                  value={data.preferred[kind]}
                  disabled={busy}
                  onChange={(e) => void save({ action: 'route', kind, id: e.target.value })}
                >
                  <option value="">Server default</option>
                  {data.models
                    .filter(
                      (m) =>
                        m.enabled &&
                        m.model &&
                        m.tier !== 'premium' &&
                        (m.configured || data.preferred[kind] === m.id),
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id} · {m.provider}
                        {!m.configured ? ' (unavailable)' : ''}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          </div>
          {!data.vault && (
            <p>Key rotation is locked until the server encryption key is configured.</p>
          )}
          {Array.from(new Set(data.models.map((m) => m.provider))).map((p) => {
            const group = data.models.filter((m) => m.provider === p),
              first = group[0];
            return (
              <section key={p} className="provider-group">
                <header>
                  <strong>{p}</strong>
                  <span>
                    {first.override
                      ? 'Vault override'
                      : first.configured
                        ? 'Server credential'
                        : 'No credential'}
                  </span>
                  {data.vault && (
                    <button className="button small" onClick={() => choose(p)}>
                      Manage key
                    </button>
                  )}
                </header>
                <ul className="admin-list">
                  {group.map((m) => (
                    <li key={m.id}>
                      <div>
                        {m.id}
                        <small>{m.model || 'No model mapped on server'}</small>
                      </div>
                      <button
                        disabled={busy}
                        className="button small"
                        onClick={() =>
                          void save({ action: 'model', id: m.id, enabled: !m.enabled })
                        }
                      >
                        {m.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      ) : (
        <>
          <input
            type="search"
            value={query}
            aria-label={'Search ' + section}
            placeholder={'Search ' + section.toLowerCase()}
            onChange={(e) => search(e.target.value)}
          />
          <ul className="admin-list">{results}</ul>
          {!results.length && <p>{query ? 'No matches' : 'No records yet'}</p>}
        </>
      )}
      {account && (
        <Modal title={account.name} close={close}>
          <p>
            {account.email} · {account.plan} · {account.credits} credits
          </p>
          {error && <ErrorNotice message={error} />}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save({
                action: 'account',
                id: account.id,
                suspended: f.has('suspended'),
                limit: f.get('limit') ? Number(f.get('limit')) : null,
              });
            }}
          >
            <label>
              24-hour credit limit
              <input
                name="limit"
                type="number"
                min={0}
                max={100000000}
                placeholder="Use platform limit"
                defaultValue={account.daily_limit ?? ''}
              />
            </label>
            {account.role !== 'admin' && (
              <label className="admin-switch">
                <input name="suspended" type="checkbox" defaultChecked={!!account.suspended} />
                Suspend account and revoke sessions
              </label>
            )}
            <button disabled={busy} className="button primary">
              Save account
            </button>
            {account.id !== user.id && (
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => {
                  if (confirm('Sign this account out on every device?'))
                    void save({ action: 'revoke', id: account.id });
                }}
              >
                Revoke sessions
              </button>
            )}
            {account.billed ? (
              subscription?.accountId === account.id ? (
                <>
                  <p>
                    {subscription.status} ·{' '}
                    {subscription.cancelling ? 'Ends at period close' : 'Renews automatically'}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    className="button"
                    onClick={() => {
                      if (
                        confirm(
                          subscription.cancelling
                            ? 'Resume billing at the next renewal?'
                            : 'Cancel this subscription at the end of its billing period?',
                        )
                      )
                        void save(
                          { cancel: !subscription.cancelling },
                          '/admin/subscription/' + account.id,
                        );
                    }}
                  >
                    {subscription.cancelling ? 'Resume renewal' : 'Cancel at period end'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="button"
                  onClick={() =>
                    api('/admin/subscription/' + account.id)
                      .then((result) => setSubscription({ ...result, accountId: account.id }))
                      .catch((e) => setError(e.message))
                  }
                >
                  Check Stripe subscription
                </button>
              )
            ) : (
              <p>No linked Stripe subscription</p>
            )}
          </form>
        </Modal>
      )}
      {provider && (
        <Modal title={'Manage ' + provider + ' key'} close={close}>
          {error && <ErrorNotice message={error} />}
          <form
            className="ph-no-capture"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              e.currentTarget.reset();
              void save({ action: 'credential', provider, secret: f.get('secret') });
            }}
          >
            <label>
              New API key
              <input
                name="secret"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={4096}
                required
              />
            </label>
            <p>
              The encrypted override replaces the server credential for future requests. Saved keys
              cannot be displayed.
            </p>
            <button disabled={busy} className="button primary">
              Save encrypted key
            </button>
            {data.models.some((m) => m.provider === provider && m.override) && (
              <button
                className="button"
                disabled={busy}
                type="button"
                onClick={() => void save({ action: 'credential', provider, secret: null })}
              >
                Remove override
              </button>
            )}
          </form>
        </Modal>
      )}
    </section>
  );
}
