import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  Activity,
  CircleCheck,
  Download,
  Flag,
  LoaderCircle,
  LockKeyhole,
  MessagesSquare,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Sparkles,
  Square,
  TriangleAlert,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Heading, initials, normalizeDate } from './account-parts';
import {
  api,
  ApiError,
  errorMessage,
  type AdminAccount,
  type AdminChat,
  type AiModel,
  type ChatMessage,
  type Monitor,
  type SessionCredential,
} from './api';
import { usePlans } from './catalog';
import { Choice, useConfirm } from './controls';
import { useGlide } from './motion';
import { useSession } from './session';
import { credits, ErrorState, number, Spinner, useResource } from './ui';
import { BarChart } from './usage-chart';

const views: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'monitor', label: 'Monitor', icon: Activity },
  { id: 'chats', label: 'Chats', icon: MessagesSquare },
  { id: 'models', label: 'Models', icon: Sparkles },
  { id: 'accounts', label: 'Accounts', icon: Users },
  { id: 'log', label: 'Admin log', icon: ScrollText },
];
const refreshEvery = 8000;

export function AdministrationPage() {
  const { account } = useSession();
  if (account?.role !== 'admin')
    return <ErrorState message="This account does not have administrative access." />;
  return <Administration />;
}

function Administration() {
  const { credential } = useSession();
  const [params, setParams] = useSearchParams();
  const view = views.find(({ id }) => id === params.get('view'))?.id ?? 'monitor';
  const search = params.get('search') ?? '';
  const tabs = useRef<HTMLDivElement>(null);
  useGlide(tabs, view);
  const live = useMonitor(credential!, view === 'monitor' || view === 'models');
  const go = (next: string, find = '') =>
    setParams({ view: next, ...(find && { search: find }) }, { replace: true });
  return (
    <>
      <Heading title="Administration">
        {(view === 'monitor' || view === 'models') && live.value && (
          <span className="live-mark" data-stale={!!live.error}>
            {live.error ? 'Reconnecting' : 'Live'}
          </span>
        )}
      </Heading>
      <div className="admin-tabs" role="group" aria-label="Administration sections" ref={tabs}>
        <span className="glide" aria-hidden />
        {views.map(({ id, label, icon: Icon }) => (
          <button type="button" key={id} aria-pressed={id === view} onClick={() => go(id)}>
            <Icon size={18} aria-hidden /> {label}
          </button>
        ))}
      </div>
      <div className="admin-view" key={view}>
        {view === 'accounts' && <Accounts onChats={(email) => go('chats', email)} />}
        {view === 'chats' && <Chats key={search} credential={credential!} find={search} />}
        {view === 'log' && <AdminLog credential={credential!} />}
        {(view === 'monitor' || view === 'models') &&
          (live.value ? (
            view === 'monitor' ? (
              <MonitorView
                data={live.value}
                credential={credential!}
                reload={live.reload}
                onChat={(title) => go('chats', title)}
              />
            ) : (
              <Models data={live.value} credential={credential!} reload={live.reload} />
            )
          ) : live.missing ? (
            <NotConnected />
          ) : live.error ? (
            <ErrorState message={live.error} retry={live.reload} />
          ) : (
            <Spinner />
          ))}
      </div>
    </>
  );
}

/** Keeps the last reading on screen while a new one loads, and rests in a hidden tab. */
function useMonitor(credential: SessionCredential, watching: boolean) {
  const [value, setValue] = useState<Monitor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!watching || missing) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      if (!document.hidden) {
        try {
          const next = await api.monitor(credential, abort.signal);
          if (abort.signal.aborted) return;
          setValue(next);
          setError(null);
        } catch (cause) {
          if (abort.signal.aborted) return;
          if (cause instanceof ApiError && cause.status === 404) {
            setMissing(true);
            return;
          }
          setError(errorMessage(cause));
        }
      }
      timer = setTimeout(() => void read(), refreshEvery);
    }
    void read();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [credential, watching, missing, revision]);
  return { value, error, missing, reload: () => setRevision((item) => item + 1) };
}

function NotConnected() {
  return (
    <section className="panel">
      <div className="empty-state compact">
        <Activity size={26} aria-hidden />
        <h3>Not available on this server yet</h3>
        <p>Accounts still work. This section fills in once the server supports monitoring.</p>
      </div>
    </section>
  );
}

/** Runs one admin action at a time and keeps its error next to the controls. */
function useAction(reload: () => void) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function act(id: string, action: () => Promise<unknown>) {
    if (pending) return;
    setPending(id);
    setError(null);
    try {
      await action();
      reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(null);
    }
  }
  return { pending, error, act };
}

const seconds = (ms: number) => (ms / 1000).toFixed(1) + ' s';
const percent = (part: number, whole: number) =>
  whole ? ((part / whole) * 100).toFixed(1) + '%' : '0%';
function ago(value: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(value)) / 60_000));
  if (Number.isNaN(minutes)) return value;
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min ago';
  if (minutes < 1440) return Math.round(minutes / 60) + ' h ago';
  return normalizeDate(value);
}

function MonitorView({
  data,
  credential,
  reload,
  onChat,
}: {
  data: Monitor;
  credential: SessionCredential;
  reload: () => void;
  onChat: (title: string) => void;
}) {
  const { pending, error, act } = useAction(reload);
  const [ask, confirming] = useConfirm();
  const sum = (key: 'requests' | 'errors' | 'credits') =>
    data.hours.reduce((total, hour) => total + hour[key], 0);
  const hour = (at: string) =>
    new Intl.DateTimeFormat('en-US', { weekday: 'long', hour: 'numeric' }).format(new Date(at));
  async function toggleAi() {
    if (
      !data.ai_paused &&
      !(await ask({
        title: 'Pause AI for everyone?',
        text: 'New requests wait until you resume it. Work already running continues.',
        action: 'Pause AI',
      }))
    )
      return;
    void act('ai', () => api.pauseAi(credential, !data.ai_paused));
  }
  return (
    <>
      {confirming}
      <section className="panel ai-status" data-paused={data.ai_paused}>
        <i aria-hidden>
          {data.ai_paused ? <Pause size={22} /> : <CircleCheck size={24} strokeWidth={2.2} />}
        </i>
        <div>
          <h2>{data.ai_paused ? 'AI is paused for everyone' : 'AI is running'}</h2>
          <p>
            {data.ai_paused
              ? 'New requests are held. Nothing is lost.'
              : `${number(data.running.length)} running now, ${number(data.alerts.length)} open ${data.alerts.length === 1 ? 'alert' : 'alerts'}`}
          </p>
        </div>
        <button
          className={'btn ' + (data.ai_paused ? 'btn-primary' : 'btn-secondary')}
          disabled={!!pending}
          onClick={() => void toggleAi()}
        >
          {data.ai_paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
          {data.ai_paused ? 'Resume AI' : 'Pause AI'}
        </button>
      </section>
      {error && <ErrorState message={error} />}
      <section className="panel">
        <BarChart
          title="Requests in the last 24 hours"
          unit="requests"
          first={data.hours[0] ? hour(data.hours[0].at) : ''}
          last="Now"
          empty="No requests in the last 24 hours."
          data={data.hours.map(({ at, requests }) => ({
            key: at,
            label: hour(at),
            value: requests,
          }))}
        />
        <dl className="readings">
          <div>
            <dt>Credits used</dt>
            <dd>{credits(sum('credits'))}</dd>
          </div>
          <div>
            <dt>Failed</dt>
            <dd>{percent(sum('errors'), sum('requests'))}</dd>
          </div>
          <div>
            <dt>Typical reply time</dt>
            <dd>{seconds(data.median_ms)}</dd>
          </div>
          <div>
            <dt>Active accounts</dt>
            <dd>{number(data.active_accounts)}</dd>
          </div>
        </dl>
      </section>
      <div className="admin-pair">
        <section className="panel">
          <h2>Running now</h2>
          {data.running.length ? (
            <ul className="rows">
              {data.running.map((run) => (
                <li key={run.id}>
                  <span className="row-icon" aria-hidden>
                    <LoaderCircle size={18} className="spinner" />
                  </span>
                  <div>
                    <button className="row-link" onClick={() => onChat(run.title)}>
                      {run.title}
                    </button>
                    <span>
                      {run.account.name}, {run.model}, {ago(run.started_at).toLowerCase()}
                    </span>
                  </div>
                  <button
                    className="btn btn-secondary stop"
                    disabled={!!pending}
                    onClick={() => void act(run.id, () => api.stopRun(credential, run.id))}
                  >
                    <Square size={13} fill="currentColor" aria-hidden /> Stop
                    <span className="sr-only"> {run.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="use-none">Nothing is running.</p>
          )}
        </section>
        <section className="panel">
          <h2>Alerts</h2>
          {data.alerts.length ? (
            <ul className="rows">
              {data.alerts.map((alert) => (
                <li key={alert.id}>
                  <span className={'row-icon ' + alert.level} aria-hidden>
                    <TriangleAlert size={18} />
                  </span>
                  <div className="alert-text">
                    <strong>
                      {alert.level === 'critical' && <span className="sr-only">Critical: </span>}
                      {alert.title}
                    </strong>
                    <span>{alert.detail}</span>
                    <span>{ago(alert.created_at)}</span>
                  </div>
                  <button
                    className="text-button"
                    disabled={!!pending}
                    onClick={() => void act(alert.id, () => api.resolveAlert(credential, alert.id))}
                  >
                    Resolve<span className="sr-only"> {alert.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="use-none">All clear.</p>
          )}
        </section>
      </div>
    </>
  );
}

function Models({
  data,
  credential,
  reload,
}: {
  data: Monitor;
  credential: SessionCredential;
  reload: () => void;
}) {
  const { pending, error, act } = useAction(reload);
  const total = data.models.reduce((sum, model) => sum + model.requests, 0);
  const row = (model: AiModel) => (
    <li key={model.id} data-paused={model.paused}>
      <div className="model-head">
        <h3>{model.name}</h3>
        <span>{model.paused ? 'Paused' : 'Available'}</span>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={!model.paused}
          aria-label={model.name + ' available'}
          disabled={!!pending}
          onClick={() =>
            void act(model.id, () => api.pauseModel(credential, model.id, !model.paused))
          }
        />
      </div>
      <i
        className="usage-meter"
        aria-hidden
        style={{ '--share': total ? model.requests / total : 0 } as CSSProperties}
      />
      <dl>
        <div>
          <dt>Requests</dt>
          <dd>
            {number(model.requests)} <small>({percent(model.requests, total)})</small>
          </dd>
        </div>
        <div>
          <dt>Credits used</dt>
          <dd>{credits(model.credits)}</dd>
        </div>
        <div>
          <dt>Failed</dt>
          <dd>{percent(model.errors, model.requests)}</dd>
        </div>
        <div>
          <dt>Typical reply</dt>
          <dd>{seconds(model.median_ms)}</dd>
        </div>
      </dl>
    </li>
  );
  return (
    <section className="panel">
      <h2>Models</h2>
      <p>The last 24 hours. A paused model disappears from the model picker.</p>
      {error && <ErrorState message={error} />}
      <ul className="model-list">{data.models.map(row)}</ul>
    </section>
  );
}

function download(name: string, rows: Array<Array<string | number>>) {
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const cell = (value: string | number) =>
    '"' +
    String(value)
      .replace(/^[=+\-@\t\r]/, "'$&")
      .replace(/"/g, '""') +
    '"';
  const url = URL.createObjectURL(
    new Blob([rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const chatStatus = { running: 'Running', done: 'Done', failed: 'Failed', stopped: 'Stopped' };
function Chats({ credential, find }: { credential: SessionCredential; find: string }) {
  const chats = useResource((signal) => api.adminChats(credential, signal), [credential]);
  const [search, setSearch] = useState(find);
  const [status, setStatus] = useState('all');
  const [model, setModel] = useState('all');
  const [open, setOpen] = useState<AdminChat | null>(null);
  const all = chats.value?.chats;
  const models = useMemo(() => [...new Set(all?.map((chat) => chat.model))].sort(), [all]);
  const shown = (all ?? []).filter(
    (chat) =>
      (status === 'all' || (status === 'flagged' ? !!chat.flag : chat.status === status)) &&
      (model === 'all' || chat.model === model) &&
      `${chat.title} ${chat.account.name} ${chat.account.email}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (chats.loading) return <Spinner />;
  if (!all) {
    return chats.error ? <ErrorState message={chats.error} retry={chats.retry} /> : <Spinner />;
  }
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Chats</h2>
          <p aria-live="polite">
            {number(shown.length)} of {number(all.length)} recent chats
          </p>
        </div>
        <button
          className="text-button"
          disabled={!shown.length}
          onClick={() =>
            download('runly-chats.csv', [
              ['Title', 'Account', 'Email', 'Model', 'Messages', 'Credits', 'Status', 'Updated'],
              ...shown.map((chat) => [
                chat.title,
                chat.account.name,
                chat.account.email,
                chat.model,
                chat.messages,
                chat.credits,
                chatStatus[chat.status],
                chat.updated_at,
              ]),
            ])
          }
        >
          <Download size={16} aria-hidden /> Export
        </button>
      </div>
      <div className="table-filters">
        <input
          type="search"
          aria-label="Search chats"
          placeholder="Search by title or person"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Choice
          label="Filter by status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'Any status' },
            { value: 'flagged', label: 'Flagged' },
            ...Object.entries(chatStatus).map(([value, label]) => ({ value, label })),
          ]}
        />
        <Choice
          label="Filter by model"
          value={model}
          onChange={setModel}
          options={[
            { value: 'all', label: 'Any model' },
            ...models.map((name) => ({ value: name, label: name })),
          ]}
        />
      </div>
      {shown.length ? (
        <ul className="rows chat-rows">
          {shown.map((chat) => (
            <li key={chat.id}>
              <span className="avatar" aria-hidden>
                {initials(chat.account.name)}
              </span>
              <div>
                <button className="row-link" onClick={() => setOpen(chat)}>
                  {chat.title}
                </button>
                <span>
                  {chat.account.name}, {chat.model}, {number(chat.messages)} messages
                </span>
                {chat.flag && (
                  <span className="chat-flag">
                    <Flag size={13} aria-hidden /> {chat.flag}
                  </span>
                )}
              </div>
              <div className="row-end">
                <strong data-status={chat.status}>{chatStatus[chat.status]}</strong>
                <span>{credits(chat.credits)} credits</span>
                <time dateTime={chat.updated_at}>{ago(chat.updated_at)}</time>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-state compact">No matching chats.</div>
      )}
      {open && (
        <ChatReader
          key={open.id}
          chat={open}
          credential={credential}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

const reasons = ['Support request', 'Safety review', 'Billing question', 'Bug investigation'];
/** Messages stay closed until the admin says why. The server records who opened what. */
function ChatReader({
  chat,
  credential,
  onClose,
}: {
  chat: AdminChat;
  credential: SessionCredential;
  onClose: () => void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = sheet.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const [reason, setReason] = useState('');
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!reason || pending) return;
    setPending(true);
    setError(null);
    try {
      setMessages((await api.openChat(credential, chat.id, reason)).messages);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }
  return (
    <dialog
      className="account-sheet chat-sheet"
      ref={sheet}
      aria-label={chat.title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="chat-frame">
        <header>
          <div>
            <h2>{chat.title}</h2>
            <p>
              {chat.account.name}, {chat.account.email}
            </p>
            <p>
              {chat.model}, {credits(chat.credits)} credits
            </p>
          </div>
          <button className="icon-btn" aria-label="Close chat" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </header>
        {messages ? (
          <ol className="transcript" tabIndex={0} aria-label="Messages">
            {messages.map((message) => (
              <li key={message.id} data-from={message.role}>
                <span className="sr-only">
                  {message.role === 'user' ? chat.account.name : 'Runly'}:
                </span>
                <p>{message.text}</p>
                <time dateTime={message.created_at}>{normalizeDate(message.created_at)}</time>
              </li>
            ))}
          </ol>
        ) : (
          <form className="chat-lock" onSubmit={unlock}>
            <LockKeyhole size={34} strokeWidth={1.7} aria-hidden />
            <h3>Why do you need to read this chat?</h3>
            <p>Your name, the reason and the time go in the admin log.</p>
            <fieldset>
              <legend className="sr-only">Reason</legend>
              {reasons.map((item) => (
                <label key={item}>
                  <input
                    type="radio"
                    name="reason"
                    value={item}
                    checked={reason === item}
                    onChange={() => setReason(item)}
                  />
                  {item}
                </label>
              ))}
            </fieldset>
            {error && <ErrorState message={error} />}
            <button className="btn btn-primary" disabled={!reason || pending}>
              {pending && <LoaderCircle size={16} className="spinner" aria-hidden />} Open chat
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}

function AdminLog({ credential }: { credential: SessionCredential }) {
  const log = useResource((signal) => api.audit(credential, signal), [credential]);
  if (log.error) return <ErrorState message={log.error} retry={log.retry} />;
  if (!log.value) return <Spinner />;
  const { entries } = log.value;
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Admin log</h2>
          <p>Every chat opened and every change made here.</p>
        </div>
        <button
          className="text-button"
          disabled={!entries.length}
          onClick={() =>
            download('runly-admin-log.csv', [
              ['Time', 'Admin', 'Action', 'Target', 'Reason'],
              ...entries.map((entry) => [
                entry.created_at,
                entry.actor,
                entry.action,
                entry.target,
                entry.reason,
              ]),
            ])
          }
        >
          <Download size={16} aria-hidden /> Export
        </button>
      </div>
      {entries.length ? (
        <ul className="rows">
          {entries.map((entry) => (
            <li key={entry.id}>
              <span className="row-icon" aria-hidden>
                <ScrollText size={18} />
              </span>
              <div>
                <strong>{entry.action}</strong>
                <span>{entry.target}</span>
              </div>
              <div className="row-end">
                <span>{entry.actor}</span>
                {entry.reason && <span>{entry.reason}</span>}
                <time dateTime={entry.created_at}>{ago(entry.created_at)}</time>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-state compact">Nothing logged yet.</div>
      )}
    </section>
  );
}

function Accounts({ onChats }: { onChats: (email: string) => void }) {
  const { credential, account } = useSession();
  const accounts = useResource((signal) => api.adminAccounts(credential!, signal), [credential]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminAccount | null>(null);
  const plans = usePlans();
  const filtered =
    accounts.value?.accounts.filter((user) =>
      `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  return (
    <>
      {accounts.loading && <Spinner />}
      {accounts.error && <ErrorState message={accounts.error} retry={accounts.retry} />}
      {accounts.value && (
        <section className="panel account-directory">
          <div className="panel-heading">
            <div>
              <h2>Accounts</h2>
              <p aria-live="polite">
                {number(filtered.length)} of {number(accounts.value.accounts.length)} recent
                accounts
              </p>
            </div>
            <button className="icon-btn" aria-label="Refresh accounts" onClick={accounts.retry}>
              <RefreshCw size={17} aria-hidden />
            </button>
          </div>
          <div className="table-filters">
            <label className="sr-only" htmlFor="admin-search">
              Search accounts
            </label>
            <input
              id="admin-search"
              type="search"
              placeholder="Search by name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {filtered.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th className="numeric">Available</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="member-identity">
                          <span className="avatar" aria-hidden>
                            {initials(user.name)}
                          </span>
                          <div>
                            <strong>{user.name}</strong>
                            <div className="muted">{user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {plans.catalog.find((plan) => plan.id === user.plan_id)?.name ??
                          user.plan_id}
                      </td>
                      <td>
                        <span
                          className={user.disabled ? 'member-status suspended' : 'member-status'}
                        >
                          {user.disabled ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="numeric">{number(user.credits_available)}</td>
                      <td className="row-actions">
                        <button className="text-button" onClick={() => onChats(user.email)}>
                          Chats<span className="sr-only"> from {user.email}</span>
                        </button>
                        <button className="text-button" onClick={() => setSelected(user)}>
                          Manage<span className="sr-only"> {user.email}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state compact">No matching accounts.</div>
          )}
        </section>
      )}
      {selected && (
        <ManageAccount
          key={selected.id}
          user={selected}
          ownAccount={selected.id === account?.id}
          credential={credential!}
          onCancel={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            accounts.retry();
          }}
        />
      )}
    </>
  );
}

function ManageAccount({
  user,
  ownAccount,
  credential,
  onCancel,
  onSaved,
}: {
  user: AdminAccount;
  ownAccount: boolean;
  credential: SessionCredential;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const editor = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = editor.current;
    sheet?.showModal();
    // Closing first hands focus back to the button that opened the sheet.
    return () => sheet?.close();
  }, []);
  const [limit, setLimit] = useState(user.daily_limit_credits?.toString() ?? '');
  const [disabled, setDisabled] = useState(user.disabled);
  const [revokeSessions, setRevokeSessions] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = limit === '' ? null : Number(limit);
    if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0)) {
      setError('Enter a non-negative whole number of credits.');
      return;
    }
    const updates: Parameters<typeof api.adminUpdateAccount>[2] = {};
    if (amount !== user.daily_limit_credits) updates.daily_limit_credits = amount;
    if (disabled !== user.disabled) updates.disabled = disabled;
    if (revokeSessions) updates.revoke_sessions = true;
    if (!Object.keys(updates).length) {
      onCancel();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api.adminUpdateAccount(credential, user.id, updates);
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }
  return (
    <dialog
      className="account-sheet"
      ref={editor}
      aria-label={`Manage ${user.email}`}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      <div className="panel-heading">
        <div>
          <h2>{user.name}</h2>
          <p>
            {user.email} · {user.role}
          </p>
        </div>
      </div>
      <form className="field-stack" onSubmit={submit}>
        <label>
          Daily spending limit (credits)
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
            placeholder="No daily limit"
          />
          <small className="muted">Leave blank to clear the custom limit.</small>
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            disabled={ownAccount}
            checked={disabled}
            onChange={(event) => setDisabled(event.target.checked)}
          />{' '}
          Suspend account
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            disabled={ownAccount}
            checked={revokeSessions}
            onChange={(event) => setRevokeSessions(event.target.checked)}
          />{' '}
          Revoke all sessions
        </label>
        {error && <ErrorState message={error} />}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={pending}>
            Save account changes
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
