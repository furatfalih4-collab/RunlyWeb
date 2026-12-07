import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  FolderOpen,
  MessageSquare,
  Globe,
  Code2,
  FileText,
  Puzzle,
  Link2,
  Archive,
  Pencil,
  Trash2,
  Check,
  Send,
  Paperclip,
  X,
  CalendarDays,
  ExternalLink,
} from 'lucide-react';
import { api, post } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading, Empty, Modal, Status } from '../components';
export default function Hub({ section }: { section: string }) {
  const { id } = useParams(),
    navigate = useNavigate(),
    { user, refresh, revision, notify } = useApp();
  const [items, setItems] = useState<any[]>([]),
    [projects, setProjects] = useState<any[]>([]),
    [project, setProject] = useState<any>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [archived, setArchived] = useState(false),
    [dialog, setDialog] = useState<any>(null),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      if (section === 'plugins') setItems(await api('/plugins'));
      else if (section === 'projects') setItems(await api('/projects?archived=' + archived));
      else {
        const chats = await api('/chats?archived=' + archived);
        setItems(section === 'project' ? chats.filter((c: any) => c.project_id === id) : chats);
        if (section === 'project') setProject(await api('/projects/' + id));
      }
      setProjects(await api('/projects'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [section, id, archived]);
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
  const target = section === 'projects' ? 'projects' : 'chats';
  async function mutate(item: any, action: string, value?: string) {
    try {
      if (action === 'delete') {
        await api('/' + target + '/' + item.id, { method: 'DELETE' });
      } else
        await api('/' + target + '/' + item.id, {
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
  if (section === 'connect') return <Connections />;
  if (section === 'new')
    return (
      <div className="new-chat-page">
        <div className="new-chat-center">


          <h1>
            What are we working on
            {user.name.split(' ')[0] && !['Personal', 'Local'].includes(user.name.split(' ')[0])
              ? ', ' + user.name.split(' ')[0]
              : ''}
            ?
          </h1>
          <p className="welcome-description">
            Discuss an idea, build software, or work with your project files.
          </p>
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
                  window.dispatchEvent(new CustomEvent('runly:prompt', { detail: prompt }))
                }
              >
                <Icon />
                <span>{title}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="new-chat-bottom">
          <Link to="/projects">
            <FolderOpen />
            Organize your work into projects
          </Link>
          <Link to="/plugins">
            <Puzzle />
            Add tools to your conversations
          </Link>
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
    <div className="hub-page">
      <header className="hub-heading">
        <div>
          <p className="section-overline">
            {section === 'plugins'
              ? 'Tools'
              : section === 'project'
                ? 'Project workspace'
                : 'Your workspace'}
          </p>
          <h1>
            {section === 'project'
              ? project?.name || 'Project'
              : section === 'plugins'
                ? 'Plugins'
                : section === 'projects'
                  ? 'Projects'
                  : 'Conversations'}
          </h1>
          <p>
            {section === 'plugins'
              ? 'Choose the tools Runly can use. You stay in control of their permissions.'
              : section === 'project'
                ? 'Conversations share the files and brief in this project.'
                : section === 'projects'
                  ? 'Bring the conversations, files, and context for each idea together.'
                  : 'Pick up a thought where you left it.'}
          </p>
        </div>
        {section !== 'plugins' && (
          <button
            className="button primary"
            disabled={busy}
            onClick={() =>
              section === 'projects'
                ? setDialog({ action: 'create' })
                : void newChat(section === 'project' ? id : undefined)
            }
          >
            <Plus />
            {section === 'projects' ? 'New project' : 'New chat'}
          </button>
        )}
      </header>
      {error && <ErrorNotice message={error} />}
      {section === 'project' && project && (
        <div className="project-context">
          <div>
            <FolderOpen />
            <strong>Shared context</strong>
            <button className="text-button" onClick={() => setDialog({ action: 'context' })}>
              Edit brief
            </button>
          </div>
          <p>
            {project.description ||
              'Add a brief to give every conversation in this project a common starting point.'}
          </p>
          <Link
            className="text-button"
            to={'/chat/' + items[0]?.id}
            style={!items.length ? { display: 'none' } : {}}
          >
            Open project files
          </Link>
        </div>
      )}
      <div className="hub-toolbar">
        <label className="hub-search">
          <Search />
          <input
            aria-label={'Search ' + section}
            placeholder={section === 'plugins' ? 'Search tools…' : 'Search by name…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {section !== 'plugins' && (
          <button
            className={'button subtle' + (archived ? ' selected' : '')}
            onClick={() => setArchived(!archived)}
          >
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
        <div className={section === 'projects' ? 'project-grid' : 'chat-list'}>
          {filtered.map((c) => (
            <article key={c.id} className="hub-item">
              <Link to={section === 'projects' ? '/project/' + c.id : '/chat/' + c.id}>
                <div className="hub-item-icon">
                  {section === 'projects' ? <FolderOpen /> : <MessageSquare />}
                </div>
                <div>
                  <h2>{c.name}</h2>
                  <p>
                    {section === 'projects'
                      ? c.description || 'Conversations, files, and shared context'
                      : c.is_workspace
                        ? 'Personal conversation'
                        : c.project_name}
                  </p>
                  <time>
                    {new Date(c.updated_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </time>
                </div>
              </Link>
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
        <Empty
          title={
            query
              ? 'No matches'
              : archived
                ? 'Nothing archived'
                : section === 'projects'
                  ? 'Give your next idea a home.'
                  : 'Start a conversation.'
          }
        >
          {query
            ? 'Try a different name.'
            : section === 'projects'
              ? 'Create a project to keep related conversations and files together.'
              : 'Your conversations will be saved here as you work.'}
        </Empty>
      )}
      {dialog && (
        <Modal
          title={
            dialog.action === 'create'
              ? 'New project'
              : dialog.action === 'context'
                ? 'Project brief'
                : dialog.action === 'delete'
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
                if (dialog.action === 'create') {
                  const p = await post('/projects', {
                    name: data.get('name'),
                    description: data.get('description'),
                    kind: 'app',
                  });
                  setDialog(null);
                  await refresh();
                  navigate('/project/' + p.id);
                } else if (dialog.action === 'context') {
                  await api('/projects/' + id, {
                    method: 'PATCH',
                    body: JSON.stringify({ description: data.get('description') }),
                  });
                  setDialog(null);
                  await load();
                } else await mutate(dialog.item, dialog.action, String(data.get('name') || ''));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {dialog.action === 'delete' ? (
              <p>
                This removes the{' '}
                {target === 'projects'
                  ? 'project and its conversations, files, and runs'
                  : 'conversation and its history'}
                . This cannot be undone.
              </p>
            ) : (
              <>
                {dialog.action !== 'context' && (
                  <label>
                    Name
                    <input
                      name="name"
                      defaultValue={dialog.item?.name}
                      required
                      maxLength={100}
                      autoFocus
                    />
                  </label>
                )}
                {['create', 'context'].includes(dialog.action) && (
                  <label>
                    Shared brief
                    <textarea
                      name="description"
                      defaultValue={project?.description || ''}
                      maxLength={16000}
                      rows={6}
                    />
                  </label>
                )}
              </>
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
    [projectId, setProjectId] = useState(''),
    [mode, setMode] = useState('chat'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [attachment, setAttachment] = useState<File | null>(null);
  const navigate = useNavigate(),
    { refresh } = useApp(),
    input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const fn = (e: Event) => {
      setPrompt((e as CustomEvent).detail);
      input.current?.focus();
    };
    window.addEventListener('runly:prompt', fn);
    return () => window.removeEventListener('runly:prompt', fn);
  }, []);
  async function submit() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const c = await post('/chats', {
        projectId: projectId || undefined,
        kind: ['image', 'video'].includes(mode) ? mode : 'app',
        name: prompt.trim().split('\n')[0].slice(0, 80),
      });
      if (attachment) {
        if (attachment.size > 200000) throw new Error('Choose a text file under 200 KB');
        await api('/projects/' + c.project_id + '/files', {
          method: 'PUT',
          body: JSON.stringify({ path: attachment.name, content: await attachment.text() }),
        });
      }
      let runError = '';
      try {
        await post('/chats/' + c.id + '/jobs', { kind: mode, prompt });
      } catch (e) {
        runError = (e as Error).message;
        await api('/chats/' + c.id, { method: 'PATCH', body: JSON.stringify({ draft: prompt }) });
      }
      await refresh();
      navigate('/chat/' + c.id, { state: { startError: runError, draft: runError ? prompt : '' } });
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
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}

      >
        <textarea
          ref={input}
          aria-label="Message Runly"
          placeholder="Ask anything, or describe what you want to build…"
          maxLength={16000}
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
              <Paperclip />
              <input
                type="file"
                aria-label="Attach a text file"
                accept=".txt,.md,.csv,.json,.html,.css,.js,.ts,.tsx,.jsx,.py,.sql"
                onChange={(e) => setAttachment(e.target.files?.[0] || null)}
              />
            </label>
            <select
              aria-label="Conversation mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="chat">Discuss</option>
              <option value="agent">Build</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
            </select>
            <select
              className="project-select"
              aria-label="Project context"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <button
            className="composer-send"
            aria-label="Send message"
            disabled={!prompt.trim() || busy}
          >
            <Send />
            {busy && <span className="sr-only">Starting conversation</span>}
          </button>
        </div>
      </form>
      <p className="composer-footnote">
        {mode === 'agent'
          ? 'Runly can create and edit files. Review changes before you use them.'
          : mode === 'chat'
            ? 'Enter to send. Shift + Enter for a new line.'
            : 'Generated media is saved with this conversation.'}
      </p>
    </div>
  );
}
function Connections() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState(false),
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
  return (
    <div className="hub-page">
      <header className="hub-heading">
        <div>
          <p className="section-overline">Accounts and content</p>
          <h1>Connect</h1>
          <p>Connect your accounts. Prepare content here, then choose when it goes live.</p>
        </div>
        <button className="button primary" onClick={() => setDraft(true)}>
          <Plus />
          New content draft
        </button>
      </header>
      {error && <ErrorNotice message={error} />}
      <div className="connection-notice">
        <Shield />
        <p>
          Authorization happens on the account’s official website. Runly stores access tokens on the
          server. You can disconnect at any time.
        </p>
      </div>
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="connection-grid">
            {data.providers.map((p: any) => {
              const accounts = data.accounts.filter((a: any) => a.provider === p.id);
              return (
                <article className="connection-card" key={p.id}>
                  <div className="connection-letter">
                    {p.name === 'YouTube' ? 'YT' : p.name === 'LinkedIn' ? 'in' : p.name.charAt(0)}
                  </div>
                  <h2>{p.name}</h2>
                  <p>{p.note}</p>
                  {accounts.map((a: any) => (
                    <div className="connected-account" key={a.id}>
                      <strong>{a.account_name}</strong>
                      <span>
                        {a.status === 'reconnect' || (a.expires_at && a.expires_at < Date.now())
                          ? 'Renewal required'
                          : 'Connected'}
                      </span>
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
                              const r = await api('/connections/' + a.id, { method: 'DELETE' });
                              notify(r.message);
                            });
                        }}
                      >
                        Disconnect
                      </button>
                    </div>
                  ))}
                  <button
                    className="button"
                    disabled={!p.available || busy}
                    onClick={() =>
                      void act(async () => {
                        const r = await post('/connections/' + p.id + '/authorize');
                        window.location.assign(r.url);
                      })
                    }
                  >
                    {p.available ? (
                      <>
                        <ExternalLink />
                        {accounts.length ? 'Reconnect' : 'Connect ' + p.name}
                      </>
                    ) : (
                      'Not available on this instance'
                    )}
                  </button>
                </article>
              );
            })}
          </div>
          <div className="section-heading">
            <div>
              <h2>Content desk</h2>
              <p>Drafts and scheduled posts. Publishing always needs your approval.</p>
            </div>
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
                      onClick={() => void act(() => api('/content/' + p.id, { method: 'DELETE' }))}
                    >
                      <Trash2 />
                      {p.status === 'scheduled' ? 'Cancel scheduled post' : 'Remove'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Your content starts here.">
              Save a draft yourself, or enable Content desk in Plugins and ask Runly to prepare one.
            </Empty>
          )}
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
              <select name="account">
                <option value="">Save without an account</option>
                {data?.accounts
                  .filter((a: any) => a.provider !== 'youtube')
                  .map((a: any) => (
                    <option value={a.id} key={a.id}>
                      {a.account_name} · {a.provider}
                    </option>
                  ))}
              </select>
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
function Shield() {
  return <Link2 />;
}
