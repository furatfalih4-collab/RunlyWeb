import { NetworkIcon } from './NetworkIcon';
import { Blocks, CircleCheck, Image, MessageCircle, Puzzle } from 'lucide-react';
import { detectMode } from '../../shared/intent';
import { Field } from '../design/Field';
import { Choice, modes } from '../design/Choice';
import { ListControls } from '../design/PhoneWorkspace';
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
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [archived, setArchived] = useState(false),
    [dialog, setDialog] = useState<any>(null),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      if (section === 'connect' || section === 'automations') return;
      if (section === 'plugins') setItems(await api('/plugins'));
      else if (section === 'chats') setItems(await api('/chats?archived=' + archived));
      setProjects(await api('/projects'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [section, archived]);
  useEffect(() => {
    setLoading(true);
    setQuery('');
    void load();
  }, [load, revision]);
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
    let active = true;
    const timer = setTimeout(
      () =>
        api('/chats?q=' + encodeURIComponent(query) + '&archived=' + archived)
          .then((rows) => {
            if (active) setItems(rows);
          })
          .catch((e) => {
            if (active) setError(e.message);
          }),
      250,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, archived, section]);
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
      await load();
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
      : items.filter((c) =>
          (c.name + ' ' + (c.description || '')).toLowerCase().includes(query.toLowerCase()),
        );
  return (
    <div className={'hub-page' + (section === 'chats' ? ' chats-page' : '')}>
      {section === 'chats' && (
        <ListControls
          name="Chats"
          query={query}
          search={setQuery}
          archived={archived}
          filter={setArchived}
        />
      )}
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
        <label className="hub-search">
          <Search />
          <input
            type="search"
            aria-label={'Search ' + section}
            placeholder={section === 'plugins' ? 'Search tools…' : 'Search by name…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {section !== 'plugins' && (
          <button className="button" aria-pressed={archived} onClick={() => setArchived(!archived)}>
            <Archive />
            {archived ? 'Show active' : 'Archived'}
          </button>
        )}
      </div>
      {loading ? (
        <Loading />
      ) : section === 'plugins' ? (
        <div className="plugin-grid">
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
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api('/plugins/' + p.id, {
                      method: 'PATCH',
                      body: JSON.stringify({ enabled: !p.enabled }),
                    });
                    await load();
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
        <div className="chat-list">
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
    <div className="hub-page connections-page">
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
          <button className="button primary" onClick={() => setDraft(true)}>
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
        <label className="catalog-search">
          <Search />
          <input
            type="search"
            placeholder="Search connectors"
            aria-label="Search connectors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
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
                <button className="button primary" onClick={() => setDraft(true)}>
                  <Plus />
                  New content draft
                </button>
              )}
            </div>
            {data.posts.length ? (
              <div className="content-posts">
                {data.posts.map((p: any) => (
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
              <Empty title="No posts yet">
                Save a draft yourself, or enable Content desk in Plugins and ask Runly to prepare
                one.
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
              void act(async () => {
                await post('/content', {
                  content: f.get('content'),
                  connectionId: f.get('account') || undefined,
                  mediaUrl: f.get('media') || undefined,
                  scheduledAt: f.get('time')
                    ? new Date(String(f.get('time'))).getTime()
                    : undefined,
                });
                setDraft(false);
                notify(f.get('time') ? 'Post scheduled' : 'Draft saved');
              });
            }}
          >
            <label>
              Post
              <textarea name="content" required maxLength={10000} rows={6} />
            </label>
            <label>
              Account
              <Field label="Account" name="account">
                <option value="">Save without an account</option>
                {data?.accounts
                  .filter((a: any) => a.provider !== 'youtube')
                  .map((a: any) => (
                    <option value={a.id} key={a.id}>
                      {a.account_name} · {a.provider}
                    </option>
                  ))}
              </Field>
            </label>
            <label>
              Public image URL (Instagram)
              <input name="media" type="url" placeholder="https://…" />
            </label>
            <label>
              Schedule (optional)
              <input name="time" type="datetime-local" />
            </label>
            <p className="field-note">
              Adding a schedule authorizes Runly to publish this content at that time. Leave it
              empty to save a draft.
            </p>
            <button className="button primary" disabled={busy}>
              Save content
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
