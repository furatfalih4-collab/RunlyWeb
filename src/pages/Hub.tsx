import { isPicture, preparePicture, Thumbnail } from '../design/Picture';
import { DeliveryDesk, PersonalConnection } from './DeliveryDesk';
import { PluginArt, PublishingWeek, localDate } from './DeskTools';
import './desk-tools.css';
import { NetworkIcon } from './NetworkIcon';
import {
  Sparkles,
  CalendarDays,
  CalendarClock,
  Blocks,
  CircleCheck,
  Image,
  MessageCircle,
  Puzzle,
} from 'lucide-react';
import { SearchField } from '../design/SearchField';
import { detectMode } from '../../shared/intent';
import { PostComposer, type SocialDraft } from './PostComposer';
import { Choice, modes } from '../design/Choice';
import { Dictation, Prompt, ModelChoice } from '../Composer';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import {
  Plus,
  ShieldCheck,
  FolderOpen,
  MessageSquare,
  Globe,
  Code2,
  FileText,
  Link2,
  Archive,
  Pencil,
  Pin,
  Trash2,
  Check,
  ArrowUp,
  X,
  Workflow,
  Mail,
  Globe2,
  ExternalLink,
} from 'lucide-react';
import { api, post } from '../api';
import { useHistoryMenu, HistoryOptions } from '../design/HistoryMenu';
import { useApp } from '../App';
import { ErrorNotice, Loading, Empty, Modal, Status } from '../components';
export default function Hub({
  section,
}: {
  section: 'new' | 'chats' | 'plugins' | 'connect' | 'schedule';
}) {
  const navigate = useNavigate(),
    { user, refresh, revision, notify } = useApp();
  const { open } = useHistoryMenu();
  const location = useLocation();
  const [items, setItems] = useState<any[]>([]),
    [projects, setProjects] = useState<any[]>([]),
    [loading, setLoading] = useState(true),
    [searching, setSearching] = useState(false),
    [pluginFilter, setPluginFilter] = useState(false),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [archived, setArchived] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (section !== 'new' && section !== 'plugins') return;
    const controller = new AbortController();
    const signal = controller.signal;
    const load =
      section === 'plugins'
        ? api('/plugins', { signal }).then(setItems)
        : api('/projects', { signal }).then(setProjects);
    void load
      .catch((e) => {
        if (!signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [section, revision]);
  useEffect(() => {
    if (section !== 'new') return;
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        navigate('/workspace');
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [section, navigate]);
  async function newChat(projectId?: string) {
    setBusy(true);
    try {
      const c = await post('/chats', { projectId });
      await refresh();
      navigate('/chat/' + c.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (section !== 'chats') return;
    const controller = new AbortController();
    const signal = controller.signal;
    const q = query.trim();
    const params = new URLSearchParams({ q, archived: String(archived) });
    setSearching(true);
    setError('');
    const timer = window.setTimeout(
      () => {
        void api('/chats?' + params, { signal })
          .then((rows) => {
            if (!signal.aborted) setItems(rows);
          })
          .catch((e) => {
            if (!signal.aborted) setError(e.message);
          })
          .finally(() => {
            if (signal.aborted) return;
            setLoading(false);
            setSearching(false);
          });
      },
      q ? 180 : 0,
    );
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, archived, section, revision]);
  if (section === 'connect' || section === 'schedule')
    return <Connections key={section} schedule={section === 'schedule'} />;
  if (section === 'new')
    return (
      <div className="new-chat-page">
        <div className="new-chat-center">
          <Link className="phone-tools" to="/connect">
            <span>
              <Mail />
              <Globe2 />
              <Workflow />
            </span>
            Connect your tools
          </Link>

          <h1>
            <span className="desktop-question">What are we working on</span>
            <span className="mobile-only">What’s the vision</span>
            {user.name.split(' ')[0] && !['Personal', 'Local'].includes(user.name.split(' ')[0])
              ? ', ' + user.name.split(' ')[0]
              : ''}
            ?
          </h1>

          <NewComposer projects={projects} />
          <div className="starter-prompts">
            {[
              [
                Globe,
                'Build a website',
                'Build a responsive website for my business. First ask me about the business and what visitors should do.',
              ],
              [
                Code2,
                'Make an application',
                'Help me build an application. Start by clarifying who it is for and the main workflow.',
              ],
              [
                FileText,
                'Work through an idea',
                'Help me shape a business idea. Ask me one focused question at a time.',
              ],
            ].map(([Icon, title, prompt]: any) => (
              <button
                key={title}
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('runly:prompt', {
                      detail: { prompt, mode: Icon === FileText ? 'chat' : 'agent' },
                    }),
                  )
                }
              >
                <Icon />
                <span>{title}</span>
              </button>
            ))}
          </div>
        </div>
        <ActivityTray />
      </div>
    );
  const filtered =
    section === 'chats'
      ? items
      : items.filter(
          (c) =>
            (!pluginFilter || c.enabled) &&
            [c.name, c.category, c.description, c.permission]
              .join(' ')
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
        );
  return (
    <div
      className={'hub-page' + (section === 'chats' ? ' chats-page' : ' plugins-page tools-page')}
    >
      <header className="hub-heading">
        <div>
          <h1>{section === 'plugins' ? 'Plugins' : 'Chats'}</h1>
          {section === 'plugins' && <p>Choose which tools Runly can use in your conversations.</p>}
        </div>
        {section === 'plugins' && (
          <Link className="button" to="/connect">
            <Link2 />
            Manage connectors
          </Link>
        )}
        {section !== 'plugins' && (
          <button className="button primary" disabled={busy} onClick={() => void newChat()}>
            <Plus />
            New chat
          </button>
        )}
      </header>
      {error && <ErrorNotice message={error} />}
      <div className="hub-toolbar">
        <SearchField
          focusKey={
            section === 'chats' && location.search === '?search=1' ? location.key : undefined
          }
          label={section === 'plugins' ? 'Search plugins' : 'Search chats'}
          placeholder={section === 'plugins' ? 'Search plugins' : 'Search titles and messages'}
          value={query}
          onChange={setQuery}
        />
        {section === 'plugins' && (
          <button
            className="button"
            aria-pressed={pluginFilter}
            onClick={() => setPluginFilter(!pluginFilter)}
          >
            {items.filter((p) => p.enabled).length} enabled
          </button>
        )}
        {section !== 'plugins' && (
          <button className="button" aria-pressed={archived} onClick={() => setArchived(!archived)}>
            <Archive />
            {archived ? 'Show active' : 'Archived'}
          </button>
        )}
      </div>
      {section === 'chats' && (
        <p className="list-status" role="status">
          {searching
            ? 'Searching…'
            : query.trim()
              ? filtered.length + (filtered.length === 1 ? ' matching chat' : ' matching chats')
              : archived
                ? 'Archived conversations'
                : 'Recent conversations'}
        </p>
      )}
      {loading ? (
        <Loading />
      ) : section === 'plugins' ? (
        <div className="plugin-grid">
          {!filtered.length && (
            <Empty
              title="No matching plugins"
              action={
                <button
                  className="button"
                  onClick={() => {
                    setQuery('');
                    setPluginFilter(false);
                  }}
                >
                  Show all plugins
                </button>
              }
            >
              Try a different keyword or clear the filter.
            </Empty>
          )}
          {filtered.map((p) => (
            <article className="plugin-card" key={p.id}>
              <PluginArt id={p.id} />
              <div className="plugin-category">{p.category}</div>
              <h2>{p.name}</h2>
              <p>{p.description}</p>
              <div className="plugin-permission">
                <ShieldCheck />
                {p.permission}
              </div>
              <div className="plugin-controls">
                <button
                  className={'button ' + (p.enabled ? 'subtle' : 'primary')}
                  aria-label={p.name + ' plugin'}
                  aria-pressed={p.enabled}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api('/plugins/' + p.id, {
                        method: 'PATCH',
                        body: JSON.stringify({ enabled: !p.enabled }),
                      });
                      setItems((previous) =>
                        previous.map((item) =>
                          item.id === p.id ? { ...item, enabled: !item.enabled } : item,
                        ),
                      );
                      notify(p.enabled ? 'Tool disabled' : 'Tool enabled for conversations');
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {p.enabled ? (
                    <>
                      <Check />
                      Enabled
                    </>
                  ) : (
                    <>
                      <Plus />
                      Enable tool
                    </>
                  )}
                </button>
                {p.enabled && (
                  <Link
                    to="/workspace"
                    state={{
                      toolPrompt:
                        p.id === 'project-search'
                          ? 'Search my project files for '
                          : p.id === 'data-inspector'
                            ? 'Summarize the columns in my CSV file '
                            : 'Write a private social post draft about ',
                    }}
                  >
                    Try in chat <ExternalLink />
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : filtered.length ? (
        <div className="chat-list" aria-busy={searching}>
          {filtered.map((c) => (
            <article key={c.id} className="hub-item" onContextMenu={(e) => open(e, c)}>
              <Link to={'/chat/' + c.id}>
                <div className="hub-item-icon">
                  {c.pinned ? <Pin aria-label="Pinned" /> : <MessageSquare />}
                </div>
                <div className="chat-row-title">
                  <h2 title={c.name}>{c.name}</h2>
                  {!c.is_workspace && c.project_name !== c.name && <p>{c.project_name}</p>}
                </div>
                <time dateTime={new Date(c.updated_at).toISOString()}>
                  {new Date(c.updated_at).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </time>
              </Link>
              <HistoryOptions item={c} />
            </article>
          ))}
        </div>
      ) : searching ? (
        <Loading />
      ) : (
        <Empty title={query ? 'No matches' : archived ? 'Nothing archived' : 'No chats yet'}>
          {query ? 'Try a different name.' : 'Send a message to start your first chat.'}
        </Empty>
      )}
    </div>
  );
}
function NewComposer({ projects }: { projects: any[] }) {
  const { state } = useLocation();
  const [prompt, setPrompt] = useState<string>(state?.toolPrompt ?? ''),
    [model, setModel] = useState('auto'),
    [projectId, setProjectId] = useState(''),
    [mode, setMode] = useState('auto'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [attachment, setAttachment] = useState<File | null>(null);
  const navigate = useNavigate(),
    { refresh, config } = useApp(),
    input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const fn = (e: Event) => {
      const { prompt, mode } = (e as CustomEvent).detail;
      setMode(mode);
      setPrompt(prompt);
      input.current?.focus();
    };
    window.addEventListener('runly:prompt', fn);
    return () => window.removeEventListener('runly:prompt', fn);
  }, []);
  const availableProjects = projects.filter((p) => p.role !== 'viewer');
  async function submit() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const upload = attachment && isPicture(attachment) ? await preparePicture(attachment) : null;
      if (attachment && !upload && attachment.size > 200000)
        throw new Error('Choose a text file under 200 KB');
      const kind = mode === 'auto' ? detectMode(prompt, !!attachment) : mode;
      if (kind === 'video' && prompt.length > 1000)
        throw new Error('Shorten your video prompt to 1,000 characters.');
      const c = await post('/chats', {
        projectId: projectId || undefined,
        kind: ['image', 'video'].includes(kind) ? kind : 'app',
        name: prompt.trim().split('\n')[0].slice(0, 80),
      });
      const image = await upload?.(c.project_id, c.id);
      if (attachment && !upload) {
        await api('/chats/' + c.id + '/files', {
          method: 'PUT',
          body: JSON.stringify({ path: attachment.name, content: await attachment.text() }),
        });
      }
      let runError = '';
      try {
        await post('/chats/' + c.id + '/jobs', {
          kind,
          prompt,
          config: {
            model,
            referenceJobId: kind === 'image' || kind === 'video' ? image?.id : undefined,
          },
        });
      } catch (e) {
        runError = (e as Error).message;
        await api('/chats/' + c.id, { method: 'PATCH', body: JSON.stringify({ draft: prompt }) });
      }
      void refresh().catch((e) => setError(e.message));
      navigate('/chat/' + c.id, {
        state: { model, startMode: mode, startError: runError, draft: runError ? prompt : '' },
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="welcome-composer-wrap">
      {error && <ErrorNotice message={error} />}
      <form
        className="welcome-composer"
        data-empty={!prompt.trim()}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Prompt
          ref={input}
          aria-label="Message Runly"
          placeholder={mode === 'agent' ? 'Build a website for…' : 'Message Runly'}
          maxLength={mode === 'video' ? 1000 : 16000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        {attachment && (
          <div className="attachment-chip">
            {isPicture(attachment) ? <Thumbnail file={attachment} /> : <FileText />}
            {attachment.name}
            <button
              type="button"
              className="icon-button"
              aria-label="Remove attachment"
              onClick={() => setAttachment(null)}
            >
              <X />
            </button>
          </div>
        )}
        <div className="welcome-composer-tools">
          <div>
            <label className="icon-button" title="Attach a text file or picture">
              <Plus />
              <input
                type="file"
                aria-label="Attach a text file or picture"
                accept="image/png,image/jpeg,image/webp,.txt,.md,.csv,.json,.html,.css,.js,.ts,.tsx,.jsx,.py,.sql"
                onChange={(e) => {
                  setAttachment(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
            </label>
            <Choice label="Conversation mode" value={mode} change={setMode} options={modes} />
            {config.models.length > 1 && ['agent', 'chat'].includes(mode) && (
              <ModelChoice value={model} change={setModel} />
            )}
            {availableProjects.length > 0 && (
              <Choice
                label="Project context"
                className="choice-button context-choice"
                value={projectId}
                change={setProjectId}
                options={[
                  ['', 'No project'],
                  ...availableProjects.map((p): [string, string] => [p.id, p.name]),
                ]}
              >
                <FolderOpen size={16} />
                {projectId && (
                  <span>{availableProjects.find((p) => p.id === projectId)?.name}</span>
                )}
              </Choice>
            )}
            <Dictation
              disabled={busy}
              append={(s) => setPrompt((old) => [old, s].filter(Boolean).join(' ').slice(0, 16000))}
            />
          </div>
          <button
            className="composer-send"
            aria-label="Send message"
            disabled={!prompt.trim() || busy}
          >
            {busy ? <span className="loading-stroke" /> : <ArrowUp />}
          </button>
        </div>
      </form>
      <p className={mode === 'chat' || mode === 'auto' ? 'sr-only' : 'composer-footnote'}>
        {mode === 'auto'
          ? 'Auto chooses how to respond to your prompt.'
          : mode === 'agent'
            ? 'Runly can create and edit files. Review changes before you use them.'
            : mode === 'chat'
              ? 'Enter to send. Shift + Enter for a new line.'
              : 'Generated media is saved with this conversation.'}
      </p>
    </div>
  );
}
type Account = {
  id: string;
  provider: string;
  account_name: string;
  scopes: string;
  status: string;
  expires_at: number | null;
};
type Provider = { id: string; name: string; note: string; available: boolean };
const renewal = (a: Account) =>
  a.status === 'reconnect' || !!(a.expires_at && a.expires_at < Date.now());
const categories = [
  ['All connectors', Blocks],
  ['Enabled', CircleCheck],
  ['Social posts', MessageCircle],
  ['Photos & video', Image],
] as const;
function Connections({ schedule }: { schedule: boolean }) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState(false),
    [editing, setEditing] = useState<SocialDraft>(),
    [showWeek, setShowWeek] = useState(true),
    [disconnect, setDisconnect] = useState<Account>(),
    [day, setDay] = useState(''),
    [postFilter, setPostFilter] = useState('All posts'),
    [query, setQuery] = useState(''),
    [category, select] = useState<string>('All connectors'),
    [params] = useSearchParams();
  const { notify } = useApp();
  const load = useCallback(
    () =>
      api('/connections')
        .then(setData)
        .catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    void load();
    if (params.get('connection') === 'failed')
      setError('The account connection was not completed. Check permissions and try again.');
  }, [load, params]);
  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await work();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const providers: Provider[] = data?.providers ?? [];
  const accounts: Account[] = data?.accounts ?? [];
  const enabled = new Set(accounts.filter((a) => !renewal(a)).map((a) => a.provider));
  const publishable = accounts.filter(
    (a) => !['drive', 'youtube', 'higgsfield'].includes(a.provider) && !renewal(a),
  );
  const posts = data?.posts ?? [];
  const postViews = [
    ['All posts', ''],
    ['Drafts', 'draft'],
    ['Scheduled', 'scheduled'],
  ];
  const visiblePosts = posts.filter((p: any) =>
    day
      ? p.status === 'scheduled' && p.scheduled_at && localDate(new Date(p.scheduled_at)) === day
      : postFilter === 'All posts' ||
        postViews.some(([name, status]) => postFilter === name && p.status === status),
  );
  function openDraft(post?: typeof editing) {
    setEditing(post);
    setDraft(true);
  }
  const first = schedule && !posts.length;
  const editor = (
    <PostComposer
      accounts={publishable}
      initial={first ? undefined : editing}
      day={day}
      onSave={async (scheduled) => {
        setDraft(false);
        setEditing(undefined);
        setDay('');
        setPostFilter(scheduled ? 'Scheduled' : 'Drafts');
        notify(scheduled ? 'Post scheduled' : 'Draft saved');
        await load();
      }}
    />
  );
  const visible = providers.filter((p) => {
    const media = ['instagram', 'youtube', 'higgsfield'].includes(p.id);
    const group =
      category === 'Enabled'
        ? enabled.has(p.id)
        : category === 'All connectors' || (category === 'Photos & video' ? media : !media);
    return (
      group &&
      [p.name, p.note, ...accounts.filter((a) => a.provider === p.id).map((a) => a.account_name)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  return (
    <div className={'hub-page connections-page tools-page' + (schedule ? ' automations-page' : '')}>
      <header className="hub-heading">
        <div>
          <h1>{schedule ? 'Schedule' : 'Connectors'}</h1>
          <p>
            {schedule
              ? 'Plan your week, review drafts and choose when to publish.'
              : 'Manage the accounts Runly can use to share your work.'}
          </p>
        </div>
        {schedule ? (
          <button
            className="button"
            aria-expanded={showWeek}
            onClick={() => {
              setDay('');
              setShowWeek(!showWeek);
            }}
          >
            <CalendarDays />
            {showWeek ? 'Hide calendar' : 'Show calendar'}
          </button>
        ) : (
          <Link className="button" to="/schedule">
            <CalendarDays /> Open schedule
          </Link>
        )}
      </header>
      {error && <ErrorNotice message={error} />}
      {!schedule && data && <DeliveryDesk accounts={accounts} />}
      {!schedule && <SearchField label="Search connectors" value={query} onChange={setQuery} />}
      {!data ? (
        !error && <Loading />
      ) : (
        <>
          {!schedule && (
            <div className="catalog">
              <nav aria-label="Filter connectors">
                {categories.map(([name, Icon]) => (
                  <button key={name} aria-pressed={name === category} onClick={() => select(name)}>
                    <Icon />
                    {name}
                    {name === 'Enabled' && <span>{enabled.size}</span>}
                  </button>
                ))}
                <Link to="/plugins">
                  <Puzzle />
                  Plugins
                </Link>
              </nav>
              <div>
                <div className="connection-grid">
                  {visible.map((p) => {
                    const linked = accounts.filter((a) => a.provider === p.id);
                    return (
                      <article className="connection-card" key={p.id}>
                        <div
                          className="network-icon"
                          data-network={p.id}
                          data-enabled={enabled.has(p.id)}
                        >
                          <NetworkIcon name={p.id} />
                        </div>
                        <div>
                          <h2>{p.name}</h2>
                          <p>{p.note}</p>
                        </div>
                        {linked.map((a) => (
                          <div className="connected-account" key={a.id}>
                            <strong>{a.account_name}</strong>
                            <span>{renewal(a) ? 'Renewal required' : 'Connected'}</span>
                            <details>
                              <summary>Permissions</summary>
                              <p>{a.scopes.split(/[ ,]+/).join(', ')}</p>
                            </details>
                            <button
                              className="text-button"
                              disabled={busy}
                              onClick={() => setDisconnect(a)}
                            >
                              Disconnect
                            </button>
                          </div>
                        ))}
                        {p.available ? (
                          p.id === 'higgsfield' ? (
                            <PersonalConnection reload={load} linked={!!linked.length} />
                          ) : (
                            <button
                              className="button"
                              disabled={busy}
                              onClick={() =>
                                void act(async () => {
                                  const r = await post('/connections/' + p.id + '/authorize');
                                  window.location.assign(r.url);
                                })
                              }
                            >
                              <ExternalLink />
                              {linked.length ? 'Reconnect' : 'Connect ' + p.name}
                            </button>
                          )
                        ) : (
                          <span className="connection-unavailable">Setup required</span>
                        )}
                      </article>
                    );
                  })}
                  {!visible.length && (
                    <div className="catalog-empty" role="status">
                      <p>
                        {category === 'Enabled' && !enabled.size
                          ? 'No connected accounts yet.'
                          : 'No matching connectors.'}
                      </p>
                      <button
                        className="button"
                        onClick={() => {
                          select('All connectors');
                          setQuery('');
                        }}
                      >
                        Show all connectors
                      </button>
                    </div>
                  )}
                </div>
                <p className="catalog-note">
                  Runly keeps connection credentials encrypted on the server. You can disconnect at
                  any time.
                  {providers.some((p) => !p.available) &&
                    ' An administrator must configure unavailable providers first.'}
                </p>
              </div>
            </div>
          )}
          {schedule && showWeek && (
            <PublishingWeek
              posts={posts}
              selected={day}
              onSelect={(date) => {
                setDay(date);
                setPostFilter('All posts');
              }}
            />
          )}
          {schedule && (
            <Link className="schedule-routine" to="/automations">
              <Workflow /> Automations <span>Create recurring drafts</span>
              <ExternalLink />
            </Link>
          )}
          {first && (
            <section className="first-post">
              <div className="post-heading">
                <CalendarClock />
                <h2>Write your first post</h2>
              </div>
              {editor}
            </section>
          )}
          {first && day && <p role="status">Nothing scheduled for this day</p>}
          {schedule && !first && (
            <div className="schedule-actions">
              <Link to="/connect">
                <Link2 />
                {accounts.length ? 'Manage connected accounts' : 'Connect a social account'}
              </Link>
              <button className="button primary" onClick={() => openDraft()}>
                <Plus /> New post
              </button>
            </div>
          )}
          {!first && (
            <section className="content-desk" aria-labelledby="content-desk-title">
              <div className="section-heading">
                <div>
                  <h2 id="content-desk-title">
                    {day
                      ? 'Scheduled for ' +
                        new Date(day + 'T12:00').toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })
                      : schedule
                        ? 'Your posts'
                        : 'Content desk'}
                  </h2>
                </div>
                {!schedule && (
                  <button className="button primary" onClick={() => openDraft()}>
                    <Plus />
                    New content draft
                  </button>
                )}
              </div>
              {schedule && (
                <nav className="post-filters" aria-label="Filter posts">
                  {postViews.map(([name, status]) => (
                    <button
                      key={name}
                      className="button"
                      aria-pressed={!day && postFilter === name}
                      onClick={() => {
                        setDay('');
                        setPostFilter(name);
                      }}
                    >
                      {name}
                      <span>{posts.filter((p: any) => !status || p.status === status).length}</span>
                    </button>
                  ))}
                </nav>
              )}
              {visiblePosts.length ? (
                <div className="content-posts">
                  {visiblePosts.map((p: any) => (
                    <article key={p.id}>
                      <div>
                        <Status status={p.status} />
                        {p.connection_id && (
                          <span>
                            {accounts.find((a) => a.id === p.connection_id)?.account_name}
                          </span>
                        )}
                        <time>{new Date(p.scheduled_at || p.created_at).toLocaleString()}</time>
                      </div>
                      <p>{p.content}</p>
                      {p.error && <ErrorNotice message={p.error} />}
                      <div className="content-actions">
                        {p.status === 'draft' && (
                          <button className="button" disabled={busy} onClick={() => openDraft(p)}>
                            <Pencil /> Edit draft
                          </button>
                        )}
                        {p.status === 'draft' &&
                          publishable.some(
                            (a) =>
                              a.id === p.connection_id &&
                              (a.provider !== 'instagram' || p.media_url),
                          ) && (
                            <button
                              className="button primary"
                              disabled={busy}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    'Publish this post to ' +
                                      accounts.find((a) => a.id === p.connection_id)?.account_name +
                                      ' now?',
                                  )
                                )
                                  void act(() => post('/content/' + p.id + '/publish'));
                              }}
                            >
                              Publish now
                            </button>
                          )}
                        <button
                          className="button subtle"
                          disabled={busy || p.status === 'publishing'}
                          onClick={() =>
                            void act(() => api('/content/' + p.id, { method: 'DELETE' }))
                          }
                        >
                          <Trash2 />
                          {p.status === 'scheduled' ? 'Cancel scheduled post' : 'Remove'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <Empty
                  title={
                    day
                      ? 'Nothing scheduled for this day'
                      : postFilter === 'All posts'
                        ? 'No posts yet'
                        : 'No ' + postFilter.toLowerCase()
                  }
                  action={
                    <button className="button" onClick={() => openDraft()}>
                      Create a draft
                    </button>
                  }
                >
                  {publishable.length
                    ? 'Draft a post and review it before scheduling.'
                    : 'Start a draft now. Connect a publishing account when you’re ready to schedule.'}
                </Empty>
              )}
            </section>
          )}
        </>
      )}
      {disconnect && (
        <Modal
          title={'Disconnect ' + disconnect.account_name + '?'}
          close={() => setDisconnect(undefined)}
        >
          <p>Runly will lose access to this account. Scheduled posts will return to drafts.</p>
          <div className="modal-actions">
            <button className="button" onClick={() => setDisconnect(undefined)}>
              Cancel
            </button>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => {
                setDisconnect(undefined);
                void act(async () => {
                  const result = await api('/connections/' + disconnect.id, { method: 'DELETE' });
                  notify(result.message);
                });
              }}
            >
              Disconnect account
            </button>
          </div>
        </Modal>
      )}
      {draft && (
        <Modal title={editing ? 'Edit draft' : 'New post'} close={() => setDraft(false)}>
          {editor}
        </Modal>
      )}
    </div>
  );
}

function ActivityTray() {
  const [history, set] = useState<{ id: string; name: string; updated_at: number }[]>([]);
  const [activity, toggle] = useState(false);
  const [error, report] = useState('');
  useEffect(() => {
    if (!activity) return;
    const controller = new AbortController();
    api('/chats', { signal: controller.signal })
      .then((data) =>
        set(
          data
            .sort(
              (a: { updated_at: number }, b: { updated_at: number }) => b.updated_at - a.updated_at,
            )
            .slice(0, 8),
        ),
      )
      .catch((e) => {
        if (!controller.signal.aborted) report(e.message);
      });
    return () => controller.abort();
  }, [activity]);
  return (
    <div className="home-tools">
      <button
        className="activity-toggle"
        aria-expanded={activity}
        onClick={() => toggle(!activity)}
      >
        <Sparkles size={15} />
        Activity
      </button>
      {activity && (
        <aside>
          <header>
            Recent activity
            <button aria-label="Close activity" onClick={() => toggle(false)}>
              <X size={17} />
            </button>
          </header>
          {error && <p role="alert">{error}</p>}
          {history.map((h) => (
            <Link key={h.id} to={'/chat/' + h.id}>
              <MessageSquare size={16} />
              <span>{h.name}</span>
              <time>
                {new Date(h.updated_at).toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'short',
                })}
              </time>
            </Link>
          ))}
          {!history.length && !error && <p>Start a conversation to see it here.</p>}
          <Link to="/chats">
            All conversations <ExternalLink size={14} />
          </Link>
        </aside>
      )}
    </div>
  );
}
