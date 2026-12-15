import { NetworkIcon } from './NetworkIcon';
import { Blocks, CircleCheck, Image, MessageCircle, Puzzle } from 'lucide-react';
import { SearchField } from '../design/SearchField';
import { detectMode } from '../../shared/intent';
import { Field } from '../design/Field';
import { Choice, modes } from '../design/Choice';
import { Dictation, Prompt, ModelChoice } from '../Composer';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  FolderOpen,
  MessageSquare,
  Globe,
  Code2,
  FileText,
  Link2,
  Archive,
  Pencil,
  MoreHorizontal,
  Trash2,
  Check,
  ArrowUp,
  X,
  CalendarDays,
  Workflow,
  Mail,
  Globe2,
  ExternalLink,
} from 'lucide-react';
import { api, post } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading, Empty, Modal, Status } from '../components';
export default function Hub({
  section,
}: {
  section: 'new' | 'chats' | 'plugins' | 'connect' | 'automations';
}) {
  const navigate = useNavigate(),
    { user, refresh, revision, notify } = useApp();
  const [actions, showActions] = useState<any>();
  const [items, setItems] = useState<any[]>([]),
    [projects, setProjects] = useState<any[]>([]),
    [loading, setLoading] = useState(true),
    [searching, setSearching] = useState(false),
    [pluginFilter, setPluginFilter] = useState(false),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [archived, setArchived] = useState(false),
    [dialog, setDialog] = useState<any>(null),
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
  async function mutate(item: any, action: string, value?: string) {
    try {
      if (action === 'delete') {
        await api('/chats/' + item.id, { method: 'DELETE' });
      } else
        await api('/chats/' + item.id, {
          method: 'PATCH',
          body: JSON.stringify(
            action === 'rename' ? { name: value } : { archived: !item.archived },
          ),
        });
      setDialog(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (section === 'connect' || section === 'automations')
    return <Connections key={section} schedule={section === 'automations'} />;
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
    <div className={'hub-page' + (section === 'chats' ? ' chats-page' : '')}>
      <header className="hub-heading">
        <div>
          <h1>{section === 'plugins' ? 'Plugins' : 'Chats'}</h1>
          {section === 'plugins' && (
            <p>Choose the tools Runly can use. You stay in control of their permissions.</p>
          )}
        </div>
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
          label={section === 'plugins' ? 'Search plugins' : 'Search chats'}
          placeholder={
            section === 'plugins'
              ? 'Search tools, permissions, or categories'
              : 'Search titles and messages'
          }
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
              <div className={'plugin-art ' + p.id}>
                {p.id === 'project-search' ? (
                  <Search />
                ) : p.id === 'data-inspector' ? (
                  <Code2 />
                ) : (
                  <CalendarDays />
                )}
              </div>
              <div className="plugin-category">{p.category}</div>
              <h2>{p.name}</h2>
              <p>{p.description}</p>
              <div className="plugin-permission">
                <Check />
                {p.permission}
              </div>
              <button
                className={'button ' + (p.enabled ? 'subtle' : 'primary')}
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
            </article>
          ))}
        </div>
      ) : filtered.length ? (
        <div className="chat-list" aria-busy={searching}>
          {filtered.map((c) => (
            <article key={c.id} className="hub-item">
              <Link to={'/chat/' + c.id}>
                <div className="hub-item-icon">
                  <MessageSquare />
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
              <button
                className="mobile-only phone-row-action"
                aria-label={'Options for ' + c.name}
                onClick={() => showActions(c)}
              >
                <MoreHorizontal />
              </button>
              <div className="hub-item-actions">
                <button
                  className="icon-button"
                  aria-label={'Rename ' + c.name}
                  onClick={() => setDialog({ action: 'rename', item: c })}
                >
                  <Pencil />
                </button>
                <button
                  className="icon-button"
                  aria-label={(c.archived ? 'Restore ' : 'Archive ') + c.name}
                  onClick={() => void mutate(c, 'archive')}
                >
                  <Archive />
                </button>
                <button
                  className="icon-button"
                  aria-label={'Delete ' + c.name}
                  onClick={() => setDialog({ action: 'delete', item: c })}
                >
                  <Trash2 />
                </button>
              </div>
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
      {actions && (
        <Modal title={actions.name} close={() => showActions(undefined)}>
          <div className="phone-sheet">
            <button
              onClick={() => {
                showActions(undefined);
                setDialog({ action: 'rename', item: actions });
              }}
            >
              <Pencil />
              Rename
            </button>
            <button
              onClick={() => {
                showActions(undefined);
                void mutate(actions, 'archive');
              }}
            >
              <Archive />
              {actions.archived ? 'Restore' : 'Archive'}
            </button>
            <button
              onClick={() => {
                showActions(undefined);
                setDialog({ action: 'delete', item: actions });
              }}
            >
              <Trash2 />
              Delete
            </button>
          </div>
        </Modal>
      )}
      {dialog && (
        <Modal
          title={
            dialog.action === 'delete'
              ? 'Delete ' + dialog.item.name + '?'
              : 'Rename ' + dialog.item.name
          }
          close={() => setDialog(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const data = new FormData(e.currentTarget);
              try {
                await mutate(dialog.item, dialog.action, String(data.get('name') || ''));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {dialog.action === 'delete' ? (
              <p>This permanently deletes the conversation and its history.</p>
            ) : (
              <label>
                Name
                <input
                  name="name"
                  defaultValue={dialog.item.name}
                  required
                  maxLength={100}
                  autoFocus
                />
              </label>
            )}
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="button primary" disabled={busy}>
                {busy ? 'Saving…' : dialog.action === 'delete' ? 'Delete permanently' : 'Save'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
function NewComposer({ projects }: { projects: any[] }) {
  const [prompt, setPrompt] = useState(''),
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
      if (attachment && attachment.size > 200000)
        throw new Error('Choose a text file under 200 KB');
      const kind = mode === 'auto' ? detectMode(prompt, !!attachment) : mode;
      if (kind === 'video' && prompt.length > 1000)
        throw new Error('Shorten your video prompt to 1,000 characters.');
      const c = await post('/chats', {
        projectId: projectId || undefined,
        kind: ['image', 'video'].includes(kind) ? kind : 'app',
        name: prompt.trim().split('\n')[0].slice(0, 80),
      });
      if (attachment) {
        await api('/chats/' + c.id + '/files', {
          method: 'PUT',
          body: JSON.stringify({ path: attachment.name, content: await attachment.text() }),
        });
      }
      let runError = '';
      try {
        await post('/chats/' + c.id + '/jobs', { kind, prompt, config: { model } });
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
            <FileText />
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
            <label className="icon-button" title="Attach a text file">
              <Plus />
              <input
                type="file"
                aria-label="Attach a text file"
                accept=".txt,.md,.csv,.json,.html,.css,.js,.ts,.tsx,.jsx,.py,.sql"
                onChange={(e) => setAttachment(e.target.files?.[0] || null)}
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
    [draftAccount, setDraftAccount] = useState(''),
    [draftError, setDraftError] = useState(''),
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
  const publishable = accounts.filter((a) => a.provider !== 'youtube' && !renewal(a));
  const selectedAccount = publishable.find((a) => a.id === draftAccount);
  const posts = data?.posts ?? [];
  const postViews = [
    ['All posts', ''],
    ['Drafts', 'draft'],
    ['Scheduled', 'scheduled'],
  ];
  const visiblePosts = posts.filter(
    (p: any) =>
      postFilter === 'All posts' ||
      postViews.some(([name, status]) => postFilter === name && p.status === status),
  );
  function openDraft() {
    setDraftAccount('');
    setDraftError('');
    setDraft(true);
  }
  const visible = providers.filter((p) => {
    const media = p.id === 'instagram' || p.id === 'youtube';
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
    <div className={'hub-page connections-page' + (schedule ? ' automations-page' : '')}>
      <header className="hub-heading">
        <div>
          <h1>{schedule ? 'Automations' : 'Connectors'}</h1>
          <p>
            {schedule
              ? 'Prepare a social post and choose when to publish it.'
              : 'Connect an account to schedule posts from Runly.'}
          </p>
        </div>
        {schedule ? (
          <button className="button primary" onClick={openDraft}>
            <Plus />
            New content draft
          </button>
        ) : (
          <Link className="button" to="/automations">
            Open automations
          </Link>
        )}
      </header>
      {error && <ErrorNotice message={error} />}
      {schedule ? (
        <Link className="button connected-accounts-link" to="/connect">
          <Link2 />
          Manage connected accounts
        </Link>
      ) : (
        <SearchField label="Search connectors" value={query} onChange={setQuery} />
      )}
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
                              onClick={() => {
                                if (
                                  window.confirm(
                                    'Disconnect ' +
                                      a.account_name +
                                      '? Scheduled posts will return to drafts.',
                                  )
                                )
                                  void act(async () => {
                                    const r = await api('/connections/' + a.id, {
                                      method: 'DELETE',
                                    });
                                    notify(r.message);
                                  });
                              }}
                            >
                              Disconnect
                            </button>
                          </div>
                        ))}
                        {p.available ? (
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
                        ) : (
                          <span className="connection-unavailable">Not configured</span>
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
                  Authorize access on the provider’s website. Runly stores tokens on the server. You
                  can disconnect at any time.
                  {providers.some((p) => !p.available) &&
                    ' An administrator must configure unavailable providers first.'}
                </p>
              </div>
            </div>
          )}
          <section className="content-desk" aria-labelledby="content-desk-title">
            <div className="section-heading">
              <div>
                <h2 id="content-desk-title">
                  {schedule ? 'Drafts and scheduled posts' : 'Content desk'}
                </h2>
                <p>Publishing always needs your approval.</p>
              </div>
              {!schedule && (
                <button className="button primary" onClick={openDraft}>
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
                    aria-pressed={postFilter === name}
                    onClick={() => setPostFilter(name)}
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
                      <time>{new Date(p.scheduled_at || p.created_at).toLocaleString()}</time>
                    </div>
                    <p>{p.content}</p>
                    {p.error && <ErrorNotice message={p.error} />}
                    <div className="content-actions">
                      {p.status === 'draft' && p.connection_id && (
                        <button
                          className="button primary"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm('Publish this post to the connected account now?'))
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
                  postFilter === 'All posts' ? 'No posts yet' : 'No ' + postFilter.toLowerCase()
                }
                action={
                  <button className="button" onClick={openDraft}>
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
        </>
      )}
      {draft && (
        <Modal title="Prepare content" close={() => setDraft(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setDraftError('');
              setBusy(true);
              void post('/content', {
                content: f.get('content'),
                connectionId: selectedAccount?.id,
                mediaUrl: f.get('media') || undefined,
                scheduledAt: f.get('time') ? new Date(String(f.get('time'))).getTime() : undefined,
              })
                .then(() => {
                  setDraft(false);
                  setPostFilter(f.get('time') ? 'Scheduled' : 'Drafts');
                  notify(f.get('time') ? 'Post scheduled' : 'Draft saved');
                  return load();
                })
                .catch((e) => setDraftError(e.message))
                .finally(() => setBusy(false));
            }}
          >
            <label>
              Post
              <textarea name="content" required maxLength={10000} rows={6} />
            </label>
            <label>
              Account
              <Field label="Account" value={draftAccount} onChange={setDraftAccount}>
                <option value="">Save without an account</option>
                {publishable.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.account_name} · {a.provider}
                  </option>
                ))}
              </Field>
            </label>
            {selectedAccount?.provider === 'instagram' && (
              <label>
                Public image URL
                <input name="media" type="url" placeholder="https://…" />
              </label>
            )}
            {selectedAccount ? (
              <label>
                Schedule (optional)
                <input name="time" type="datetime-local" />
                <span className="field-note">
                  Setting a time authorizes publishing. Leave it empty to save a draft.
                </span>
              </label>
            ) : (
              <p className="field-note">
                Select a connected publishing account to schedule this post.
              </p>
            )}
            {draftError && <ErrorNotice message={draftError} />}
            <button className="button primary" disabled={busy}>
              Save content
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
