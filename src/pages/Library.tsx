import { isPicture, preparePicture, Thumbnail } from '../design/Picture';
import './canvas.css';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Code2,
  Image,
  Clapperboard,
  FileText,
  Terminal,
  Plus,
  FolderOpen,
  Search,
  SlidersHorizontal,
  Paperclip,
  X,
  Grid2X2,
  List,
  LoaderCircle,
} from 'lucide-react';
import { api, post } from '../api';
import { useApp } from '../App';
import { Empty, ErrorNotice, Select, Loading } from '../components';
import type { Project, ProjectKind } from '../../shared/types';
export const kinds = [
  {
    id: 'app',
    label: 'Build',
    icon: Code2,
    placeholder: 'Describe the app or website you want to build',
  },
  {
    id: 'image',
    label: 'Image',
    icon: Image,
    placeholder: 'Describe the subject, composition, and light',
  },
  {
    id: 'video',
    label: 'Video',
    icon: Clapperboard,
    placeholder: 'Describe the scene, movement, and camera',
  },
  {
    id: 'document',
    label: 'Write',
    icon: FileText,
    placeholder: 'What are you writing, and who is it for?',
  },
  {
    id: 'automation',
    label: 'Automate',
    icon: Terminal,
    placeholder: 'Describe the task you want to automate',
  },
] as const;
export const kindName = (kind: string) =>
  ({
    app: 'App & website',
    image: 'Image',
    video: 'Video',
    document: 'Document',
    automation: 'Automation',
  })[kind] || kind;
export function Home() {
  const [kind, setKind] = useState<ProjectKind>('app');
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('auto');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const navigate = useNavigate();
  const { config } = useApp();
  useEffect(() => {
    api<Project[]>('/projects')
      .then(setProjects)
      .catch((e) => setError(e.message));
  }, []);
  async function create() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const upload = attachment && isPicture(attachment) ? await preparePicture(attachment) : null;
      const p = await post<Project & { chatId: string }>('/projects', {
        name: prompt.trim().split('\n')[0].slice(0, 64),
        kind,
        description: prompt,
      });
      if (upload) await upload(p.id, p.chatId);
      else if (attachment)
        await api('/projects/' + p.id + '/files', {
          method: 'PUT',
          body: JSON.stringify({ path: attachment.name, content: await attachment.text() }),
        });
      navigate('/project/' + p.id, { state: { model } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="home page">
      <div className="home-heading">
        <p className="eyebrow">From first thought to finished work</p>
        <h1>
          Build the app.
          <br />
          <span>Create what goes in it.</span>
        </h1>
        <p className="home-subtitle">
          Code, images, video, and words. A place to make them work together.
        </p>
      </div>
      <section className="composer" aria-label="Create a project">
        <div className="creation-tabs" role="tablist" aria-label="Creation type">
          {kinds.map((k) => (
            <button
              role="tab"
              aria-selected={kind === k.id}
              key={k.id}
              className={kind === k.id ? 'selected' : ''}
              onClick={() => setKind(k.id)}
            >
              <k.icon />
              {k.label}
            </button>
          ))}
        </div>
        <textarea
          aria-label="Project brief"
          maxLength={4000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={kinds.find((k) => k.id === kind)!.placeholder}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void create();
            }
          }}
        />
        {attachment && (
          <div className="attachment">
            {isPicture(attachment) ? <Thumbnail file={attachment} /> : <FileText />}
            {attachment.name}
            <button
              className="icon-button"
              aria-label="Remove attachment"
              onClick={() => setAttachment(null)}
            >
              <X />
            </button>
          </div>
        )}
        <div className="composer-footer">
          <div>
            <label className="icon-button attach-button" title="Attach text or a picture">
              <Paperclip />
              <span className="sr-only">Attach text or a picture</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,.txt,.md,.html,.css,.js,.ts,.json,.csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    if (!isPicture(f) && f.size > 200000) {
                      setError('Text references must be under 200 KB');
                      return;
                    }
                    setAttachment(f);
                    e.target.value = '';
                  }
                }}
              />
            </label>
            <span className="composer-divider" />
            <Select label="Model preference" value={model} onChange={setModel}>
              <option value="auto">Auto select</option>
              <option
                value="quick"
                disabled={!config.models.find((m: any) => m.id === 'quick')?.configured}
              >
                Quick
              </option>
              <option
                value="balanced"
                disabled={!config.models.find((m: any) => m.id === 'balanced')?.configured}
              >
                Balanced
              </option>
              <option
                value="deep"
                disabled={!config.models.find((m: any) => m.id === 'deep')?.configured}
              >
                Deep reasoning
              </option>
            </Select>
          </div>
          <button
            className="button primary"
            disabled={!prompt.trim() || busy}
            onClick={() => void create()}
          >
            {busy ? <LoaderCircle className="spin" /> : <Plus />}Create project
          </button>
        </div>
      </section>
      <div className="composer-note">
        <span>Your brief and files stay with your project</span>
        <span>
          <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to create
        </span>
      </div>
      {error && <ErrorNotice message={error} />}
      <div className="section-heading">
        <div>
          <h2>Start with a working file</h2>
          <p>A few useful foundations. Make them your own.</p>
        </div>
        <Link className="text-button" to="/templates">
          Browse all
        </Link>
      </div>
      <TemplateGallery compact />
      <div className="section-heading recent-heading">
        <h2>
          Recent work <span className="count">{projects.length}</span>
        </h2>
        <Link className="text-button" to="/projects">
          All projects
        </Link>
      </div>
      {projects.length ? (
        <div className="project-list">
          {projects.slice(0, 4).map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <div className="recent-empty">
          <FolderOpen />
          <div>
            <strong>A clean slate</strong>
            <p>Create a project above. Your work will be waiting here.</p>
          </div>
        </div>
      )}
      <footer className="workspace-footer">
        <span>Made with Runly</span>
        <span>Ideas need a place to start.</span>
      </footer>
    </div>
  );
}
export function TemplateGallery({ compact = false }: { compact?: boolean }) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    api<any[]>('/templates')
      .then(setTemplates)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      {error && <ErrorNotice message={error} />}
      <div className={'template-grid' + (compact ? ' compact' : '')}>
        {templates.slice(0, compact ? 3 : 4).map((t) => (
          <button
            className="template"
            key={t.id}
            disabled={!!busy}
            onClick={async () => {
              setBusy(t.id);
              try {
                const p = await post<Project & { chatId: string }>('/projects', {
                  name: t.name,
                  kind: t.kind,
                  templateId: t.id,
                });
                navigate('/chat/' + p.chatId);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy('');
              }
            }}
          >
            <TemplatePreview id={t.id} />
            <div className="template-caption">
              <div>
                <h3>{busy === t.id ? 'Creating project' : t.name}</h3>
                <p>{t.description}</p>
              </div>
              <Plus />
            </div>
          </button>
        ))}
      </div>
    </>
  );
}
function TemplatePreview({ id }: { id: string }) {
  if (id === 'portfolio')
    return (
      <div className="template-preview portfolio-preview" aria-hidden="true">
        <div className="preview-nav">
          <b>form.</b>
          <span>Independent design</span>
        </div>
        <div className="portfolio-title">
          A little less.
          <br />A little better.
        </div>
        <div className="portfolio-blocks">
          <div>Objects with intention</div>
          <div>Room to think</div>
        </div>
      </div>
    );
  if (id === 'dashboard')
    return (
      <div className="template-preview tracker-preview" aria-hidden="true">
        <div className="preview-nav">
          <span>Workspace / Release</span>
          <span>•••</span>
        </div>
        <h4>One task at a time.</h4>
        <div className="mini-board">
          {['To do', 'In progress', 'Done'].map((x, i) => (
            <div key={x}>
              <span>{x}</span>
              <div className="mini-task">
                {['Define the first release', 'Build the core flow', 'Write the brief'][i]}
                <i />
              </div>
              {i === 0 && (
                <div className="mini-task">
                  Test on mobile
                  <i />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  if (id === 'brief')
    return (
      <div className="template-preview brief-preview" aria-hidden="true">
        <div className="paper">
          <span>Project notes</span>
          <h4>The product brief</h4>
          <p>A clear problem. A considered solution.</p>
          <div className="paper-rule" />
          <h5>The first release</h5>
          <div className="paper-line" />
          <div className="paper-line short" />
          <div className="paper-check">□ &nbsp; Define what done looks like</div>
        </div>
      </div>
    );
  return (
    <div className="template-preview code-preview" aria-hidden="true">
      <span>organise.mjs</span>
      <pre>
        <em>import</em>
        {" { readdir } from\n  'node:fs/promises';\n\n"}
        <em>for</em>
        {' (const file of files) {\n  const group = extension(file);\n  preview(file, group);\n}'}
      </pre>
      <small>Dry run by default</small>
    </div>
  );
}
export function ProjectRow({ project: p }: { project: Project }) {
  const Icon = kinds.find((k) => k.id === p.kind)?.icon || FolderOpen;
  return (
    <Link to={'/project/' + p.id} className="project-row">
      <div className="project-icon">
        <Icon />
      </div>
      <div className="project-name">
        <strong>{p.name}</strong>
        <span>{kindName(p.kind)}</span>
      </div>
      <span className="project-date">
        {new Date(p.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
      </span>
      <span className="project-open">Open</span>
    </Link>
  );
}
export function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [archived, setArchived] = useState(false);
  const [view, setView] = useState('list');
  useEffect(() => {
    setLoading(true);
    api<Project[]>('/projects?archived=' + archived)
      .then(setProjects)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [archived]);
  const list = projects.filter(
    (p) =>
      (filter === 'all' || p.kind === filter) &&
      p.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="page">
      <PageHeading
        title="Your projects"
        description="Everything you’re building, writing, and making."
        action={
          <Link className="button primary" to="/workspace">
            <Plus />
            New project
          </Link>
        }
      />
      <div className="library-toolbar">
        <div className="search-field">
          <Search />
          <input
            aria-label="Search projects"
            placeholder="Find a project"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select label="Project type" value={filter} onChange={setFilter}>
          <option value="all">All types</option>
          {kinds.map((k) => (
            <option key={k.id} value={k.id}>
              {kindName(k.id)}
            </option>
          ))}
        </Select>
        <button
          className={'button subtle' + (archived ? ' active' : '')}
          onClick={() => setArchived(!archived)}
        >
          <SlidersHorizontal />
          {archived ? 'Archived' : 'Active'}
        </button>
        <div className="view-toggle">
          <button
            className={'icon-button' + (view === 'list' ? ' active' : '')}
            aria-label="List view"
            onClick={() => setView('list')}
          >
            <List />
          </button>
          <button
            className={'icon-button' + (view === 'grid' ? ' active' : '')}
            aria-label="Grid view"
            onClick={() => setView('grid')}
          >
            <Grid2X2 />
          </button>
        </div>
      </div>
      {error && <ErrorNotice message={error} />}{' '}
      {loading ? (
        <Loading />
      ) : list.length ? (
        <div className={view === 'grid' ? 'projects-grid' : 'project-list'}>
          {list.map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <Empty
          title={
            search
              ? 'No matching projects'
              : archived
                ? 'No archived projects'
                : 'Your first project starts here'
          }
          action={
            !search && !archived ? (
              <Link to="/workspace" className="button">
                Create a project
              </Link>
            ) : undefined
          }
        >
          {search
            ? 'Try a different name or project type.'
            : archived
              ? 'Archived work stays available without filling your active workspace.'
              : 'Start with a brief, or choose a working file from Starting points.'}
        </Empty>
      )}
    </div>
  );
}
export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Templates() {
  return (
    <div className="page">
      <PageHeading
        title="A useful place to start"
        description="Working files you can open, edit, and build on. No generation required."
      />
      <TemplateGallery />
      <div className="template-explainer">
        <Terminal />
        <div>
          <h3>These are actual projects</h3>
          <p>
            Choosing a starting point creates your own copy, with editable source files. Open the
            preview, change the code, or ask Runly to take it further.
          </p>
        </div>
      </div>
    </div>
  );
}
export function Studio() {
  const [type, setType] = useState<'image' | 'video'>('image');
  const limit = type === 'image' ? 4000 : 1000;
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    api<Project[]>('/projects')
      .then((p) => setProjects(p.filter((p) => ['image', 'video'].includes(p.kind))))
      .catch((e) => setError(e.message));
  }, []);
  return (
    <div className="page studio-page">
      <PageHeading
        title="Creative studio"
        description="Start with a prompt, then refine the result in a conversation."
      />
      <Link className="button" to="/editor">
        <Clapperboard />
        Edit an MP4
      </Link>
      <div className="studio-create">
        <div className="studio-landscape" data-kind={type} aria-hidden="true">
          <svg viewBox="0 0 480 340" preserveAspectRatio="xMidYMid slice">
            <circle cx="305" cy="115" r="53" fill="#fff8de" />
            <path
              fill="#b5cfe5"
              d="M0 210 105 161 160 182 260 134 300 151 355 129 480 177V340H0Z"
            />
            <path fill="#759ecd" d="M0 160 Q80 169 167 209T480 158V340H0Z" />
            <path fill="#4a72a9" d="M0 267Q104 245 193 231T480 182V340H0Z" />
            <path fill="#294470" d="M0 210Q80 202 222 270T480 265V340H0Z" />
            <path fill="#152844" d="M0 314 Q85 323 254 294 T480 229V340H0Z" />
          </svg>
          <div className="studio-spec">
            <span>{type === 'image' ? 'Still image' : 'MP4 video'}</span>
            <span>{type === 'image' ? '3 aspect ratios' : 'Video clip'}</span>
          </div>
        </div>
        <div className="studio-form">
          <div className="segmented">
            <button
              aria-pressed={type === 'image'}
              className={type === 'image' ? 'active' : ''}
              onClick={() => setType('image')}
            >
              <Image />
              Image
            </button>
            <button
              aria-pressed={type === 'video'}
              className={type === 'video' ? 'active' : ''}
              onClick={() => setType('video')}
            >
              <Clapperboard />
              Video
            </button>
          </div>
          <label htmlFor="studio-prompt">Creative brief</label>
          <textarea
            id="studio-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={limit}
            aria-describedby="studio-count"
            aria-invalid={prompt.length > limit}
            placeholder={
              type === 'image'
                ? 'A close-up of a ceramic cup, soft window light, a quiet grey background…'
                : 'A slow pan across a desk at first light. Shadows move across an open notebook…'
            }
          />
          <div className="studio-actions">
            <small id="studio-count">
              {prompt.length > limit
                ? 'Shorten by ' + (prompt.length - limit) + ' characters'
                : prompt.length + ' / ' + limit}
            </small>
            <button
              className="button primary"
              disabled={busy || !prompt.trim() || prompt.length > limit}
              onClick={async () => {
                setBusy(true);
                try {
                  const p = await post<Project>('/projects', {
                    name: prompt.slice(0, 64),
                    kind: type,
                    description: prompt,
                  });
                  const c = await post('/chats', { projectId: p.id, kind: type, name: p.name });
                  navigate('/chat/' + c.id, { state: { draft: prompt } });
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Plus />
              {busy ? 'Creating project' : 'Create ' + type + ' project'}
            </button>
          </div>
        </div>
      </div>
      {error && <ErrorNotice message={error} />}
      <div className="section-heading">
        <h2>
          Studio projects <span className="count">{projects.length}</span>
        </h2>
      </div>
      {projects.length ? (
        <div className="project-list">
          {projects.map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <div className="studio-empty">
          <div className="empty-frame">
            <Image />
          </div>
          <div>
            <h3>No studio projects yet</h3>
            <p>Your generated images and videos will be saved inside their projects.</p>
          </div>
        </div>
      )}
    </div>
  );
}
