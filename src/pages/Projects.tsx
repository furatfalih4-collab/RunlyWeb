import { Field } from '../design/Field';
import { ListControls } from '../design/PhoneWorkspace';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Archive, FileText, MessageSquare, MoreHorizontal, Pin, Plus, Search } from 'lucide-react';
import { api, post } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading, Modal } from '../components';
import {
  knowledgeExtensions,
  knowledgeFileLimit,
  projectIcons,
  type Project,
  type ProjectChat,
  type ProjectKnowledge,
} from '../../shared/types';
import { ProjectIcon } from './ProjectIcon';

const stamp = (value: number) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(value);
const projectUrl = (id: string) => '/project/' + id;
const update = (url: string, values: object) =>
  api(url, { method: 'PATCH', body: JSON.stringify(values) });

export function ProjectForm({
  project,
  save,
  close,
}: {
  project?: Project;
  save: (values: object) => Promise<void>;
  close: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const form = (
    <form
      className="project-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        setError('');
        try {
          await save(values);
        } catch (error) {
          setError((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Project name
        <input
          name="name"
          defaultValue={project?.name}
          required
          maxLength={100}
          autoFocus={!project}
        />
      </label>
      <fieldset className="project-icon-picker">
        <legend>Project icon</legend>
        {projectIcons.map((name) => (
          <label key={name} title={name}>
            <input
              type="radio"
              name="icon"
              value={name}
              aria-label={name}
              defaultChecked={(project?.icon || 'folder') === name}
            />
            <ProjectIcon name={name} />
          </label>
        ))}
      </fieldset>
      <label>
        Project instructions
        <textarea
          name="instructions"
          defaultValue={project?.instructions}
          rows={5}
          maxLength={8000}
        />
        <span className="project-note">
          Set preferences for how Runly responds in every conversation in this project.
        </span>
      </label>
      {project && (
        <label>
          Project brief
          <textarea
            name="description"
            defaultValue={project.description}
            rows={3}
            maxLength={16000}
          />
        </label>
      )}
      {error && <ErrorNotice message={error} />}
      <div className="modal-actions">
        <button className="button" type="button" onClick={close}>
          Cancel
        </button>
        <button className="button primary" disabled={busy}>
          {project ? 'Save changes' : 'Create project'}
        </button>
      </div>
    </form>
  );
  return project ? (
    <section className="project-settings">
      <h2>Project settings</h2>
      {form}
    </section>
  ) : (
    <Modal title="New project" close={close}>
      {form}
    </Modal>
  );
}

function ProjectIndex() {
  const navigate = useNavigate();
  const { refresh, revision } = useApp();
  const [projects, setProjects] = useState<Project[]>([]);
  const [term, setTerm] = useState('');
  const visible = projects.filter((p) => p.name.toLowerCase().includes(term.trim().toLowerCase()));
  const [archive, setArchive] = useState(false);
  const [create, setCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    api<Project[]>('/projects?archived=' + archive, { signal: abort.signal })
      .then(setProjects)
      .catch((error) => {
        if (!abort.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [archive, revision]);
  return (
    <section className="projects-page">
      <ListControls
        name="Projects"
        query={term}
        search={setTerm}
        archived={archive}
        filter={(v) => {
          setLoading(true);
          setArchive(v);
        }}
      />
      <header className="projects-heading">
        <div>
          <h1>Projects</h1>
          <p>Keep conversations and their shared context together.</p>
        </div>
        <button className="button primary" onClick={() => setCreate(true)}>
          <Plus />
          New project
        </button>
      </header>
      <nav className="project-tabs" aria-label="Project views">
        {(['Active', 'Archived'] as const).map((label) => (
          <button
            key={label}
            aria-pressed={archive === (label === 'Archived')}
            onClick={() => {
              if (archive === (label === 'Archived')) return;
              setLoading(true);
              setError('');
              setArchive(label === 'Archived');
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {error && <ErrorNotice message={error} />}
      {loading ? (
        <Loading />
      ) : visible.length ? (
        <ul className="project-rows">
          {visible.map((project) => (
            <li key={project.id}>
              <Link to={projectUrl(project.id)} className="project-row-link">
                <span className="project-row-icon">
                  <ProjectIcon name={project.icon} />
                </span>
                <span>
                  <strong>{project.name}</strong>
                  <small>
                    {project.chat_count || 0}{' '}
                    {project.chat_count === 1 ? 'conversation' : 'conversations'}
                  </small>
                </span>
                <time>{stamp(project.activity_at || project.updated_at)}</time>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        !error && (
          <div className="project-empty">
            <ProjectIcon />
            <h2>
              {term
                ? 'No matching projects'
                : archive
                  ? 'No archived projects'
                  : 'Give related conversations a home'}
            </h2>
            {!archive && !term && (
              <p>Create a project, then add instructions or reference files as you work.</p>
            )}
          </div>
        )
      )}
      {create && (
        <ProjectForm
          close={() => setCreate(false)}
          save={async (values) => {
            const project = await post<Project>('/projects', { ...values, kind: 'app' });
            navigate(projectUrl(project.id));
            void refresh();
          }}
        />
      )}
    </section>
  );
}

type Dialog =
  { action: 'rename' | 'move' | 'delete'; chat: ProjectChat } | { action: 'deleteProject' };
function ProjectDetail({ id }: { id: string }) {
  const { user, refresh, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const base = '/projects/' + id;
  const [project, setProject] = useState<Project>();
  const [destinations, setDestinations] = useState<Project[]>([]);
  const [chats, setChats] = useState<ProjectChat[]>([]);
  const [files, setFiles] = useState<ProjectKnowledge[]>([]);
  const tab = searchParams.get('view') === 'knowledge' ? 'knowledge' : 'chats';
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const settings = searchParams.get('view') === 'settings' && project?.role !== 'viewer';
  const setSettings = (editing: boolean) =>
    setSearchParams(editing ? { view: 'settings' } : {}, { replace: !editing });
  const [dialog, setDialog] = useState<Dialog>();
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [revision, setRevision] = useState(0);
  const writable = project?.role !== 'viewer' && !project?.archived;
  const owner = project?.role === 'owner';
  const reload = () => setRevision((value) => value + 1);
  useEffect(() => {
    const abort = new AbortController();
    Promise.all([
      api<Project>(base, { signal: abort.signal }),
      api<ProjectKnowledge[]>(base + '/knowledge', { signal: abort.signal }),
    ])
      .then(([project, knowledge]) => {
        setProject(project);
        setFiles(knowledge);
        setLoadError('');
      })
      .catch((error) => {
        if (!abort.signal.aborted) setLoadError(error.message);
      });
    return () => abort.abort();
  }, [base, revision]);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(
      () => {
        const params = new URLSearchParams({ projectId: id, q: query, archived: String(archived) });
        api<ProjectChat[]>('/chats?' + params, { signal: abort.signal })
          .then(setChats)
          .catch((error) => {
            if (!abort.signal.aborted) setError(error.message);
          })
          .finally(() => {
            if (!abort.signal.aborted) setLoadingChats(false);
          });
      },
      query ? 180 : 0,
    );
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [id, query, archived, revision]);
  async function act(work: () => Promise<unknown>, onError = setError) {
    setBusy(true);
    onError('');
    try {
      await work();
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const start = () =>
    act(async () => {
      const chat = await post<ProjectChat>('/chats', { projectId: id });
      navigate('/chat/' + chat.id);
      void refresh();
    });
  const [filename, setFilename] = useState('');
  useEffect(() => {
    if (tab !== 'knowledge') setFilename('');
  }, [tab]);
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('knowledge');
    if (!(file instanceof File) || !file.size) return;
    await act(async () => {
      if (file.size > knowledgeFileLimit) throw new Error('Choose a file under 200 KB.');
      let content: string;
      try {
        content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      } catch {
        throw new Error('Save this document as UTF-8 text before uploading it.');
      }
      const added = await post<ProjectKnowledge>(base + '/knowledge', { name: file.name, content });
      setFiles((rows) => [...rows, added].sort((a, b) => a.name.localeCompare(b.name)));
      form.reset();
      setFilename('');
      notify('Knowledge file added');
    });
  }
  async function openMove(chat: ProjectChat) {
    await act(async () => {
      const projects = await api<(Project & { owner_id: string })[]>('/projects');
      setDestinations(
        projects.filter((project) => project.id !== id && project.owner_id === user.id),
      );
      setDialogError('');
      setDialog({ action: 'move', chat });
    });
  }
  if (!project)
    return (
      <section className="projects-page">
        <Link className="project-back" to="/projects">
          All projects
        </Link>
        {loadError ? <ErrorNotice message={loadError} /> : <Loading />}
      </section>
    );
  return (
    <section className="projects-page">
      <Link className="project-back" to="/projects">
        All projects
      </Link>
      <header className="projects-heading project-detail-heading">
        <div className="project-identity">
          <span className="project-emblem">
            <ProjectIcon name={project.icon} />
          </span>
          <div>
            <h1>{project.name}</h1>
            {!!project.archived && <p>Archived project</p>}
          </div>
        </div>
        <div className="project-actions">
          {writable && (
            <button className="button primary" disabled={busy} onClick={() => void start()}>
              <Plus />
              New chat
            </button>
          )}
          {project.role !== 'viewer' && (
            <details className="project-menu" name="project-menu">
              <summary className="icon-button" aria-label="Project options" title="Project options">
                <MoreHorizontal />
              </summary>
              <div
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest('button'))
                    event.currentTarget.parentElement?.removeAttribute('open');
                }}
              >
                <button
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      await update(base, { archived: !project.archived });
                      reload();
                      void refresh();
                    })
                  }
                >
                  {project.archived ? 'Restore project' : 'Archive project'}
                </button>
                {owner && (
                  <button
                    onClick={() => {
                      setDialogError('');
                      setDialog({ action: 'deleteProject' });
                    }}
                  >
                    Delete project
                  </button>
                )}
              </div>
            </details>
          )}
        </div>
      </header>
      {project.description && <p className="project-brief">{project.description}</p>}
      <nav className="project-tabs" aria-label="Project sections">
        <button
          aria-pressed={!settings && tab === 'chats'}
          onClick={() => setSearchParams({}, { replace: true })}
        >
          Conversations
        </button>
        <button
          aria-pressed={tab === 'knowledge'}
          onClick={() => setSearchParams({ view: 'knowledge' }, { replace: true })}
        >
          Knowledge <span>{files.length}</span>
        </button>
        {project.role !== 'viewer' && (
          <button aria-pressed={settings} onClick={() => setSettings(true)}>
            Settings
          </button>
        )}
      </nav>
      {(error || loadError) && <ErrorNotice message={error || loadError} />}
      {settings ? (
        <ProjectForm
          project={project}
          close={() => setSettings(false)}
          save={async (values) => {
            setProject(await update(base, values));
            setSettings(false);
            void refresh();
            notify('Project settings saved');
          }}
        />
      ) : tab === 'chats' ? (
        <>
          <div className="project-list-heading">
            <h2>{archived ? 'Archived conversations' : 'Recent conversations'}</h2>
            <button
              className="button subtle"
              aria-pressed={archived}
              onClick={() => {
                setLoadingChats(true);
                setArchived(!archived);
              }}
            >
              <Archive />
              Archive
            </button>
          </div>
          <label className="project-search">
            <Search aria-hidden="true" />
            <input
              aria-label="Search conversations in this project"
              placeholder="Search conversations"
              maxLength={200}
              value={query}
              onChange={(event) => {
                if (query !== event.target.value) {
                  setLoadingChats(true);
                  setQuery(event.target.value);
                }
              }}
            />
          </label>
          <div aria-busy={loadingChats}>
            {loadingChats ? (
              <Loading />
            ) : chats.length ? (
              <ul className="project-rows">
                {chats.map((chat) => (
                  <li key={chat.id}>
                    <Link className="project-row-link" to={'/chat/' + chat.id}>
                      <span className="project-row-icon">
                        {chat.pinned ? (
                          <Pin aria-label="Pinned" />
                        ) : (
                          <MessageSquare aria-hidden="true" />
                        )}
                      </span>
                      <strong>{chat.name}</strong>
                      <time>{stamp(chat.updated_at)}</time>
                    </Link>
                    {writable && (
                      <details className="project-menu" name="project-menu">
                        <summary className="icon-button" aria-label={'Options for ' + chat.name}>
                          <MoreHorizontal />
                        </summary>
                        <div
                          onClick={(event) => {
                            if ((event.target as HTMLElement).closest('button'))
                              event.currentTarget.parentElement?.removeAttribute('open');
                          }}
                        >
                          {!archived && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void act(async () => {
                                  await update('/chats/' + chat.id, { pinned: !chat.pinned });
                                  reload();
                                  void refresh();
                                })
                              }
                            >
                              {chat.pinned ? 'Unpin chat' : 'Pin chat'}
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setDialogError('');
                              setDialog({ action: 'rename', chat });
                            }}
                          >
                            Rename chat
                          </button>
                          {owner && chat.owner_id === user.id && (
                            <button disabled={busy} onClick={() => void openMove(chat)}>
                              Move to project
                            </button>
                          )}
                          <button
                            disabled={busy}
                            onClick={() =>
                              void act(async () => {
                                await update('/chats/' + chat.id, { archived: !chat.archived });
                                reload();
                                void refresh();
                              })
                            }
                          >
                            {chat.archived ? 'Restore chat' : 'Archive chat'}
                          </button>
                          <button
                            onClick={() => {
                              setDialogError('');
                              setDialog({ action: 'delete', chat });
                            }}
                          >
                            Delete chat
                          </button>
                        </div>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="project-empty">
                <MessageSquare aria-hidden="true" />
                <h2>
                  {query.trim()
                    ? 'No matching conversations'
                    : archived
                      ? 'No archived conversations'
                      : 'No conversations yet'}
                </h2>
                {!query.trim() && !archived && (
                  <p>Start a new chat to work with this project’s instructions and knowledge.</p>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        <section aria-labelledby="knowledge-title">
          <div className="project-list-heading">
            <h2 id="knowledge-title">Shared knowledge</h2>
          </div>
          <p className="project-note">
            Runly can read these files from any conversation in this project.
          </p>
          {writable && (
            <form className="knowledge-upload" onSubmit={(event) => void upload(event)}>
              <label className="knowledge-picker">
                <Plus aria-hidden="true" />
                <span>{filename || 'Choose a knowledge file'}</span>
                <input
                  type="file"
                  aria-label="Choose a knowledge file"
                  aria-describedby="knowledge-formats"
                  onChange={(e) => setFilename(e.target.files?.[0]?.name || '')}
                  name="knowledge"
                  required
                  accept={knowledgeExtensions.map((ext) => '.' + ext).join(',')}
                />
              </label>
              <button className="button primary" disabled={busy || !filename}>
                Upload file
              </button>
              <small id="knowledge-formats">
                UTF-8 text, Markdown, CSV, or code. Up to 200 KB per file.
              </small>
            </form>
          )}
          {files.length ? (
            <ul className="project-rows">
              {files.map((file) => (
                <li key={file.name}>
                  <a
                    className="project-row-link"
                    href={
                      '/api' +
                      base +
                      '/knowledge/download?' +
                      new URLSearchParams({ name: file.name })
                    }
                    download
                  >
                    <span className="project-row-icon">
                      <FileText aria-hidden="true" />
                    </span>
                    <span>
                      <strong>{file.name}</strong>
                      <small>{Math.max(1, Math.ceil(file.bytes / 1000))} KB</small>
                    </span>
                    <time>{stamp(file.updated_at)}</time>
                  </a>
                  {writable && (
                    <button
                      className="button subtle"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          await api(base + '/knowledge', {
                            method: 'DELETE',
                            body: JSON.stringify({ name: file.name }),
                          });
                          setFiles((rows) => rows.filter(({ name }) => name !== file.name));
                        })
                      }
                    >
                      Remove<span className="sr-only"> {file.name}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="project-empty">
              <FileText aria-hidden="true" />
              <h2>No knowledge files yet</h2>
            </div>
          )}
        </section>
      )}
      {dialog && (
        <Modal
          title={
            {
              rename: 'Rename chat',
              move: 'Move to project',
              delete: 'Delete chat?',
              deleteProject: 'Delete project?',
            }[dialog.action]
          }
          close={() => setDialog(undefined)}
        >
          <form
            className="project-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void act(async () => {
                if (dialog.action === 'deleteProject') {
                  await api(base, { method: 'DELETE' });
                  navigate('/projects');
                  void refresh();
                  return;
                }
                const url = '/chats/' + dialog.chat.id;
                if (dialog.action === 'rename') await update(url, { name: data.get('name') });
                if (dialog.action === 'delete') await api(url, { method: 'DELETE' });
                if (dialog.action === 'move')
                  await post(url + '/move', { projectId: data.get('destination') });
                setDialog(undefined);
                reload();
                void refresh();
                if (dialog.action === 'move') notify('Conversation moved');
              }, setDialogError);
            }}
          >
            {dialog.action === 'rename' && (
              <label>
                Chat name
                <input
                  name="name"
                  defaultValue={dialog.chat.name}
                  required
                  maxLength={100}
                  autoFocus
                />
              </label>
            )}
            {dialog.action === 'move' &&
              (destinations.length ? (
                <>
                  <label>
                    Destination project
                    <Field label="Destination project" required name="destination" defaultValue="">
                      <option value="" disabled>
                        Choose a project
                      </option>
                      {destinations.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </Field>
                  </label>
                  <p className="project-note">
                    Chat history and past runs move with the conversation. Shared files stay in this
                    project. People with access to the destination can read the moved conversation.
                  </p>
                </>
              ) : (
                <p>Create another project you own to move this conversation.</p>
              ))}
            {dialog.action === 'delete' && (
              <p>“{dialog.chat.name}” and its conversation history will be permanently deleted.</p>
            )}
            {dialog.action === 'deleteProject' && (
              <p>“{project.name},” its conversations, and its files will be permanently deleted.</p>
            )}
            {dialogError && <ErrorNotice message={dialogError} />}
            <div className="modal-actions">
              <button className="button" type="button" onClick={() => setDialog(undefined)}>
                Cancel
              </button>
              <button
                className="button primary"
                disabled={busy || (dialog.action === 'move' && !destinations.length)}
              >
                {
                  {
                    rename: 'Save name',
                    move: 'Move chat',
                    delete: 'Delete chat',
                    deleteProject: 'Delete project',
                  }[dialog.action]
                }
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function ChatSettings() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const { notify, user } = useApp();
  const [chat, setChat] = useState<ProjectChat>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const endpoint = '/chats/' + chatId;
  const back = '/chat/' + chatId;
  useEffect(() => {
    const controller = new AbortController();
    api<ProjectChat>(endpoint, { signal: controller.signal })
      .then(setChat)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [endpoint]);
  async function change(values?: { name: string } | { archived: boolean }) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (values) await update(endpoint, values);
      else await api(endpoint, { method: 'DELETE' });
      notify(values ? 'Conversation updated' : 'Conversation deleted');
      navigate(values && 'name' in values ? back : '/chats', { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="projects-page">
      <Link className="project-back" to={back}>
        Back to conversation
      </Link>
      <header className="projects-heading">
        <h1>Conversation settings</h1>
      </header>
      {error && <ErrorNotice message={error} />}
      {chat ? (
        <div className="project-settings chat-settings">
          <form
            className="project-form"
            onSubmit={(e) => {
              e.preventDefault();
              void change({ name: String(new FormData(e.currentTarget).get('name')) });
            }}
          >
            <label>
              Conversation name
              <input required name="name" maxLength={100} defaultValue={chat.name} />
            </label>
            <div className="modal-actions">
              <Link className="button" to={back}>
                Cancel
              </Link>
              <button className="button primary" disabled={busy}>
                Save changes
              </button>
            </div>
          </form>
          <div className="chat-actions">
            <button
              className="button"
              disabled={busy}
              onClick={() => void change({ archived: !chat.archived })}
            >
              <Archive />
              {chat.archived ? 'Restore conversation' : 'Archive conversation'}
            </button>
            {chat.owner_id === user.id && (
              <button disabled={busy} className="button danger" onClick={() => setConfirm(true)}>
                Delete conversation
              </button>
            )}
          </div>
          {confirm && (
            <Modal title="Delete conversation?" close={() => setConfirm(false)}>
              <p className="dialog-copy">
                This permanently removes “{chat.name}”, its saved files and generation history.
              </p>
              <div className="modal-actions">
                <button className="button" disabled={busy} onClick={() => setConfirm(false)}>
                  Cancel
                </button>
                <button className="button danger" disabled={busy} onClick={() => void change()}>
                  Delete conversation
                </button>
              </div>
            </Modal>
          )}
        </div>
      ) : (
        !error && <Loading />
      )}
    </section>
  );
}

export default function Projects() {
  const { id } = useParams();
  return id ? <ProjectDetail key={id} id={id} /> : <ProjectIndex />;
}
