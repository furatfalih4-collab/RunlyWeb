import { VideoPreview } from '../design/VideoPreview';
import {
  Pencil,
  Copy,
  Cloud,
  HardDrive,
  Upload,
  X,
  Clapperboard,
  ArrowUpRight,
  Download,
  Settings2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  LayoutGrid,
  FolderOpen,
  LayoutTemplate,
  SquarePen,
  ChevronLeft,
  Plus,
  Trash2,
  Heart,
  GitFork,
  Search,
  Check,
  Play,
  Film,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Draft, Footage } from './filmLibrary';
import { type FilmStyle, filmStyle, lengthOf, type Timeline } from '../../shared/edit';
import { templates, type Look } from '../../shared/filmLooks';
import { api, post } from '../api';
import { timecode } from './FilmTimeline';

type Shared = {
  name: string;
  id: string;
  category: string;
  mine: number;
  liked: number;
  likes: number;
  forks: number;
  style: FilmStyle;
};
export function FilmHome({
  drive,
  close,
  drafts,
  files,
  active,
  open,
  forget,
  select,
  busyEditor,
  message,
  uploadFiles,
  add,
  removeAsset,
  saveAs,
  look,
  t,
  leave,
  apply,
  initial,
}: {
  drive: boolean;
  close: () => void;
  drafts: Draft[];
  files: Footage[];
  active: string;
  open: (draft?: Draft) => void;
  forget: (draft: Draft) => Promise<void>;
  select: (tab: string) => void;
  busyEditor: boolean;
  message: string;
  uploadFiles: (f: File[]) => Promise<void>;
  add: (f: Footage) => void;
  removeAsset: (f: Footage) => void;
  saveAs: (d: Draft, n: string, copy: boolean) => Promise<void>;
  look: (name: Look) => void;
  t: Timeline;
  leave: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  apply: (style: FilmStyle) => void;
  initial: string;
}) {
  const tab = initial;
  const [preview, show] = useState<Footage>(),
    [editing, edit] = useState<Draft>(),
    [newName, setName] = useState(''),
    [notice, say] = useState('');
  function go(tab: string) {
    show(undefined);
    query('');
    choose(undefined);
    edit(undefined);
    say('');
    report('');
    select(tab);
  }
  const [search, query] = useState(''),
    [filter, by] = useState('All templates'),
    [rows, set] = useState<Shared[]>([]),
    [error, report] = useState(''),
    [name, title] = useState(''),
    [category, type] = useState('Film'),
    [busy, wait] = useState(false),
    [chosen, choose] = useState<Draft>(),
    [sharing, share] = useState(false);
  const [history, chats] = useState<{ id: string; name: string }[]>([]);
  async function reload() {
    set(await api('/editor/templates'));
  }
  useEffect(() => {
    void reload().catch((e) => report(e.message));
    api('/chats')
      .then((rows) => chats(rows.slice(0, 8)))
      .catch((e) => report(e.message));
  }, []);
  async function task(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    report('');
    try {
      await fn();
      await reload();
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const cuts = drafts.map((d) => (d.id === active ? { ...d, timeline: t } : d));
  const matches = (s: string) => s.toLowerCase().includes(search.trim().toLowerCase());
  const sorted = rows
    .filter(
      (r) =>
        matches(r.name) &&
        (!['16:9', '9:16', 'Motion graphics', 'Talking head'].includes(filter) ||
          r.style.format === filter ||
          r.category === filter),
    )
    .sort((a, b) =>
      filter === 'Most liked'
        ? b.likes - a.likes
        : filter === 'Most forked'
          ? b.forks - a.forks
          : 0,
    );
  const preset = (Object.keys(templates) as Look[]).filter(
    (k) =>
      matches(k) &&
      (filter === 'All templates' ||
        filter === templates[k][0] ||
        filter === (['Travel reel', 'Launch'].includes(k) ? 'Motion graphics' : 'Talking head')),
  );
  return (
    <div className="film-home">
      <aside>
        <button className="studio-back" onClick={close}>
          <ChevronLeft />
          Back to edit
        </button>
        {(
          [
            ['Home', LayoutGrid],
            ['Assets', FolderOpen],
            ['Templates', LayoutTemplate],
          ] as const
        ).map(([label, Icon]) => (
          <button key={label} aria-pressed={tab === label} onClick={() => go(label)}>
            <Icon />
            {label}
          </button>
        ))}
        <Link to="/workspace" onClick={leave}>
          <SquarePen />
          New chat
        </Link>
        <small>History</small>
        {history.map((h) => (
          <Link key={h.id} to={'/chat/' + h.id} onClick={leave}>
            <span>{h.name}</span>
          </Link>
        ))}
        {!history.length && <p>No recent chats</p>}
        <Link className="studio-settings" to="/settings" onClick={leave}>
          <Settings2 />
          Settings
        </Link>
      </aside>
      <main key={tab}>
        <div className="studio-heading">
          <span>
            <Clapperboard />
            Video studio
          </span>
          <small>
            {drive ? <Cloud /> : <HardDrive />}
            {drive ? 'Google Drive' : 'This browser'}
          </small>
        </div>
        <header>
          <h2>
            {tab === 'Home'
              ? 'Recent projects'
              : tab === 'Assets'
                ? 'Asset library'
                : 'Community templates'}
          </h2>
          <label>
            <Search />
            <input
              value={search}
              onChange={(e) => query(e.target.value)}
              placeholder={'Search ' + (tab === 'Home' ? 'projects' : tab.toLowerCase())}
            />
          </label>
          {tab === 'Assets' && (
            <label className="studio-primary">
              <Upload />
              Upload
              <input
                hidden
                disabled={busyEditor}
                type="file"
                accept="video/mp4"
                multiple
                onChange={(e) => {
                  void uploadFiles(Array.from(e.target.files || []));
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </header>
        {error && <p role="alert">{error}</p>}
        {(notice || message) && (
          <p className="studio-message" role="status">
            {notice || message}
          </p>
        )}
        {tab === 'Home' ? (
          <>
            {editing && (
              <form
                className="share-look"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newName.trim())
                    void task(async () => {
                      await saveAs(editing, newName.trim(), false);
                      edit(undefined);
                    });
                }}
              >
                <input
                  autoFocus
                  aria-label="Rename project"
                  maxLength={64}
                  value={newName}
                  onChange={(e) => setName(e.target.value)}
                />
                <button type="button" onClick={() => edit(undefined)}>
                  Cancel
                </button>
                <button className="studio-primary" disabled={busy || !newName.trim()}>
                  Save name
                </button>
              </form>
            )}
            {chosen && (
              <div className="share-look">
                Delete {chosen.name}? Library files will stay here.
                <button onClick={() => choose(undefined)}>Cancel</button>
                <button
                  disabled={busy}
                  onClick={() =>
                    task(async () => {
                      await forget(chosen);
                      choose(undefined);
                    })
                  }
                >
                  Delete
                </button>
              </div>
            )}
            <div className="film-grid">
              <button disabled={busyEditor || busy} className="new-cut" onClick={() => open()}>
                <Plus />
                New project
              </button>
              {cuts
                .filter((d) => matches(d.name))
                .map((d) => {
                  const file = files.find((f) => f.id === d.ids[d.timeline.clips[0]?.source ?? -1]);
                  return (
                    <article key={d.id}>
                      <button disabled={busyEditor || busy} onClick={() => open(d)}>
                        <div className="cover">
                          {file ? (
                            <video src={file.src + '#t=0.1'} preload="metadata" muted playsInline />
                          ) : (
                            <Film />
                          )}
                          <time>{timecode(lengthOf(d.timeline))}</time>
                          <span className="open-cut">
                            <ArrowUpRight />
                            Open edit
                          </span>
                        </div>
                        <strong>{d.name}</strong>
                      </button>
                      <footer>
                        <small>
                          {d.id === active
                            ? 'Current edit'
                            : new Date(d.updated).toLocaleDateString()}
                        </small>
                        <button
                          title="Rename"
                          aria-label={'Rename ' + d.name}
                          onClick={() => {
                            choose(undefined);
                            edit(d);
                            setName(d.name);
                          }}
                        >
                          <Pencil />
                        </button>
                        <button
                          title="Duplicate"
                          disabled={busy || busyEditor}
                          aria-label={'Duplicate ' + d.name}
                          onClick={() => task(() => saveAs(d, d.name.slice(0, 59) + ' copy', true))}
                        >
                          <Copy />
                        </button>
                        {d.id !== active && (
                          <button
                            aria-label={'Delete ' + d.name}
                            onClick={() => {
                              edit(undefined);
                              choose(d);
                            }}
                          >
                            <Trash2 />
                          </button>
                        )}
                      </footer>
                    </article>
                  );
                })}
            </div>
            {search && !cuts.some((d) => matches(d.name)) && <p>No matching projects</p>}
            <div className="studio-shortcuts">
              <button onClick={() => go('Assets')}>
                <FolderOpen />
                <span>
                  Asset library<small>{files.length} of 12 clips</small>
                </span>
                <ArrowUpRight />
              </button>
              <button onClick={() => go('Templates')}>
                <LayoutTemplate />
                <span>
                  Templates
                  <small>
                    {Object.keys(templates).length} presets · {rows.length} shared
                  </small>
                </span>
                <ArrowUpRight />
              </button>
            </div>
          </>
        ) : tab === 'Assets' ? (
          <>
            {preview && (
              <section className="asset-screen">
                <header>
                  <strong>{preview.name}</strong>
                  <button aria-label="Close preview" onClick={() => show(undefined)}>
                    <X />
                  </button>
                </header>
                <VideoPreview src={preview.src} />
              </section>
            )}
            <div
              className="film-grid"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void uploadFiles(Array.from(e.dataTransfer.files));
              }}
            >
              {!files.length && (
                <label className="new-cut">
                  <Upload />
                  Drop or choose MP4 files<small>Up to 63 MB each</small>
                  <input
                    hidden
                    type="file"
                    accept="video/mp4"
                    multiple
                    disabled={busyEditor}
                    onChange={(e) => void uploadFiles(Array.from(e.target.files || []))}
                  />
                </label>
              )}
              {files
                .filter((f) => matches(f.name))
                .map((f) => {
                  const used =
                    t.clips.some((c) => c.source === f.source) ||
                    cuts.some((d) =>
                      d.timeline.clips.some(
                        (c) => c.source === f.source && d.ids[f.source] === f.id,
                      ),
                    );
                  return (
                    <article key={f.id}>
                      <button
                        onClick={(e) => {
                          show(f);
                          e.currentTarget.closest('main')?.scrollTo({ top: 0 });
                        }}
                        aria-label={'Preview ' + f.name}
                      >
                        <div className="cover">
                          <video preload="metadata" muted playsInline src={f.src + '#t=0.1'} />
                          <span className="open-cut">
                            <Play />
                            Preview
                          </span>
                          <time>{timecode(f.frames)}</time>
                        </div>
                        <strong>{f.name}</strong>
                      </button>
                      <footer>
                        <button
                          disabled={busyEditor}
                          onClick={() => {
                            add(f);
                            say('');
                          }}
                        >
                          <Plus />
                          Add to edit
                        </button>
                        <a href={f.src} download={f.name} aria-label={'Download ' + f.name}>
                          <Download />
                        </a>
                        <button
                          disabled={used || busyEditor}
                          title={used ? 'Used in a project' : 'Remove from library'}
                          aria-label={'Remove ' + f.name}
                          onClick={() => {
                            show(undefined);
                            removeAsset(f);
                          }}
                        >
                          <Trash2 />
                        </button>
                      </footer>
                    </article>
                  );
                })}
            </div>
            {!!files.length && !files.some((f) => matches(f.name)) && <p>No matching videos</p>}
          </>
        ) : (
          <>
            <div className="look-filters">
              {[
                'All templates',
                'Most liked',
                'Most forked',
                '16:9',
                '9:16',
                'Motion graphics',
                'Talking head',
              ].map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => by(f)}>
                  {f}
                </button>
              ))}
              <button disabled={!t.clips.length} onClick={() => share(!sharing)}>
                <Plus />
                Share style
              </button>
            </div>
            {sharing && (
              <div className="share-look">
                <p>
                  Share the name, color, framing, caption style and fades with Runly members.
                  Footage, text and voice stay private.
                </p>
                <input
                  placeholder="Template name"
                  maxLength={50}
                  value={name}
                  onChange={(e) => title(e.target.value)}
                />
                {['Film', 'Motion graphics', 'Talking head'].map((c) => (
                  <button key={c} aria-pressed={category === c} onClick={() => type(c)}>
                    {c}
                  </button>
                ))}
                <button
                  disabled={busy || !name.trim()}
                  onClick={() =>
                    task(async () => {
                      await post('/editor/templates', {
                        name,
                        category,
                        style: filmStyle.parse(t),
                      });
                      share(false);
                      query('');
                      by('All templates');
                      title('');
                    })
                  }
                >
                  <Check />
                  Share with members
                </button>
              </div>
            )}
            {!t.clips.length && <p>Add a clip in Assets to try these styles on your video.</p>}
            <div className="film-grid">
              {sorted.map((r) => (
                <article key={r.id}>
                  <button
                    disabled={!t.clips.length || busy}
                    onClick={() =>
                      task(async () => {
                        await post('/editor/templates/' + r.id, { action: 'fork' });
                        apply(r.style);
                        say(r.name + ' applied to current edit');
                      })
                    }
                  >
                    <div className="cover" data-look={r.category}>
                      <Play />
                      {r.name}
                    </div>
                  </button>
                  <footer>
                    <small>
                      {r.style.format} · {r.category}
                    </small>
                    <button
                      aria-label={'Like ' + r.name}
                      aria-pressed={!!r.liked}
                      disabled={busy}
                      onClick={() =>
                        task(async () => {
                          await post('/editor/templates/' + r.id, {
                            action: r.liked ? 'unlike' : 'like',
                          });
                        })
                      }
                    >
                      <Heart />
                      {r.likes}
                    </button>
                    <small>
                      <GitFork />
                      {r.forks}
                    </small>
                    {r.mine === 1 && (
                      <button
                        disabled={busy}
                        aria-label={'Unshare ' + r.name}
                        onClick={() =>
                          task(async () => {
                            await post('/editor/templates/' + r.id, { action: 'remove' });
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    )}
                  </footer>
                </article>
              ))}
              {preset.map((k) => (
                <article key={k}>
                  <button
                    disabled={!t.clips.length}
                    onClick={() => {
                      try {
                        look(k);
                        say(k + ' applied to current edit');
                      } catch (e) {
                        report((e as Error).message);
                      }
                    }}
                  >
                    <div data-look={k} className="cover">
                      {k}
                    </div>
                  </button>
                  <footer>
                    <small>
                      {templates[k][0]} · {t.clips.length ? 'Apply to current edit' : 'Preset'}
                    </small>
                  </footer>
                </article>
              ))}
            </div>
            {!preset.length && !sorted.length && (
              <div className="share-look">
                No templates found.
                <button
                  onClick={() => {
                    query('');
                    by('All templates');
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
