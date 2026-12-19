import { Activity, ChevronDown, Trash2, FolderArchive, UserRoundCog } from 'lucide-react';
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
  users: Account[];
  resources: { id: string; name: string; owner: string; kind: string; archived: number }[];
  policy: Policy;
  audit: { id: string; actor: string; action: string; resource: string; created_at: number }[];
};
const flags = {
  maintenance: 'Maintenance mode · block member access',
  registration: 'Allow new accounts',
  builds: 'Allow software builds',
  media: 'Allow image and video generation',
};
const activityLabels: Record<string, string> = {
  'chat.create': 'Chat created',
  'chat.delete': 'Chat deleted',
  'chat.move': 'Chat moved',
  'project.create': 'Project created',
  'project.start': 'Project started',
  'project.delete': 'Project deleted',
  'member.add': 'Member added',
  'page.publish': 'Page published',
  'page.unpublish': 'Page unpublished',
  'admin.beta.approve': 'Beta access approved',
  'admin.beta.revoke': 'Beta access revoked',
  'admin.request.resolved': 'Request resolved',
  'admin.unlock': 'Admin access unlocked',
  'admin.unlock.denied': 'Admin access denied',
  'admin.alert.acknowledge': 'Alert acknowledged',
  'admin.sessions.revoke': 'Sessions revoked',
  'account.connect': 'Account connected',
  'account.disconnect': 'Account disconnected',
  'auth.admin.verified': 'Administrator verified',
  'auth.admin.revoked': 'Administrator access revoked',
  'beta.enter': 'Entered the beta',
};
function activityLabel(action: string) {
  const words = action
    .replace(/[._-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return activityLabels[action] ?? words.charAt(0).toUpperCase() + words.slice(1);
}
function AuditRow({ item }: { item: ManagementData['audit'][number] }) {
  const Icon = item.action.includes('delete')
    ? Trash2
    : item.action.includes('archive')
      ? FolderArchive
      : item.action.includes('user')
        ? UserRoundCog
        : Activity;
  const when = new Date(item.created_at);
  return (
    <li className="audit-row">
      <details>
        <summary>
          <span className="audit-icon">
            <Icon />
          </span>
          <span>
            <strong>{activityLabel(item.action)}</strong>
            <small>{item.actor}</small>
          </span>
          <time dateTime={when.toISOString()} title={when.toLocaleString()}>
            {when.toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </time>
          <ChevronDown />
        </summary>
        <dl>
          <dt>Event</dt>
          <dd>{item.action}</dd>
          <dt>Resource</dt>
          <dd>{item.resource || '—'}</dd>
          <dt>Recorded</dt>
          <dd>{when.toLocaleString()}</dd>
        </dl>
      </details>
    </li>
  );
}
export function Management({ section, grant }: { section: string; grant: (a: Account) => void }) {
  const { user, refresh, notify } = useApp();
  const [data, setData] = useState<ManagementData>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [query, search] = useState(''),
    [account, edit] = useState<Account>(),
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
                  ${(u.credits / 100).toFixed(4)} available · {u.daily_limit ?? 'Platform'} limit
                </small>
              </div>
              <button className="button small" onClick={() => edit(u)}>
                Manage
              </button>
              <button className="button small credit-action" onClick={() => grant(u)}>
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
            .filter((a) => matches(a.action, activityLabel(a.action), a.actor, a.resource))
            .map((a) => <AuditRow key={a.id} item={a} />);
  return (
    <section className="admin-section">
      <h2>{section}</h2>
      {error && !account && <ErrorNotice message={error} />}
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
            Platform credit limit (100 credits = $1) per rolling 24 hours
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
            {account.email} · {account.plan} · ${(account.credits / 100).toFixed(4)} available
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
              24-hour credit limit (100 credits = $1)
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
    </section>
  );
}
