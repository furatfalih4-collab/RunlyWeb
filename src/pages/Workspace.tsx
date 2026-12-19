import { VideoPreview, VideoActions } from '../design/VideoPreview';
import { isPicture, preparePicture, Picture } from '../design/Picture';
import { VisualComment } from './VisualComment';
import type { VisualTarget } from '../../shared/selection';
import { useStudioSplit } from './StudioSplit';
import './preview.css';
import { detectMode } from '../../shared/intent';
import { Field } from '../design/Field';
import { Choice, modes } from '../design/Choice';
import { FileLibrary, PublishDialog, MoreTools } from './StudioPanels';
import { HistoryMessage, useChatScroll, useDraft } from './ChatHistory';
import { PreviewTools, PreviewTips } from './PreviewTools';
import { Dictation, Prompt, ModelChoice } from '../Composer';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useHistoryMenu } from '../design/HistoryMenu';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import {
  House,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  PanelRight,
  Menu,
  ArrowUp,
  FileText,
  Plus,
  Download,
  Save,
  Square,
  Settings2,
  Pencil,
  Trash2,
  Users,
  X,
  Image as ImageIcon,
  Clapperboard,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { zipSync, strToU8 } from 'fflate';

import { api, post } from '../api';
import { useApp } from '../App';
import { Empty, ErrorNotice, Loading, Modal, Select, Status } from '../components';
import type { Project, ProjectFile, Message, Job, RunEvent } from '../../shared/types';
import { Activity } from './Activity';
const activeStates = ['queued', 'running', 'waiting'];
export function Workspace() {
  const { chatId } = useParams();
  return <Conversation key={chatId} chatId={chatId} />;
}
function Conversation({ chatId }: { chatId?: string }) {
  const [id, setProjectId] = useState('');
  const [chat, setChat] = useState<any>(null);
  const location = useLocation();
  const { config, refresh, notify, user } = useApp();
  const { open, change } = useHistoryMenu();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState('');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [allowExecution, setAllowExecution] = useState(false);
  const [mode, setMode] = useState('agent');
  const [imageSize, setSize] = useState('1K'),
    [imageSource, setSource] = useState('auto'),
    [quality, setQuality] = useState('flash'),
    [duration, setDuration] = useState('5');
  const [ratio, setRatio] = useState('landscape');
  const [reference, setReference] = useState('');
  const [events, setEvents] = useState<RunEvent[]>([]);
  const studio = useRef<HTMLDivElement>(null);
  const [previewPath, setPreviewPath] = useState('');
  const [tab, setTab] = useState('preview');
  const [device, setDevice] = useState('desktop'),
    [previewVersion, setPreviewVersion] = useState(0),
    [panelOpen, setShowPreview] = useState(false);
  const split = useStudioSplit(studio, panelOpen, chatId);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    function page(e: MessageEvent) {
      if (
        !frame.current ||
        e.source !== frame.current.contentWindow ||
        e.origin !== 'null' ||
        e.data?.type !== 'runly:page'
      )
        return;
      if (files.some((file) => file.path === e.data.path && /\.html$/i.test(file.path)))
        setPreviewPath(e.data.path);
    }
    window.addEventListener('message', page);
    return () => window.removeEventListener('message', page);
  }, [files]);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [newFile, setNewFile] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const { end: chatBottom, follow } = useChatScroll(!!project);
  const drafts = useDraft(chatId, notify);
  function writePrompt(value: string) {
    setPrompt(value);
    drafts.schedule(value);
  }
  const currentPath = useRef('');
  useEffect(() => {
    currentPath.current = selected;
  }, [selected]);
  const [model, setModel] = useState(location.state?.model || 'auto');
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const {
        chat: c,
        project: p,
        files: f,
        messages: m,
        jobs: j,
      } = await api<{
        chat: any;
        project: Project;
        files: ProjectFile[];
        messages: Message[];
        jobs: Job[];
      }>('/chats/' + chatId + '/snapshot', { signal });
      setChat(c);
      setProjectId(c.project_id);
      setProject(p);
      setFiles(f);
      setMessages(m);
      setJobs(j);
      return { p, f, m, j, c };
    },
    [chatId],
  );
  useEffect(() => {
    setReference('');
    setProject(null);
    setPreviewPath('');
    setTab('preview');
    setEvents([]);
    setSelected('');
    setDraft('');
    setError(location.state?.startError || '');
    const initial = new AbortController();
    load(initial.signal)
      .then(({ f, c, j }) => {
        const building =
          location.state?.startMode === 'agent' ||
          j[0]?.kind === 'agent' ||
          (!j.length && f.some((file) => /\.html$/i.test(file.path)));
        setMode(
          location.state?.startMode === 'auto' || (!j.length && !f.length)
            ? 'auto'
            : building
              ? 'agent'
              : 'chat',
        );
        setShowPreview(
          j.some((job) => activeStates.includes(job.status))
            ? j.some((job) => job.kind === 'agent') && matchMedia('(min-width:1014px)').matches
            : (f.some((file) => !/\.(png|jpe?g|webp)$/i.test(file.path)) &&
                matchMedia('(min-width:761px)').matches) ||
                ['image', 'video'].includes(c.kind),
        );
        setPrompt(c.draft || location.state?.draft || '');
        if (f.length) {
          setSelected(f[0].path);
          setDraft(f[0].content);
        }
      })
      .catch((e) => {
        if (!initial.signal.aborted) setError(e.message);
      });
    return () => initial.abort();
  }, [load]);

  // Update metadata without remounting the editor or replacing a draft in progress.
  useEffect(() => {
    if (!change) return;
    const { item, deleted } = change;
    if ('project_id' in item) {
      if (item.id !== chatId || deleted) return;
      setChat((current: typeof chat) => ({ ...current, ...item }));
      if (item.project_id !== id) {
        const controller = new AbortController();
        api<Project>('/projects/' + item.project_id, { signal: controller.signal })
          .then((p) => {
            setProjectId(p.id);
            setProject(p);
          })
          .catch((e) => {
            if (!controller.signal.aborted) setError(e.message);
          });
        return () => controller.abort();
      }
    } else if (item.id === id) {
      if (deleted) navigate('/workspace', { replace: true });
      else setProject(item);
    }
  }, [change, chatId, id, navigate]);

  const active = jobs.find((j) => activeStates.includes(j.status));
  const [liveText, setLiveText] = useState('');
  useEffect(() => {
    if (!active) return;
    setEvents([]);
    let lastId = -1;
    let reading = true;
    let fileTimer: ReturnType<typeof setTimeout> | undefined;
    let filesRequest = 0;
    let buffer = '',
      frame = 0;
    setLiveText('');
    const source = new EventSource('/api/jobs/' + active.id + '/events');
    source.onmessage = (event) => {
      if (!reading) return;
      setError('');
      const data = JSON.parse(event.data) as RunEvent;
      if (data.id <= lastId) return;
      lastId = data.id;
      if (data.type === 'delta') {
        buffer += JSON.parse(data.payload).text;
        if (!frame)
          frame = requestAnimationFrame(() => {
            frame = 0;
            setLiveText(buffer);
          });
        return;
      }
      if (data.type === 'file') {
        clearTimeout(fileTimer);
        const sequence = ++filesRequest;
        fileTimer = setTimeout(() => {
          void api<ProjectFile[]>('/chats/' + chatId + '/files')
            .then((f) => {
              if (reading && sequence === filesRequest) setFiles(f);
            })
            .catch(() => {});
        }, 100);
      }
      setEvents((old) => [...old, data]);
    };
    source.addEventListener('end', () => {
      reading = false;
      clearTimeout(fileTimer);
      source.close();
      void load()
        .then(({ f }) => {
          const file = f.find((x) => x.path === currentPath.current) || f[0];
          setSelected(file?.path || '');
          setDraft(file?.content || '');
        })
        .catch((e) => setError(e.message));
      void refresh().catch((e) => setError(e.message));
    });
    source.onerror = () => {
      setError('Connection interrupted. Reconnecting to the active workflow…');
    };
    return () => {
      reading = false;
      clearTimeout(fileTimer);
      cancelAnimationFrame(frame);
      source.close();
    };
  }, [active?.id, load, refresh]);

  const mediaKind = ['image', 'video'].includes(chat?.kind)
    ? chat.kind
    : chat?.is_workspace
      ? project?.kind
      : undefined;
  const media = mediaKind === 'image' || mediaKind === 'video';
  const hasOutput = files.length > 0 || media || active?.kind === 'agent' || jobs.length > 0;
  const showPreview = hasOutput && panelOpen;
  const step = events.findLast((e) => e.type === 'step');
  const successful = jobs.filter(
    (j) => j.status === 'completed' && ['image', 'video'].includes(j.kind),
  );
  const textFiles = files.filter((f) => !/\.(png|jpe?g|webp)$/i.test(f.path));
  const legacyPictures = files.filter(
    (f) => !textFiles.includes(f) && !successful.some((j) => j.prompt === 'Reference: ' + f.path),
  );
  const writable = project?.role !== 'viewer' && !project?.archived && !chat?.archived;
  const dirty = !!selected && files.find((f) => f.path === selected)?.content !== draft;
  async function submit(comment?: { note: string; target: VisualTarget }) {
    if (!writable || !(comment?.note || prompt).trim() || busy || active) {
      if (comment) throw new Error('Finish the current run before requesting edits.');
      return;
    }
    if (dirty) {
      if (comment) throw new Error('Save your file before requesting edits.');
      setError('Save your file before sending another message.');
      setTab('code');
      setShowPreview(true);
      return;
    }
    follow.current = true;
    setBusy(true);
    setError('');
    try {
      await drafts.flush();
      const kind = comment
        ? 'agent'
        : media
          ? mediaKind
          : mode === 'auto'
            ? detectMode(prompt, files.length > 0)
            : mode;
      await post('/chats/' + chatId + '/jobs', {
        kind,
        prompt: comment?.note || prompt,
        config: comment
          ? { model, target: comment.target, allowExecution: false }
          : {
              model,
              allowExecution: mode === 'agent' && allowExecution,
              ratio,
              imageSize,
              imageSource,
              videoQuality: reference && quality === 'flash' ? '720p' : quality,
              duration: Number(duration),
              ...(reference &&
              (kind === 'image' || kind === 'video') &&
              !(kind === 'image' && imageSource === 'higgsfield')
                ? { referenceJobId: reference }
                : {}),
            },
      });
      if (kind === 'agent') {
        setTab('preview');
        if (!comment) setShowPreview((studio.current?.clientWidth ?? 0) > 760);
      }
      if (!comment) setPrompt('');
      else notify('Editing the selected element');

      await load().catch((e) => setError(e.message));
      void refresh().catch((e) => setError(e.message));
    } catch (e) {
      if (comment) throw e;
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!selected) return;
    setSaving(true);
    try {
      await api('/chats/' + chatId + '/files', {
        method: 'PUT',
        body: JSON.stringify({ path: selected, content: draft }),
      });
      setFiles(await api('/chats/' + chatId + '/files'));
      setError('');
      notify('File saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  function chooseFile(file: ProjectFile) {
    if (file.path === selected) return true;
    if (dirty && !window.confirm('Discard unsaved edits to this file?')) return;
    setSelected(file.path);
    setDraft(file.content);
    return true;
  }
  function download() {
    const zip = zipSync(Object.fromEntries(files.map((f) => [f.path, strToU8(f.content)])));
    const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = (project?.name.replace(/[^a-z0-9-]/gi, '-') || 'project') + '.zip';
    a.click();
    URL.revokeObjectURL(url);
  }
  if (!project)
    return error ? (
      <div className="page">
        <ErrorNotice message={error} />
        <Link to="/projects">Back to projects</Link>
      </div>
    ) : (
      <Loading />
    );
  const menuChat = { ...chat, project_role: project.role };
  const pages = files.filter((f) => /\.html$/i.test(f.path));
  const htmlFile =
    pages.find((f) => f.path === previewPath) ??
    pages.find((f) => f.path === 'index.html') ??
    pages[0];
  const canPreview = !!htmlFile || files.some((f) => f.path.endsWith('.md'));
  const previewUrl =
    '/api/chats/' + chatId + '/preview?path=' + encodeURIComponent(htmlFile?.path || '');
  // The sandbox has an opaque origin and blocks outbound traffic; user code never inherits app cookies.
  return (
    <div
      ref={studio}
      data-expanded={showPreview && split.wide}
      style={
        {
          '--chat-size': split.custom ? split.ratio + '%' : 'max(382px, 34%)',
        } as React.CSSProperties
      }
      className={
        'workspace' +
        (!showPreview ? ' chat-focused' : '') +
        (!chat?.is_workspace ? ' project-chat' : '')
      }
    >
      <header className="project-header">
        <div className="conversation-toolbar">
          <Link to="/workspace" className="studio-home-link">
            <House />
            Home
          </Link>
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => window.dispatchEvent(new Event('runly:nav'))}
          >
            <Menu />
          </button>
          <Link
            className="phone-close mobile-only"
            aria-label="Close conversation"
            to={chat?.is_workspace ? '/chats' : '/project/' + id}
          >
            <X />
          </Link>
          <div className="conversation-title" onContextMenu={(e) => open(e, menuChat)}>
            <h1>{chat?.name || project.name}</h1>
          </div>
          <details className="workspace-menu">
            <summary
              className="icon-button"
              onContextMenu={(e) => open(e, menuChat)}
              aria-label="Conversation options"
              title="Conversation options"
            >
              <span className="mobile-only mobile-chat-title">
                <strong>{chat?.name || project.name}</strong>
              </span>
              <ChevronDown />
            </summary>
            <div>
              {!chat?.is_workspace && <Link to={'/project/' + id}>Open project</Link>}{' '}
              {jobs.length > 0 && !media && (
                <button
                  className="mobile-only"
                  onClick={() => {
                    setTab('runs');
                    setShowPreview(true);
                  }}
                >
                  <History />
                  Run history
                </button>
              )}
              <button onClick={() => setSharing(true)}>
                <Users />
                Share project
              </button>
              {files.length > 0 && (
                <>
                  {!media && (
                    <button onClick={() => setPublishing(true)}>
                      <FileText />
                      Publish to project
                    </button>
                  )}
                  <button onClick={download}>
                    <Download />
                    Export source files
                  </button>
                </>
              )}
              {!chat?.is_workspace && (
                <Link to={'/project/' + id + '?view=knowledge'}>
                  <FileText />
                  Project knowledge
                </Link>
              )}
              {!chat.is_workspace && project.role !== 'viewer' && (
                <Link
                  to={'/project/' + id + '?view=settings'}
                  onClick={(event) => {
                    if (dirty && !window.confirm('Discard unsaved edits to this file?'))
                      event.preventDefault();
                  }}
                >
                  <Settings2 />
                  Project settings
                </Link>
              )}
              {project.role !== 'viewer' && (
                <>
                  <button onClick={(e) => open(e, menuChat, 'rename')}>
                    <Pencil />
                    Rename chat
                  </button>
                  {(project.role === 'owner' || chat.owner_id === user.id) && (
                    <button className="delete-chat" onClick={(e) => open(e, menuChat, 'delete')}>
                      <Trash2 />
                      Delete chat
                    </button>
                  )}
                </>
              )}
            </div>
          </details>
          <div className="conversation-toolbar-actions">
            {jobs.length > 0 && !media && (
              <button
                className="icon-button"
                title="Run history"
                aria-label="Run history"
                onClick={() => {
                  setTab('runs');
                  setShowPreview(true);
                }}
              >
                <History />
              </button>
            )}
            {hasOutput && (
              <button
                className="icon-button"
                aria-label={showPreview ? 'Hide workspace panel' : 'Show workspace panel'}
                title={showPreview ? 'Hide workspace panel' : 'Show workspace panel'}
                onClick={() => {
                  if (!showPreview && tab === 'runs' && files.length) setTab('preview');
                  setShowPreview(!showPreview);
                }}
              >
                <PanelRight />
                {showPreview ? (
                  <ChevronLeft className="mobile-only" />
                ) : (
                  <ChevronRight className="mobile-only" />
                )}
                <span>{showPreview ? 'Chat' : 'Preview'}</span>
              </button>
            )}
          </div>
        </div>
        {showPreview && (
          <PreviewTools
            expanded={split.wide}
            expand={split.toggle}
            tab={tab}
            change={(next) => {
              if (next === 'code' && htmlFile && tab === 'preview' && !dirty) chooseFile(htmlFile);
              setTab(next);
            }}
            page={htmlFile?.path}
            pages={pages.map((f) => f.path)}
            navigate={setPreviewPath}
            url={previewUrl}
            device={device}
            resize={setDevice}
            refresh={() => setPreviewVersion((v) => v + 1)}
            invite={() => setSharing(true)}
            publish={() => setPublishing(true)}
            media={media}
          />
        )}
      </header>
      <div
        className={
          'workbench' +
          (media ? ' media-workbench' : '') +
          (!showPreview ? ' conversation-only' : '')
        }
      >
        <section
          className={
            !messages.length && !jobs.length && !media && !files.length
              ? 'conversation awaiting-prompt'
              : 'conversation'
          }
        >
          <div className="conversation-scroll">
            {!messages.length && !media && !files.length && (
              <div className="project-intro">
                <h2>{mode === 'agent' ? 'What should we build?' : 'What are we working on?'}</h2>
              </div>
            )}
            {media && (
              <div className="project-intro media-intro">
                <h2>{mediaKind === 'image' ? 'Find the right frame.' : 'Direct your scene.'}</h2>
                <p>
                  {mediaKind === 'image'
                    ? 'Write a specific direction. Completed images can be used as references for edits and further generations.'
                    : 'Describe what moves, what stays still, and how the camera sees it. Video runs continue in the background.'}
                </p>
                <label className="field-label">
                  Aspect ratio
                  <Select label="Aspect ratio" value={ratio} onChange={setRatio}>
                    <option value="landscape">Landscape</option>
                    <option value="portrait">Portrait</option>
                    {mediaKind === 'image' && <option value="square">Square</option>}
                  </Select>
                </label>
                {mediaKind === 'image' && config.higgsfield && (
                  <label className="field-label">
                    Image service
                    <Select label="Image service" value={imageSource} onChange={setSource}>
                      <option value="auto">{config.banana ? 'Nano Banana 2.1' : 'Runly'}</option>
                      <option value="higgsfield">Soul Standard · your account</option>
                    </Select>
                  </label>
                )}
                {mediaKind === 'image' && config.banana && imageSource === 'auto' && (
                  <label className="field-label">
                    Image size
                    <Select label="Image size" value={imageSize} onChange={setSize}>
                      {['1K', '2K', '4K'].map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </Select>
                  </label>
                )}
                {mediaKind === 'video' && config.kling && (
                  <>
                    <label className="field-label">
                      Kling 4.0
                      <Select
                        label="Kling quality"
                        value={reference && quality === 'flash' ? '720p' : quality}
                        onChange={setQuality}
                      >
                        {!reference && <option value="flash">Flash · 720p</option>}
                        <option value="720p">Standard · 720p</option>
                        <option value="1080p">Standard · 1080p</option>
                        <option value="4k">Standard · 4K</option>
                      </Select>
                    </label>
                    <label className="field-label">
                      Duration
                      <Select label="Duration" value={duration} onChange={setDuration}>
                        {['3', '5', '10'].map((t) => (
                          <option key={t} value={t}>
                            {t} seconds
                          </option>
                        ))}
                      </Select>
                    </label>
                  </>
                )}
                {mediaKind === 'image' && imageSource === 'higgsfield' ? (
                  <p>720p · Charged to your personal Higgsfield account. Text prompts only.</p>
                ) : (
                  <>
                    <label className="field-label">
                      Reference image
                      <Select label="Reference image" value={reference} onChange={setReference}>
                        <option value="">No reference</option>
                        {successful
                          .filter((j) => j.kind === 'image')
                          .map((j, i) => (
                            <option key={j.id} value={j.id}>
                              Image {successful.length - i}
                            </option>
                          ))}
                      </Select>
                    </label>
                    <label className="button small upload-reference">
                      Upload a reference
                      <input
                        type="file"
                        accept="image/png"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 2000000) {
                            setError('Choose a PNG image smaller than 2 MB');
                            return;
                          }
                          try {
                            const bytes = new Uint8Array(await file.arrayBuffer());
                            let binary = '';
                            for (const byte of bytes) binary += String.fromCharCode(byte);
                            const result = await post('/projects/' + id + '/reference', {
                              chatId,
                              name: file.name,
                              base64: btoa(binary),
                            });
                            await load();
                            setReference(result.id);
                            notify('Reference image uploaded');
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      />
                    </label>
                    <p className="field-note">
                      {reference
                        ? 'The selected image will guide this generation.'
                        : 'Generate an image in this project to use it as a reference.'}
                    </p>
                  </>
                )}
              </div>
            )}
            {messages.map((m) => (
              <HistoryMessage key={m.id} item={m} />
            ))}
            {active && (
              <article className="message assistant">
                {liveText && <div className="markdown live-answer">{liveText}</div>}
                {!media && (
                  <button
                    className="stream-stage"
                    title="Inspect this run"
                    onClick={() => {
                      setTab('runs');
                      setShowPreview(true);
                    }}
                  >
                    {step
                      ? JSON.parse(step.payload).label
                      : active.status === 'queued'
                        ? 'Queued'
                        : active.status === 'waiting'
                          ? 'Waiting for the result'
                          : 'Running'}
                  </button>
                )}
              </article>
            )}
            {!active && jobs[0]?.status === 'failed' && (
              <ErrorNotice message={jobs[0].error || 'The last run could not finish'} />
            )}
            {!media &&
              legacyPictures.map((file) => {
                const valid = /^data:image\/(png|webp|jpeg);base64,[a-z0-9+/]+=*$/i.test(
                  file.content,
                );
                return valid ? (
                  <figure className="inline-output" key={file.path}>
                    <Picture src={file.content} alt={file.path} />
                  </figure>
                ) : (
                  <p className="field-note" key={file.path}>
                    The old uploader saved {file.path} as text. Attach the original picture again
                    with + to see it here.
                  </p>
                );
              })}
            {!active && !media && textFiles.length > 0 && (
              <div className="build-result">
                <button
                  className="build-name"
                  onClick={() => {
                    setTab('files');
                    setShowPreview(true);
                  }}
                >
                  <FileText />
                  <strong>{htmlFile?.path || textFiles[0].path}</strong>
                  <span>
                    {textFiles.length} {textFiles.length === 1 ? 'file' : 'files'}
                  </span>
                </button>
                <div>
                  <button
                    onClick={() => {
                      setTab(jobs.length ? 'runs' : 'files');
                      setShowPreview(true);
                    }}
                  >
                    Details
                  </button>
                  <button
                    disabled={showPreview && (canPreview ? tab === 'preview' : tab === 'files')}
                    onClick={() => {
                      setTab(canPreview ? 'preview' : 'files');
                      setShowPreview(true);
                    }}
                  >
                    {!canPreview
                      ? 'View files'
                      : showPreview && tab === 'preview'
                        ? 'Previewing'
                        : 'Show preview'}
                  </button>
                </div>
              </div>
            )}
            {!media &&
              successful.map((j) => (
                <figure className="inline-output" key={j.id}>
                  {j.kind === 'image' ? (
                    <>
                      <Picture src={'/api/media/' + j.id} alt={j.prompt} />
                      <figcaption className="video-links">
                        <a href={'/api/media/' + j.id} download>
                          <Download />
                          Download image
                        </a>
                      </figcaption>
                    </>
                  ) : (
                    <>
                      <VideoPreview src={'/api/media/' + j.id} />
                      <VideoActions id={j.id} />
                    </>
                  )}
                </figure>
              ))}
            {media && jobs.length > 0 && <Activity key={chatId} jobs={jobs} liveEvents={events} />}
            <div ref={chatBottom} />
          </div>
          <div className="run-composer" data-empty={!prompt.trim() && !active}>
            {error && <ErrorNotice message={error} />}
            <Prompt
              aria-label="Message Runly"
              placeholder={
                media
                  ? 'Describe the scene'
                  : messages.length || files.length
                    ? 'Send follow-up…'
                    : 'Message Runly'
              }
              value={prompt}
              maxLength={mediaKind === 'video' || mode === 'video' ? 1000 : 16000}
              onChange={(e) => writePrompt(e.target.value)}
              readOnly={busy}
              disabled={!writable}
              onKeyDown={(e) => {
                if (!e.nativeEvent.isComposing && !e.shiftKey && e.key === 'Enter') {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            <div className="run-controls">
              <div>
                <label
                  className="text-attachment icon-button"
                  title="Attach a picture or text file"
                >
                  <Plus />
                  <input
                    type="file"
                    disabled={!writable || !!active}
                    aria-label="Attach project text file or picture"
                    accept="image/png,image/jpeg,image/webp,.txt,.md,.csv,.json,.html,.css,.js,.ts,.tsx,.jsx,.py,.sql"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        if (isPicture(f)) {
                          const upload = await preparePicture(f);
                          const image = await upload(id, chatId);
                          await load();
                          setReference(image.id);
                          notify('Picture added to conversation');
                          return;
                        }
                        if (f.size > 200000) throw new Error('Choose a text file under 200 KB');
                        if (files.some((file) => file.path === f.name))
                          throw new Error(
                            'A file with that name already exists. Rename the attachment or edit it in Files.',
                          );
                        await api('/chats/' + chatId + '/files', {
                          method: 'PUT',
                          body: JSON.stringify({ path: f.name, content: await f.text() }),
                        });
                        const { f: updated } = await load();
                        if (!selected) {
                          setSelected(f.name);
                          setDraft(updated.find((file) => file.path === f.name)?.content || '');
                        }
                        notify('File attached to this conversation');
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  />
                </label>
                {!media && (
                  <>
                    <Choice label="Run mode" value={mode} options={modes} change={setMode} />
                    {config.models.length > 1 && ['agent', 'chat'].includes(mode) && (
                      <ModelChoice value={model} change={setModel} />
                    )}
                  </>
                )}
                <Dictation
                  disabled={busy || !!active || !writable}
                  append={(s) =>
                    writePrompt(
                      [prompt, s]
                        .filter(Boolean)
                        .join(' ')
                        .slice(0, mediaKind === 'video' ? 1000 : 16000),
                    )
                  }
                />
              </div>
              {active ? (
                <button
                  className="composer-send"
                  aria-label="Stop response"
                  title="Stop response"
                  disabled={mediaKind === 'video'}
                  onClick={async () => {
                    try {
                      await post('/jobs/' + active.id + '/cancel');
                      await load();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  <Square fill="currentColor" />
                </button>
              ) : (
                <button
                  className="composer-send"
                  disabled={!writable || busy || !prompt.trim()}
                  onClick={() => void submit()}
                >
                  {busy ? <span className="loading-stroke" /> : <ArrowUp />}
                  <span className="sr-only">{media ? 'Generate' : 'Send message'}</span>
                </button>
              )}
            </div>
            {!media && mode === 'agent' && config.executionAvailable && (
              <label className="execution-permission">
                <input
                  type="checkbox"
                  checked={allowExecution}
                  onChange={(e) => setAllowExecution(e.target.checked)}
                />
                Allow commands in an isolated sandbox
              </label>
            )}
          </div>
        </section>
        {showPreview && split.handle}
        {showPreview && (
          <section className="artifact-panel">
            {media ? (
              <div className="generation-gallery">
                {successful.length ? (
                  successful.map((j) => (
                    <article className="generation" key={j.id}>
                      {j.kind === 'video' ? (
                        <>
                          <VideoPreview src={'/api/media/' + j.id} />
                          <VideoActions id={j.id} download={false} />
                        </>
                      ) : (
                        <img src={'/api/media/' + j.id} alt={j.prompt} />
                      )}
                      <div>
                        <p>{j.prompt}</p>
                        <div>
                          <span>{new Date(j.created_at).toLocaleString()}</span>
                          <a
                            className="text-button"
                            href={'/api/media/' + j.id}
                            download={
                              'runly-' + j.id + '.' + JSON.parse(j.result || '{}').extension
                            }
                          >
                            <Download />
                            Download
                          </a>
                        </div>
                        {j.kind === 'image' && (
                          <div className="generation-actions">
                            <button
                              className="text-button"
                              onClick={() => {
                                setReference(j.id);
                                setPrompt('');
                                notify('Image selected as reference');
                              }}
                            >
                              Use as reference
                            </button>
                            <button
                              className="text-button"
                              onClick={async () => {
                                try {
                                  const prompt = window.prompt(
                                    'Describe the motion for this image',
                                  );
                                  if (!prompt) return;
                                  await post('/chats/' + chatId + '/jobs', {
                                    kind: 'video',
                                    prompt,
                                    config: { ratio, imageSize, referenceJobId: j.id, chatId },
                                  });
                                  await load();
                                } catch (e) {
                                  setError((e as Error).message);
                                }
                              }}
                            >
                              Animate image
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="media-placeholder">
                    {mediaKind === 'video' ? <Clapperboard /> : <ImageIcon />}
                    <h3>
                      {active ? 'Your generation is in progress' : 'The first result belongs here'}
                    </h3>
                    <p>
                      {active
                        ? 'You can leave this project and come back when it’s ready.'
                        : 'Add your direction, then generate. Each result stays saved with its prompt.'}
                    </p>
                    {active && <Status status={active.status} />}
                  </div>
                )}
                {jobs
                  .filter((j) => j.status === 'failed')
                  .map((j) => (
                    <div className="failed-generation" key={j.id}>
                      <Status status="failed" />
                      <p>{j.prompt}</p>
                      <small>{j.error}</small>
                      <button className="text-button" onClick={() => setPrompt(j.prompt)}>
                        Use this prompt again
                      </button>
                    </div>
                  ))}
              </div>
            ) : null}
            {!media && (
              <div hidden={tab !== 'preview'} className={'preview-panel device-' + device}>
                {htmlFile ? (
                  <>
                    <iframe
                      key={
                        previewUrl +
                        '#' +
                        Math.max(...files.map((f) => f.updated_at)) +
                        '-' +
                        previewVersion
                      }
                      ref={frame}
                      title="Project preview"
                      onLoad={(e) => (e.currentTarget.dataset.loaded = 'yes')}
                      sandbox="allow-scripts allow-forms"
                      src={previewUrl + '&inspect=1&v=' + htmlFile.updated_at}
                    />
                    {tab === 'preview' && writable && (
                      <VisualComment
                        key={JSON.stringify([
                          previewUrl,
                          previewVersion,
                          Math.max(...files.map((f) => f.updated_at)),
                        ])}
                        file={htmlFile}
                        frame={frame}
                        busy={busy || !!active}
                        send={(note, target) => submit({ note, target })}
                      />
                    )}
                  </>
                ) : files.some((f) => f.path.endsWith('.md')) ? (
                  <div className="document-preview markdown">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {files.find((f) => f.path.endsWith('.md'))!.content}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <PreviewTips building={!!active} />
                )}
              </div>
            )}
            {media || tab === 'preview' ? null : tab === 'files' ? (
              <FileLibrary
                chatId={chatId!}
                files={files}
                create={writable && !active && !dirty ? () => setNewFile(true) : undefined}
                download={download}
                open={(file) => {
                  if (chooseFile(file)) setTab('code');
                }}
              />
            ) : tab === 'more' ? (
              <MoreTools
                chatId={chatId!}
                page={htmlFile?.path}
                owner={project.role === 'owner'}
                blocked={!!active || dirty || !writable}
                runs={() => setTab('runs')}
                close={() => setTab('preview')}
              />
            ) : tab === 'code' ? (
              <div className="file-workspace source-only">
                <div className="file-editor">
                  {selected ? (
                    <>
                      <div className="editor-toolbar">
                        <Choice
                          label="Source file"
                          value={selected}
                          options={files.map((f) => [f.path, f.path])}
                          change={(path) => chooseFile(files.find((f) => f.path === path)!)}
                        />
                        {dirty && <small>Unsaved</small>}
                        <button
                          className="button small"
                          disabled={!writable || !dirty || saving || !!active}
                          onClick={() => void save()}
                        >
                          <Save />
                          {saving ? 'Saving' : 'Save'}
                        </button>
                      </div>
                      <textarea
                        className="code-editor"
                        aria-label={'Edit ' + selected}
                        spellCheck={false}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        readOnly={!writable || !!active}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                            e.preventDefault();
                            if (!active) void save();
                          }
                        }}
                      />
                    </>
                  ) : (
                    <Empty
                      title="A place for the source"
                      action={
                        writable &&
                        !active && (
                          <button className="button" onClick={() => setNewFile(true)}>
                            <Plus />
                            New file
                          </button>
                        )
                      }
                    >
                      Add a file yourself, or ask Runly to create one.
                    </Empty>
                  )}
                </div>
              </div>
            ) : (
              <div className="run-history">
                {jobs.length ? (
                  <Activity jobs={jobs} liveEvents={events} expanded />
                ) : (
                  <Empty title="No runs yet">
                    Send a message to see the steps Runly takes in this conversation.
                  </Empty>
                )}
              </div>
            )}
          </section>
        )}
      </div>
      {publishing && (
        <PublishDialog
          chatId={chatId!}
          page={htmlFile?.path}
          owner={project.role === 'owner'}
          blocked={!!active || dirty || !writable}
          close={() => setPublishing(false)}
        />
      )}
      {newFile && (
        <Modal title="New project file" close={() => setNewFile(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const path = String(new FormData(e.currentTarget).get('path'));
              try {
                if (files.some((f) => f.path === path)) throw new Error('This file already exists');
                await api('/chats/' + chatId + '/files', {
                  method: 'PUT',
                  body: JSON.stringify({ path, content: '' }),
                });
                await load();
                setSelected(path);
                setDraft('');
                setTab('code');
                setNewFile(false);
              } catch (e) {
                notify((e as Error).message);
              }
            }}
          >
            <label>
              File path
              <input autoFocus name="path" placeholder="index.html" required maxLength={200} />
            </label>
            <p className="field-note">Use a relative path, such as src/app.ts</p>
            <div className="modal-actions">
              <button type="button" className="button" onClick={() => setNewFile(false)}>
                Cancel
              </button>
              <button className="button primary">Create file</button>
            </div>
          </form>
        </Modal>
      )}
      {sharing && (
        <ShareDialog id={id!} owner={project.role === 'owner'} close={() => setSharing(false)} />
      )}
    </div>
  );
}
function ShareDialog({ id, owner, close }: { id: string; owner: boolean; close: () => void }) {
  const [members, setMembers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(() => api<any[]>('/projects/' + id + '/members').then(setMembers), [id]);
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [load]);
  return (
    <Modal title="Project access" close={close}>
      <p className="dialog-copy">
        Members need beta access. Viewers can read every chat and file in this project. Editors can
        also change files and start runs under their own plan.
      </p>
      {owner && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            try {
              await post('/projects/' + id + '/members', Object.fromEntries(new FormData(form)));
              await load();
              form.reset();
              setError('');
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <label>
            Email
            <input name="email" type="email" required placeholder="name@company.com" />
          </label>
          <label>
            Access
            <Field label="Access" name="role">
              <option value="viewer">Can view</option>
              <option value="editor">Can edit</option>
            </Field>
          </label>
          <button className="button primary">Add to project</button>
        </form>
      )}
      {error && <ErrorNotice message={error} />}
      <div className="member-list">
        {members.length ? (
          members.map((m) => (
            <div key={m.id}>
              <span>
                {m.name}
                <small>{m.email}</small>
              </span>
              <span>{m.role}</span>
              {owner && (
                <button
                  className="icon-button"
                  aria-label={'Remove ' + m.name}
                  onClick={async () => {
                    await api('/projects/' + id + '/members/' + m.id, { method: 'DELETE' });
                    await load();
                  }}
                >
                  <X />
                </button>
              )}
            </div>
          ))
        ) : (
          <p>Only the owner has access</p>
        )}
      </div>
    </Modal>
  );
}
