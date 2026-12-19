import { Objects, Narration, Extras, getBlob } from './FilmExtras';
import { FilmHome } from './FilmHome';
import { polygon, shapes, colors, type Shape } from '../../shared/objects';
import {
  LoaderCircle,
  CheckCircle2,
  Mic,
  Shapes,
  WandSparkles,
  Images,
  LayoutGrid,
  Coins,
} from 'lucide-react';
import {
  driveStore,
  filmStore,
  metadata,
  validateMedia,
  emptyDraft,
  type Footage,
  type Draft,
} from './filmLibrary';
import { clipFrames } from '../../shared/edit';
import {
  Clapperboard,
  LayoutTemplate,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ListPlus,
  Film,
} from 'lucide-react';
import { Finishing } from './Finishing';
import { cameraAt, layerLines, styleGrade } from '../../shared/finishing';
import { traceEdit, layout, type Cursor } from './editCursor';
import { FilmTimeline, timecode } from './FilmTimeline';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../App';
import { Modal } from '../components';
import { Dictation } from '../Composer';
import { Choice } from '../design/Choice';
import {
  Redo2,
  Layers,
  Diamond,
  SlidersHorizontal,
  CloudUpload,
  Crown,
  ArrowLeft,
  Save,
  Plus,
  Smartphone,
  Settings2,
  Plug,
  AtSign,
  PanelRight,
  PanelLeft,
} from 'lucide-react';
import { formats } from '../../shared/edit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  AbsoluteFill,
  Html5Audio,
  Html5Video,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {
  ArrowUp,
  Download,
  MousePointer2,
  Upload,
  Undo2,
  Scissors,
  AudioLines,
  Captions,
  Blend,
} from 'lucide-react';
import { api, post } from '../api';
import { ErrorNotice } from '../components';
import {
  applyEdit,
  filmStyle,
  mediaClips,
  timelineSchema,
  directEdits,
  initial,
  edits,
  fadeFrames,
  captionLines,
  fps,
  lengthOf,
  type Timeline,
  type Edit,
  type Silence,
} from '../../shared/edit';
import './film.css';
import './finishing.css';
type Composition = { voiceSrc?: string; sources: Record<number, string>; timeline: Timeline };
function Clip({
  src,
  start,
  length,
  fade,
  gain,
  speed,
  fill,
}: {
  src: string;
  start: number;
  length: number;
  fade: number;
  gain: number;
  speed?: number;
  fill?: boolean;
}) {
  const f = useCurrentFrame();
  return (
    <Html5Video
      src={src}
      trimBefore={start}
      playbackRate={speed ?? 1}
      pauseWhenBuffering
      volume={gain}
      style={{
        width: '100%',
        height: '100%',
        objectFit: fill ? 'cover' : 'contain',
        opacity: fade ? Math.min(1, f / fade, (length - f) / fade) : 1,
      }}
    />
  );
}
function Cut({ voiceSrc, sources, timeline: t }: Composition) {
  const f = useCurrentFrame();
  const { width } = useVideoConfig();
  const camera = cameraAt(t, f);
  const lengthTotal = lengthOf(t);
  const gain =
    t.gain *
    (t.fadeIn ? Math.min(1, f / Math.min(lengthTotal, t.fadeIn)) : 1) *
    (t.fadeOut ? Math.min(1, (lengthTotal - f) / Math.min(lengthTotal, t.fadeOut)) : 1);
  let offset = 0;
  const cue = t.captions.find((c) => f >= c.start && f < c.end);
  return (
    <AbsoluteFill style={{ background: 'black', containerType: 'inline-size' }}>
      <AbsoluteFill style={{ transform: 'rotate(' + camera.angle + 'deg)', overflow: 'hidden' }}>
        <AbsoluteFill
          style={{
            transform: 'scale(' + camera.zoom / 100 + ')',
            transformOrigin: camera.x + '% ' + camera.y + '%',
          }}
        >
          <AbsoluteFill
            style={{
              background: 'black',
              filter: styleGrade(t.grade, width),
              transform: 'scale(' + (t.mirrorX ? -1 : 1) + ',' + (t.mirrorY ? -1 : 1) + ')',
            }}
          >
            {t.clips.map((c, i) => {
              const from = offset,
                length = clipFrames(c);
              offset += length;
              return (
                <Sequence
                  key={i + ':' + c.source + ':' + c.start}
                  from={from}
                  durationInFrames={length}
                  premountFor={Math.min(12, from)}
                >
                  <Clip
                    src={sources[c.source ?? 0]}
                    speed={c.speed}
                    fill={c.fill}
                    start={c.start}
                    length={length}
                    fade={fadeFrames(t, length)}
                    gain={(gain * (c.volume ?? 100)) / 100}
                  />
                </Sequence>
              );
            })}
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>
      {(t.videoLayers ?? []).map((layer, i) => (
        <Sequence key={i} from={layer.at} durationInFrames={layer.end - layer.start}>
          <div
            style={{
              position: 'absolute',
              width: '34%',
              height: '34%',
              background: 'black',
              [layer.corner % 2 ? 'left' : 'right']: '4%',
              [layer.corner >= 2 ? 'top' : 'bottom']: '4%',
            }}
          >
            <Html5Video
              src={sources[layer.source]}
              trimBefore={layer.start}
              muted
              pauseWhenBuffering
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
        </Sequence>
      ))}
      {voiceSrc && t.voice && (
        <Sequence from={t.voice.start}>
          <Html5Audio src={voiceSrc} volume={t.voice.gain} />
        </Sequence>
      )}
      {t.layers.map((l, i) => {
        if (f < l.start || f >= l.end) return null;
        const phase =
          l.enter === 'Still' ? 1 : Math.min(1, (f - l.start) / Math.min(12, l.end - l.start));
        const box = l.kind === 'Box';
        const top = l.y + (!box && l.enter === 'Rise' ? 6 * (1 - phase) : 0);
        return (
          <div
            key={i}
            data-overlay={i}
            style={{
              position: 'absolute',
              left: l.x + '%',
              top: top + '%',
              transform: 'translate(-50%,-50%)',
              clipPath: box && l.shape ? polygon(l.shape) : undefined,
              opacity: (l.opacity / 100) * (box ? 1 : phase),
              width: box ? l.width + '%' : undefined,
              height: box ? l.height + '%' : undefined,
              whiteSpace: 'pre',
              textAlign: 'center',
              font: l.size + 'cqw Arial,sans-serif',
              color: l.color,
              background: box ? l.color : l.plate ? '#000b' : undefined,
              padding: !box && l.plate ? 5 : 0,
            }}
          >
            {!box && layerLines(l)}
          </div>
        );
      })}
      {cue && (
        <div
          style={{
            position: 'absolute',
            top: t.captionY + '%',
            transform: 'translateY(-' + t.captionY + '%)',
            textAlign: 'center',
            alignSelf: 'center',
            whiteSpace: 'pre',
            color: t.captionColor,
            background: t.captionPlate ? '#000b' : undefined,
            font: t.captionSize + 'cqw Arial,sans-serif',
            padding: 4,
          }}
        >
          {captionLines(cue.text)}
        </div>
      )}
    </AbsoluteFill>
  );
}
function seconds(frame: number) {
  return Number((frame / fps).toFixed(3));
}
async function processFile(
  library: Footage[],
  t: Timeline,
  operation: 'pauses' | 'export' | 'beats' | 'scenes',
  signal: AbortSignal,
  chat?: string,
) {
  validateMedia(t, library);
  const files = library.filter((f) => mediaClips(t).some((c) => c.source === f.source));
  const clips = t.clips.map((c) => ({
    ...c,
    source: files.findIndex((f) => f.source === c.source),
  }));
  const json = new TextEncoder().encode(
    JSON.stringify({
      ...t,
      clips,
      videoLayers: t.videoLayers?.map((l) => ({
        ...l,
        source: files.findIndex((f) => f.source === l.source),
      })),
      sizes: files.map((f) => f.file.size),
    }),
  );
  const header = new DataView(new ArrayBuffer(4));
  header.setUint32(0, json.length);
  const response = await fetch(
    '/api/editor/' + operation + (chat ? '?chat=' + encodeURIComponent(chat) : ''),
    {
      method: 'POST',
      body: new Blob([header, json, ...files.map((f) => f.file)], {
        type: 'application/octet-stream',
      }),
      signal,
    },
  );
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}
const panels = {
  Library: CloudUpload,
  'B-Roll': Images,
  Objects: Shapes,
  Voiceover: Mic,
  'AI Tools': WandSparkles,
  Templates: LayoutTemplate,
  Shots: Clapperboard,
  Trim: Scissors,
  Motion: Diamond,
  Color: SlidersHorizontal,
  Layers: Layers,
  Subtitles: Captions,
  Audio: AudioLines,
  Transitions: Blend,
};
type Panel = keyof typeof panels;
const panelMap: Record<Edit['op'], Panel> = {
  insert: 'Library',
  shot: 'Shots',
  template: 'Templates',
  split: 'Trim',
  trim: 'Trim',
  cut: 'Trim',
  pauses: 'Audio',
  caption: 'Subtitles',
  volume: 'Audio',
  fade: 'Transitions',
};
const labels = {
  insert: 'Add clip',
  shot: 'Adjust shot',
  template: 'Apply template',
  trim: 'Trim',
  split: 'Split',
  cut: 'Cut',
  volume: 'Volume',
  caption: 'Caption',
  fade: 'Fade',
  pauses: 'Remove pauses',
};
export default function FilmEditor() {
  const { config } = useApp();
  const [drive, choose] = useState(''),
    [service, settings] = useState<{
      available: boolean;
      accounts: { id: string; account_name: string }[];
    }>(),
    [error, report] = useState('');
  useEffect(() => {
    if (config.localEditor) return;
    api('/connections')
      .then((data) => {
        const accounts = data.accounts.filter(
          (a: { provider: string; status: string; scopes: string }) =>
            a.provider === 'drive' &&
            a.status === 'connected' &&
            a.scopes.split(' ').includes('https://www.googleapis.com/auth/drive.file'),
        );
        settings({
          accounts,
          available: data.providers.find((p: { id: string }) => p.id === 'drive')?.available,
        });
        if (accounts.length === 1) choose(accounts[0].id);
      })
      .catch((e) => report(e.message));
  }, [config.localEditor]);
  if (config.localEditor || drive) return <Editor drive={drive} />;
  return (
    <div className="film-connect">
      <section>
        <CloudUpload />
        <h1>Connect Google Drive</h1>
        <p>
          Your library and drafts live in your Drive. Runly processes video temporarily for analysis
          and export.
        </p>
        {service?.accounts.map((a) => (
          <button className="button primary" key={a.id} onClick={() => choose(a.id)}>
            {a.account_name}
          </button>
        ))}
        {service?.available ? (
          <button
            className="button primary"
            onClick={async () => {
              try {
                const { url } = await post('/connections/drive/authorize');
                window.location.assign(url);
              } catch (e) {
                report((e as Error).message);
              }
            }}
          >
            Connect Google Drive
          </button>
        ) : (
          service && <p>Google Drive sign-in is not configured on this server.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <Link to="/workspace">Back to workspace</Link>
      </section>
    </div>
  );
}
function Editor({ drive }: { drive: string }) {
  const { user, refresh, config } = useApp();
  const [selection, chooseLayer] = useState(-1);
  const drag = useRef<{
    index: number;
    x: number;
    y: number;
    px: number;
    py: number;
    first: boolean;
  } | null>(null);
  const [panel, panelTo] = useState<Panel>('Library'),
    [wide, expand] = useState(false),
    [hideAgent, agent] = useState(false),
    [hideBin, bin] = useState(false);
  const [redo, setRedo] = useState<Timeline[]>([]),
    [library, items] = useState<Footage[]>([]),
    [saveDialog, exporting] = useState(false),
    [loading, loadingChats] = useState(false),
    [chats, chatList] = useState<{ id: string; name: string }[]>([]),
    [chat, pick] = useState(''),
    [saved, save] = useState('');

  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const home =
    ({ projects: 'Home', assets: 'Assets', templates: 'Templates' } as Record<string, string>)[
      params.get('view') || ''
    ] || '';
  function showHome(tab: string) {
    const next = new URLSearchParams(params);
    next.delete('library');
    next.delete('source');
    next.delete('local');
    if (tab) next.set('view', tab === 'Home' ? 'projects' : tab.toLowerCase());
    else next.delete('view');
    setParams(next, { replace: true });
  }
  const [marks, mark] = useState<number[]>([]);
  const [loadError, failed] = useState('');
  const [balance, budget] = useState<number>();
  const [voiceSrc, audioUrl] = useState<string>();
  const voiceCache = useRef(new Map<string, string>());
  useEffect(() => {
    api('/usage')
      .then((b) => budget(b.available))
      .catch(() => {});
  }, []);
  const [draftId, setId] = useState<string>(() => crypto.randomUUID()),
    [projectName, rename] = useState(''),
    [recent, list] = useState<Draft[]>([]);
  const store = useMemo(() => (drive ? driveStore(drive) : filmStore(user.id)), [user.id, drive]);
  const links = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);
  const [ready, loaded] = useState(false),
    [shot, selectShot] = useState(0);
  const [timeline, setTimeline] = useState<Timeline>(() => emptyDraft(initial(300))),
    [undo, setUndo] = useState<Timeline[]>([]);
  const source = library.find((f) => f.source === timeline.clips[0]?.source);
  const current = Math.min(shot, Math.max(0, timeline.clips.length - 1));
  const selected = timeline.clips[current];
  const [remove, confirmRemove] = useState<Footage>();
  const [start, from] = useState(0),
    [end, to] = useState(1),
    [caption, text] = useState(''),
    [prompt, ask] = useState(''),
    [error, report] = useState(''),
    [status, setStatus] = useState('');
  const [tool, choose] = useState<Edit['op']>('trim'),
    [cursor, point] = useState<Cursor>(),
    [busy, wait] = useState(false);
  const player = useRef<PlayerRef>(null),
    root = useRef<HTMLDivElement>(null),
    abort = useRef(new AbortController());
  const total = lengthOf(timeline),
    duration = seconds(total);
  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    const urls = links.current;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false);
    };
    window.addEventListener('keydown', esc);
    const params = new URLSearchParams(location.search);
    const id = params.get('source') || params.get('library');
    const signal = controller.signal;
    wait(true);
    void (async () => {
      const saved = await store.load().catch((e) => {
        if (!signal.aborted) failed(e.message || 'Library unavailable');
        throw e;
      });
      if (signal.aborted) return;
      const files = saved.files.map((f) => ({ ...f, src: URL.createObjectURL(f.file) }));
      files.forEach((f) => urls.add(f.src));
      items(files);
      list(saved.recent);
      if (saved.recent.length && (saved.timeline || !saved.recent[0].timeline.clips.length)) {
        setId(saved.recent[0].id);
        rename(saved.recent[0].name);
      }
      let draft =
        saved.timeline ??
        (saved.recent[0] && !saved.recent[0].timeline.clips.length
          ? saved.recent[0].timeline
          : emptyDraft(initial(300)));
      setTimeline(draft);
      to(seconds(lengthOf(draft)));
      if (id && /^[\da-f-]{36}$/i.test(id)) {
        let item = files.find((f) => f.id === id);
        if (!item) {
          if (files.length >= 12) throw Error('Remove an unused library item first.');
          const response = await fetch('/api/media/' + id, { signal });
          if (!response.ok) throw Error('This conversation video is unavailable.');
          item = await metadata(
            await response.blob(),
            'Runly ' + id.slice(0, 6) + '.mp4',
            freeSlot(files),
            id,
          );
          if (signal.aborted) {
            URL.revokeObjectURL(item.src);
            return;
          }
          urls.add(item.src);
          await store.add(item);
          if (signal.aborted) return;
          files.push(item);
          items([...files]);
        }
        if (params.has('source') && !draft.clips.some((c) => c.source === item.source)) {
          const next = applyEdit(draft, { op: 'insert', source: item.source }, [], files);
          validateMedia(next, files);
          setUndo([draft]);
          draft = next;
          setTimeline(draft);
          to(seconds(lengthOf(draft)));
        }
        setStatus(params.has('source') ? 'Video on timeline' : 'Saved in your library');
        params.delete('source');
        params.delete('library');
        window.history.replaceState(
          history.state,
          '',
          location.pathname + (params.size ? '?' + params : ''),
        );
      }
    })()
      .catch((e) => {
        if (!signal.aborted) report(e.message || 'Could not open the local library.');
      })
      .finally(() => {
        if (!signal.aborted) {
          loaded(true);
          wait(false);
        }
      });
    return () => {
      controller.abort();
      window.removeEventListener('keydown', esc);
      urls.forEach((src) => URL.revokeObjectURL(src));
      urls.clear();
    };
  }, [store]);
  const movieName = projectName || source?.name.replace(/\.mp4$/i, '') || 'Untitled';
  async function saveDraft() {
    if (!ready || (!source && !projectName && !recent.some((d) => d.id === draftId))) return;
    const draft = await store.save(timeline, library, draftId, movieName);
    list((old) => [draft, ...old.filter((d) => d.id !== draft.id)]);
  }
  async function leave(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    if (busy) return;
    const path = e.currentTarget.pathname + e.currentTarget.search;
    try {
      await saveDraft();
      navigate(path);
    } catch {
      report('The draft could not be saved. Free some space and try again.');
    }
  }
  useEffect(() => {
    if (!ready || (!source && !projectName)) return;
    const previous = recent.find((d) => d.id === draftId);
    if (home && previous?.timeline === timeline && previous.name === movieName) return;
    const save = () =>
      void store
        .save(timeline, library, draftId, movieName)
        .then((d) => {
          if (home) list((old) => [d, ...old.filter((v) => v.id !== d.id)]);
        })
        .catch(() => report('Could not save the draft. Check storage space and try again.'));
    const timer = setTimeout(save, drive ? 1800 : 180);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', save);
    };
  }, [store, ready, timeline, library, draftId, movieName, source, projectName, drive, home]);
  function freeSlot(files: Footage[]) {
    return Array.from({ length: 12 }, (_, i) => i).find((i) => !files.some((f) => f.source === i))!;
  }
  function commit(t: Timeline) {
    mark([]);
    setTimeline(t);
    from(0);
    to(seconds(lengthOf(t)));
    player.current?.seekTo(0);
  }
  async function perform(step?: Edit) {
    if (!library.length || busy || !ready) return;
    wait(true);
    report('');
    player.current?.pause();
    const signal = abort.current.signal;
    try {
      const ai = !step;
      setStatus(ai ? 'Planning edits…' : '');
      const direct = step ? [step] : directEdits(prompt, duration, library);
      if (
        !direct &&
        !config.models.some((m: { id: string }) =>
          ['thoughtful', 'haiku', 'opencode'].includes(m.id),
        )
      )
        throw new Error('Claude is not connected. Try “split at 1s then mute” or “remove pauses”.');
      const steps =
        direct ??
        edits.parse(
          (
            await post('/editor/plan', {
              prompt,
              timeline: source ? timeline : null,
              library: library.map(({ name, source, frames }) => ({ name, source, frames })),
            })
          ).steps,
        );
      mark([]);
      const gaps: Silence[] = [];
      const scanned = new Set<number>();
      let next = timeline;
      const states: Timeline[] = [];
      for (const e of steps) {
        if (e.op === 'pauses') {
          setStatus('Finding quiet passages...');
          for (const f of library.filter(
            (f) => next.clips.some((c) => c.source === f.source) && !scanned.has(f.source),
          )) {
            const single = {
              ...initial(f.frames),
              clips: [{ source: f.source, start: 0, end: f.frames }],
            };
            try {
              const detected: Silence[] = await (
                await processFile([f], single, 'pauses', signal)
              ).json();
              gaps.push(...detected.map((g) => ({ ...g, source: f.source })));
            } catch (err) {
              if (!(err instanceof Error) || !err.message.includes('no audio track')) throw err;
            }
            scanned.add(f.source);
          }
        }
        next = applyEdit(next, e, gaps, library);
        validateMedia(next, library);
        states.push(next);
      }
      if (signal.aborted) return;
      setRedo([]);
      setUndo((old) => [...old.slice(-29), timeline]);
      const animate =
        ai &&
        localStorage.getItem('runly-reduce-motion') !== 'yes' &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const pause = () => new Promise((r) => setTimeout(r, 360));
      if (animate && root.current) {
        const box = root.current.getBoundingClientRect(),
          start = root.current.querySelector('.film-agent form')!.getBoundingClientRect();
        point({ x: start.left - box.left + 25, y: start.top - box.top + 22, label: 'Edit' });
        await new Promise((r) => setTimeout(r, 80));
      }
      for (const [index, e] of steps.entries()) {
        if (signal.aborted) return;
        const label = labels[e.op];
        choose(e.op);
        if (ai) {
          panelTo(panelMap[e.op]);
          bin(false);
          expand(false);
          if (e.op === 'shot') selectShot(e.index);
          if (e.op === 'caption') text(e.text);
          if (animate) await layout();
        }
        setStatus(label + ' \u00b7 ' + (index + 1) + ' of ' + steps.length);
        if (animate && root.current && !signal.aborted) {
          await traceEdit(
            root.current,
            index === 0 ? timeline : states[index - 1],
            e,
            gaps,
            label,
            point,
            selectRange,
            (frame) => player.current?.seekTo(frame),
            signal,
          );
        }
        if (signal.aborted) return;
        const t = states[index];
        setTimeline(t);
        if (animate) await layout();
        const focusIndex =
          e.op === 'insert' ? (e.before ?? t.clips.length - 1) : e.op === 'shot' ? e.index : -1;
        if (focusIndex >= 0) selectShot(focusIndex);
        const f =
          focusIndex >= 0
            ? seconds(t.clips.slice(0, focusIndex).reduce((sum, c) => sum + clipFrames(c), 0))
            : 'at' in e
              ? e.at
              : e.op === 'caption' || e.op === 'cut'
                ? e.start
                : 0;
        player.current?.seekTo(Math.min(lengthOf(t) - 1, Math.round(f * fps)));
        if (animate) {
          point((prev) => prev && { ...prev, pressing: false });
          await pause();
        }
      }
      from(0);
      to(seconds(lengthOf(next)));
      setStatus(
        (ai ? (direct ? 'Local · ' : 'Claude · ') : '') +
          steps.map((e) => labels[e.op]).join(' · ') +
          ' applied',
      );
      if (ai) {
        ask('');
      }
      if (steps.some((e) => e.op === 'caption')) text('');
    } catch (e) {
      report((e as Error).message);
      setStatus('');
    } finally {
      wait(false);
      point(undefined);
    }
  }
  async function download(destination?: string) {
    if (!source) return;
    report('');
    wait(true);
    setStatus('Rendering MP4…');
    try {
      const response = await processFile(
        library,
        timeline,
        'export',
        abort.current.signal,
        destination,
      );
      if (destination) {
        save((await response.json()).id);
        setStatus('Saved to your conversation.');
        void refresh();
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await response.blob());
      link.download = 'Runly-edit.mp4';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setStatus('MP4 ready');
    } catch (e) {
      report((e as Error).message);
      setStatus('');
    } finally {
      wait(false);
    }
  }
  function change(t: Timeline) {
    setRedo([]);
    setUndo((old) => [...old.slice(-29), timeline]);
    commit(t);
  }
  function removeSelection(ids: Set<string>) {
    player.current?.pause();
    try {
      let next: Timeline = {
        ...timeline,
        layers: timeline.layers.filter((_, i) => !ids.has('layer:' + i)),
        videoLayers: timeline.videoLayers?.filter((_, i) => !ids.has('video-layer:' + i)),
        keys: timeline.keys.filter((k) => !ids.has('key:' + k.frame)),
        captions: timeline.captions.filter((_, i) => !ids.has('caption:' + i)),
        voice: ids.has('voice') ? undefined : timeline.voice,
      };
      if (timeline.clips.every((_, i) => ids.has('clip:' + i))) next = emptyDraft(initial(300));
      else {
        let right = total;
        for (let i = timeline.clips.length - 1; i >= 0; i--) {
          const left = right - clipFrames(timeline.clips[i]);
          if (ids.has('clip:' + i))
            next = applyEdit(next, { op: 'cut', start: left / fps, end: right / fps });
          right = left;
        }
      }
      if (!next.clips.length) rename(movieName);
      change(next);
      chooseLayer(-1);
      selectShot(0);
      report('');
      setStatus(ids.size === 1 ? 'Item removed' : ids.size + ' items removed');
    } catch (e) {
      report((e as Error).message);
    }
  }
  function open(p: Panel) {
    panelTo(p);
    bin(false);
    expand(false);
  }
  function selectRange(a: number, b: number) {
    from(+a.toFixed(3));
    to(+b.toFixed(3));
  }
  async function importFiles(files: File[], add = false, before?: number) {
    if (busy || !ready || !files.length) return;
    wait(true);
    report('');
    open('Library');
    const all = [...library];
    const added: Footage[] = [];
    try {
      for (const f of files) {
        if (all.length >= 12)
          throw Error('The library holds 12 clips. Remove an unused clip first.');
        const item = await metadata(f, f.name, freeSlot(all));
        if (abort.current.signal.aborted) {
          URL.revokeObjectURL(item.src);
          return;
        }
        try {
          await store.add(item);
        } catch {
          URL.revokeObjectURL(item.src);
          throw Error('Could not save media. Check available space on this device.');
        }
        if (abort.current.signal.aborted) {
          URL.revokeObjectURL(item.src);
          return;
        }
        links.current.add(item.src);
        all.push(item);
        added.push(item);
        items([...all]);
      }
      if (add) place(added, before, all);
      else
        setStatus(
          added.length === 1 ? 'Saved to library' : added.length + ' clips saved to library',
        );
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function place(files: Footage[], before?: number, all = library) {
    if (!files.length) return;
    try {
      let next = timeline;
      const where = before ?? timeline.clips.length;
      files.forEach(
        (f, i) =>
          (next = applyEdit(next, { op: 'insert', source: f.source, before: where + i }, [], all)),
      );
      validateMedia(next, all);
      player.current?.pause();
      change(next);
      selectShot(where);
      report('');
      setStatus('Added to timeline');
      const a = next.clips.slice(0, where).reduce((n, c) => n + clipFrames(c), 0);
      selectRange(a / fps, (a + files[0].frames) / fps);
      requestAnimationFrame(() => player.current?.seekTo(a));
    } catch (e) {
      report((e as Error).message);
    }
  }
  function addVideoLayer(item: Footage) {
    if (!source || busy) return;
    try {
      const at = Math.min(total - 3, Math.max(0, player.current?.getCurrentFrame() ?? 0));
      const layers = timeline.videoLayers ?? [];
      const next = timelineSchema.parse({
        ...timeline,
        videoLayers: [
          ...layers,
          {
            source: item.source,
            start: 0,
            end: Math.min(item.frames, total - at),
            at,
            corner: layers.length % 4,
          },
        ],
      });
      validateMedia(next, library);
      change(next);
      requestAnimationFrame(() => player.current?.seekTo(at));
      setStatus('Video layer added at playhead');
      report('');
    } catch (e) {
      report((e as Error).message);
    }
  }
  function updateVideoLayer(
    index: number,
    fields: Partial<NonNullable<Timeline['videoLayers']>[number]>,
  ) {
    const videoLayers = (timeline.videoLayers ?? []).map((layer, i) =>
      i === index ? { ...layer, ...fields } : layer,
    );
    const result = timelineSchema.safeParse({ ...timeline, videoLayers });
    if (result.success) {
      patch({ videoLayers });
      player.current?.pause();
      requestAnimationFrame(() => player.current?.seekTo(videoLayers[index].at));
    }
  }
  function drop(e: React.DragEvent, before?: number) {
    e.preventDefault();
    if (busy) return;
    if (e.dataTransfer.files.length) {
      void importFiles(Array.from(e.dataTransfer.files), true, before);
      return;
    }
    const item = library.find((f) => f.id === e.dataTransfer.getData('application/x-runly-video'));
    if (item) place([item], before);
  }
  function manage(action: 'remove' | 'copy' | 'left' | 'right') {
    if (!selected || busy) return;
    const clips = timeline.clips.slice();
    const pos = clips.slice(0, current).reduce((n, c) => n + clipFrames(c), 0);
    try {
      let index = current;
      let next = timeline;
      if (action === 'remove') {
        next =
          clips.length === 1
            ? emptyDraft(initial(300))
            : applyEdit(timeline, {
                op: 'cut',
                start: pos / fps,
                end: (pos + clipFrames(selected)) / fps,
              });
      } else {
        if (action === 'copy') {
          if (clips.length === 24 || total + clipFrames(selected) > 180 * fps)
            throw Error('Keep up to 24 clips and three minutes per edit.');
          clips.splice(++index, 0, { ...selected });
        } else {
          index += action === 'left' ? -1 : 1;
          clips.splice(current, 1);
          clips.splice(index, 0, selected);
        }
        next = { ...timeline, clips };
      }
      player.current?.pause();
      change(next);
      report('');
      selectShot(index);
      setStatus('');
      if (!next.clips.length) open('Library');
      else
        requestAnimationFrame(() =>
          player.current?.seekTo(
            next.clips
              .slice(0, Math.min(index, next.clips.length - 1))
              .reduce((n, c) => n + clipFrames(c), 0),
          ),
        );
    } catch (e) {
      report((e as Error).message);
    }
  }
  useEffect(() => {
    const voice = timeline.voice;
    if (!voice) {
      audioUrl(undefined);
      return;
    }
    const key = JSON.stringify([voice.voice, voice.text]);
    const cached = voiceCache.current.get(key);
    audioUrl(cached);
    if (cached) return;
    let ignore = false;
    void getBlob('voice', voice)
      .then((blob) => {
        if (ignore) return;
        const src = URL.createObjectURL(blob);
        links.current.add(src);
        voiceCache.current.set(key, src);
        audioUrl(src);
      })
      .catch((e) => {
        if (!ignore) report(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [timeline.voice]);
  async function voiceover(v: Timeline['voice']) {
    if (!v) {
      patch({ voice: undefined });
      return;
    }
    wait(true);
    report('');
    player.current?.pause();
    try {
      const voice = { ...v, start: player.current?.getCurrentFrame() ?? 0 };
      const key = JSON.stringify([voice.voice, voice.text]);
      if (!voiceCache.current.has(key)) {
        const blob = await getBlob('voice', voice);
        if (abort.current.signal.aborted) return;
        const src = URL.createObjectURL(blob);
        links.current.add(src);
        voiceCache.current.set(key, src);
      }
      patch({ voice });
      setStatus('Voiceover ready');
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function object(text: string, size: number, shape?: Shape) {
    if (!source) {
      report('Add a clip to the timeline first.');
      return;
    }
    if (timeline.layers.length >= 12) {
      report('Remove a layer before adding another.');
      return;
    }
    const w =
      shape === 'Line'
        ? 28
        : shape === 'Arrow' || shape === 'Pill'
          ? 22
          : Math.min(30, Math.round(16 * sizeRatio()));
    const h =
      shape === 'Line'
        ? 1
        : shape === 'Arrow' || shape === 'Pill'
          ? 10
          : Math.round(w / sizeRatio());
    function sizeRatio() {
      return sizeCanvas[1] / sizeCanvas[0];
    }
    const at = player.current?.getCurrentFrame() ?? 0;
    patch({
      layers: [
        ...timeline.layers,
        {
          kind: shape ? 'Box' : 'Title',
          shape,
          text,
          size,
          width: Math.max(1, w),
          height: Math.min(100, Math.max(1, h)),
          start: at,
          end: total,
          enter: 'Still',
          x: 50,
          y: text === 'Caption' ? 84 : 50,
          color: shape ? colors[shapes.indexOf(shape)] : '#ffffff',
          plate: text === 'Caption',
          opacity: 100,
        },
      ],
    });
    chooseLayer(timeline.layers.length);
    open('Layers');
  }
  async function analyze(kind: 'beats' | 'scenes' | 'pauses') {
    if (kind === 'pauses') return perform({ op: 'pauses' });
    const f = library.find((v) => v.source === selected?.source);
    if (!f || busy) return;
    report('');
    wait(true);
    player.current?.pause();
    try {
      const t = { ...initial(f.frames), clips: [{ source: f.source, start: 0, end: f.frames }] };
      const points: number[] = await (await processFile([f], t, kind, abort.current.signal)).json();
      const offset = timeline.clips.slice(0, current).reduce((n, c) => n + clipFrames(c), 0);
      const frames = points
        .filter((p) => p > selected.start && p < selected.end)
        .map((p) => offset + Math.round((p - selected.start) / (selected.speed ?? 1)));
      if (!frames.length)
        throw Error(
          kind === 'beats'
            ? 'No clear beats found in this shot.'
            : 'No scene changes found in this shot.',
        );
      if (kind === 'beats') {
        mark(frames);
        setStatus(frames.length + ' beats marked');
        return;
      }
      let next = timeline,
        last = offset;
      for (const at of frames) {
        if (at - last < 6 || offset + clipFrames(selected) - at < 6 || next.clips.length === 24)
          continue;
        next = applyEdit(next, { op: 'split', at: at / fps });
        last = at;
      }
      if (next === timeline) throw Error('No room for additional scene cuts.');
      change(next);
      setStatus(next.clips.length - timeline.clips.length + ' cuts added');
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (home) player.current?.pause();
  }, [home]);
  async function browse(tab: string) {
    if (busy) return;
    player.current?.pause();
    try {
      await saveDraft();
      showHome(tab);
    } catch {
      report('Could not save your draft. Check storage space.');
    }
  }
  async function resume(d?: Draft, preset?: { name: string; timeline: Timeline }) {
    if (d?.id === draftId) {
      showHome('');
      return;
    }
    if (
      d &&
      mediaClips(d.timeline).some(
        (c) => !library.some((f) => f.source === c.source && d.ids[f.source] === f.id),
      )
    ) {
      report('This edit is missing source media.');
      showHome('');
      return;
    }
    if (busy) return;
    wait(true);
    let created: Draft | undefined;
    try {
      await saveDraft();
      if (preset) {
        const draft = await store.save(preset.timeline, library, crypto.randomUUID(), preset.name);
        created = draft;
        list((old) => [draft, ...old.filter((item) => item.id !== draft.id)]);
      }
    } catch {
      report('Could not save your current project. Check storage space.');
      return;
    } finally {
      wait(false);
    }
    setId(d?.id ?? created?.id ?? crypto.randomUUID());
    rename(d?.name ?? preset?.name ?? 'Untitled');
    commit(d?.timeline ?? preset?.timeline ?? emptyDraft(initial(300)));
    setUndo([]);
    setRedo([]);
    selectShot(0);
    chooseLayer(-1);
    setStatus('');
    report('');
    ask('');
    showHome('');
    open('Library');
  }
  const playerProps = useMemo(
    () => ({
      voiceSrc,
      sources: Object.fromEntries(library.map((f) => [f.source, f.src])),
      timeline,
    }),
    [library, timeline, voiceSrc],
  );
  function patch(p: Partial<Timeline>, remember = true) {
    if (busy) return;
    if (remember) {
      setUndo((old) => [...old.slice(-29), timeline]);
      setRedo([]);
    }
    setTimeline({ ...timeline, ...p });
  }
  const seek = (frame: number) => {
    player.current?.pause();
    player.current?.seekTo(Math.min(total - 1, Math.max(0, frame)));
  };
  useEffect(() => {
    if (!source || busy || saveDialog || home || remove) return;
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,[contenteditable],[role=listbox]'))
      )
        return;
      const key = e.key.toLowerCase(),
        at = player.current?.getCurrentFrame() || 0;
      if ((e.metaKey || e.ctrlKey) && key === 'z') {
        root.current
          ?.querySelector<HTMLButtonElement>(
            e.shiftKey ? 'button[aria-label=Redo]' : 'button[aria-label=Undo]',
          )
          ?.click();
      } else if (e.ctrlKey || e.metaKey) return;
      else if (key === ' ' && !(e.target instanceof HTMLButtonElement)) player.current?.toggle();
      else if (key === 'i') from(seconds(at));
      else if (key === 'o') to(seconds(Math.min(at + 1, total)));
      else if (key === 's')
        root.current?.querySelector<HTMLButtonElement>('[data-edit=split]')?.click();
      else if (
        (key === 'arrowleft' || key === 'arrowright') &&
        !(e.target instanceof HTMLElement && e.target.closest('[role=slider]'))
      )
        seek(at + (key === 'arrowleft' ? -1 : 1) * (e.shiftKey ? fps : 1));
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [total, source, busy, saveDialog, home, remove]);
  const size =
    timeline.format === 'source'
      ? [source?.width || 720, source?.height || 1280]
      : formats[timeline.format];
  const sizeCanvas = size;
  const Icon = panels[panel];
  const name = user.name === 'Personal workspace' ? '' : user.name?.trim().split(' ')[0];
  const ranges = (
    <div className="film-marks">
      {(['In', 'Out'] as const).map((label, i) => (
        <label key={label}>
          {label}
          <input
            aria-label={label}
            type="number"
            min="0"
            max={duration}
            step=".001"
            value={i ? end : start}
            onChange={(e) => {
              const v = Math.max(0, Math.min(duration, +e.target.value));
              (i ? to : from)(v);
              player.current?.seekTo(Math.min(total - 1, Math.round(v * fps)));
            }}
          />
          <button onClick={() => (i ? to : from)(seconds(player.current?.getCurrentFrame() || 0))}>
            Use playhead
          </button>
        </label>
      ))}
    </div>
  );
  const upload = (empty = false) => (
    <button className="film-white" onClick={() => input.current?.click()} disabled={busy}>
      {empty ? <Plus /> : <Upload />}Upload
    </button>
  );
  if (loadError)
    return (
      <div className="film-connect">
        <section>
          <h1>Library unavailable</h1>
          <p>{loadError}</p>
          <button className="button primary" onClick={() => window.location.reload()}>
            Try again
          </button>
          <Link to="/workspace">Back to workspace</Link>
        </section>
      </div>
    );
  return (
    <div
      ref={root}
      className="film"
      data-wide={wide}
      data-bin={hideBin || wide}
      data-agent={hideAgent || wide}
      data-tool={cursor ? tool : undefined}
      data-editing={!!cursor}
    >
      <header className="film-header" inert={!!cursor}>
        <Link
          className="film-back"
          onClick={leave}
          to="/workspace"
          title="Back to workspace"
          aria-label="Back to workspace"
        >
          <ArrowLeft />
          <span>Back to workspace</span>
        </Link>
        <button
          className="film-home-button"
          aria-label="Editor home"
          title="Video studio"
          disabled={busy}
          onClick={() => browse('Home')}
        >
          <LayoutGrid />
          <span>Studio</span>
        </button>
        <input
          aria-label="Project name"
          className="film-project-name"
          maxLength={64}
          placeholder={movieName}
          value={projectName}
          onChange={(e) => rename(e.target.value)}
        />
        <Choice
          label="Canvas format"
          menuClass="film-menu format-menu"
          value={timeline.format}
          change={(v) => change({ ...timeline, format: v as Timeline['format'] })}
          options={[
            ['source', 'Original'],
            ['9:16', '9:16'],
            ['16:9', '16:9'],
            ['1:1', 'Square'],
          ]}
        >
          <Smartphone />
          {timeline.format === 'source' ? 'Original' : timeline.format}
        </Choice>
        <div className="film-history">
          <button
            disabled={!undo.length || busy}
            onClick={() => {
              commit(undo.at(-1)!);
              setRedo([...redo, timeline]);
              setUndo(undo.slice(0, -1));
              setStatus('Undone');
              report('');
            }}
            aria-label="Undo"
          >
            <Undo2 />
          </button>
          <button
            disabled={!redo.length || busy}
            onClick={() => {
              commit(redo.at(-1)!);
              setUndo([...undo, timeline]);
              setRedo(redo.slice(0, -1));
              setStatus('Redone');
            }}
            aria-label="Redo"
          >
            <Redo2 />
          </button>
        </div>
        <div className="film-actions">
          <Link to="/pricing" onClick={leave}>
            <Crown fill="currentColor" />
            Upgrade
          </Link>
          <div className="film-export-group">
            <button
              className="film-export"
              disabled={!source || busy}
              aria-label="Export MP4"
              onClick={() => download()}
            >
              <Download />
              Export
            </button>
          </div>
          <Link className="film-avatar" to="/settings" onClick={leave} aria-label="Settings">
            {name?.charAt(0) || 'A'}
          </Link>
        </div>
      </header>
      <nav inert={!!cursor} className="film-rail" aria-label="Editing tools">
        {(Object.keys(panels) as Panel[]).map((p) => {
          const Tool = panels[p];
          return (
            <button
              key={p}
              title={p}
              aria-label={p}
              aria-pressed={p === panel && !hideBin && !wide}
              onClick={() => {
                if (p === panel && !hideBin && !wide) bin(true);
                else open(p);
              }}
            >
              <Tool />
            </button>
          );
        })}
        <button
          className="agent-toggle"
          title="Toggle agent"
          aria-label="Toggle agent"
          onClick={() => {
            agent(!hideAgent);
            expand(false);
          }}
        >
          <PanelRight />
        </button>
        <Link title="Connectors" aria-label="Connectors" to="/connect" onClick={leave}>
          <Plug />
        </Link>
        <Link title="Settings" aria-label="Editor preferences" to="/settings" onClick={leave}>
          <Settings2 />
        </Link>
      </nav>
      <input
        hidden
        ref={input}
        type="file"
        aria-label="Import MP4"
        multiple
        accept="video/mp4"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void importFiles(files);
        }}
      />
      <section
        className="film-bin"
        data-panel={panel}
        inert={!!cursor}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void importFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <header>
          <Icon />
          <h2>{panel}</h2>
          {panel === 'Voiceover' ? (
            <span className="voice-budget">
              <Coins />
              {balance == null ? 'Local' : '$' + balance.toFixed(2)}
            </span>
          ) : panel === 'Library' ? (
            upload()
          ) : null}
        </header>
        <div key={panel} className="film-bin-content">
          {panel === 'Voiceover' ? (
            <Narration t={timeline} set={voiceover} busy={busy} src={voiceSrc} />
          ) : panel === 'Objects' ? (
            <Objects add={object} />
          ) : panel === 'AI Tools' || panel === 'B-Roll' ? (
            <Extras
              stock={panel === 'B-Roll'}
              library={library}
              importFiles={importFiles}
              place={place}
              analyze={analyze}
              selected={
                selected
                  ? 'Shot ' +
                    (current + 1) +
                    ' / ' +
                    library.find((f) => f.source === selected.source)?.name
                  : ''
              }
              configured={config.banana}
              locked={busy}
              leave={leave}
            />
          ) : panel === 'Templates' && !source ? (
            <button className="browse-templates" onClick={() => browse('Templates')}>
              Browse video templates
            </button>
          ) : !library.length || (!source && panel !== 'Library') ? (
            <div className="film-drop">
              <p>
                {busy
                  ? 'Opening clip…'
                  : library.length
                    ? 'Add a clip to start editing'
                    : 'Build your media library'}
              </p>
              {library.length ? (
                <button className="film-white" onClick={() => open('Library')}>
                  Open library
                </button>
              ) : (
                upload(true)
              )}
              <small>MP4 · up to 3 min and 63 MB</small>
            </div>
          ) : panel === 'Library' ? (
            <div className="film-library">
              <div className="bin-tools">
                <small>
                  {library.length} / 12 {drive ? 'in Drive' : 'on this device'}
                </small>
                <button disabled={busy} onClick={() => place(library)}>
                  <ListPlus />
                  Add all
                </button>
              </div>
              {library.map((item, i) => {
                const count = mediaClips(timeline).filter((c) => c.source === item.source).length;
                const used = recent.some(
                  (d) =>
                    d.id !== draftId &&
                    mediaClips(d.timeline).some(
                      (c) => c.source === item.source && d.ids[item.source] === item.id,
                    ),
                );
                return (
                  <article
                    key={item.id}
                    className="bin-item"
                    data-media={item.source}
                    draggable={!busy}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'copy';
                      e.dataTransfer.setData('application/x-runly-video', item.id);
                    }}
                  >
                    <button
                      className="bin-preview"
                      disabled={busy}
                      onClick={() => place([item])}
                      aria-label={'Add ' + item.name + ' to timeline'}
                      title="Drag to a cut or click to append"
                    >
                      <video muted playsInline preload="metadata" src={item.src + '#t=0.01'} />
                      <small>{i + 1}</small>
                      <time>{timecode(item.frames)}</time>
                      <i>
                        <Plus />
                      </i>
                    </button>
                    <footer>
                      <div>
                        <span title={item.name}>{item.name}</span>
                        <small>
                          {count ? 'On timeline' + (count > 1 ? ' x' + count : '') : 'Library only'}
                        </small>
                      </div>
                      <button
                        className="add-layer"
                        disabled={busy || !source || (timeline.videoLayers?.length ?? 0) >= 12}
                        title="Add picture-in-picture at playhead"
                        aria-label={'Add ' + item.name + ' as video layer'}
                        onClick={() => addVideoLayer(item)}
                      >
                        <Layers />
                      </button>
                      <button
                        disabled={busy || !!count || used}
                        aria-label={'Remove ' + item.name + ' from library'}
                        title={
                          used
                            ? 'Used in another project'
                            : count
                              ? 'Remove from timeline first'
                              : 'Remove from library'
                        }
                        onClick={() => confirmRemove(item)}
                      >
                        <Trash2 />
                      </button>
                    </footer>
                  </article>
                );
              })}
              {source && !drive && (
                <button
                  className="film-store"
                  title="Save to conversation"
                  aria-label="Save to conversation"
                  disabled={!source || busy}
                  onClick={() => {
                    save('');
                    pick('');
                    report('');
                    chatList([]);
                    loadingChats(true);
                    exporting(true);
                    void api('/chats')
                      .then((rows) =>
                        chatList(
                          rows.filter(
                            (c: { owner_id: string; archived?: boolean }) =>
                              c.owner_id === user.id && !c.archived,
                          ),
                        ),
                      )
                      .catch((e) => report(e.message))
                      .finally(() => loadingChats(false));
                  }}
                >
                  <Save /> Save to conversation
                </button>
              )}
            </div>
          ) : panel === 'Templates' ? (
            <div className="film-looks">
              <p>Choose a visual preset to start a separate video project.</p>
              <button className="browse-templates" onClick={() => browse('Templates')}>
                Browse video templates <ChevronRight />
              </button>
            </div>
          ) : panel === 'Shots' && selected ? (
            <fieldset disabled={busy} className="film-shots" data-edit="shot">
              <div className="shot-list">
                {timeline.clips.map((c, i) => (
                  <button
                    key={i}
                    data-shot={i}
                    aria-pressed={current === i}
                    onClick={() => {
                      selectShot(i);
                      seek(timeline.clips.slice(0, i).reduce((a, c) => a + clipFrames(c), 0));
                    }}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <strong>{library.find((v) => v.source === selected.source)?.name}</strong>
              <div className="shot-controls">
                <button
                  aria-label="Move shot earlier"
                  disabled={!current}
                  onClick={() => manage('left')}
                >
                  <ChevronLeft />
                </button>
                <button aria-label="Duplicate shot" onClick={() => manage('copy')}>
                  <Copy />
                </button>
                <button aria-label="Remove shot" onClick={() => manage('remove')}>
                  <Trash2 />
                </button>
                <button
                  aria-label="Move shot later"
                  disabled={current === timeline.clips.length - 1}
                  onClick={() => manage('right')}
                >
                  <ChevronRight />
                </button>
              </div>
              <p>Playback speed</p>
              <div className="shot-controls">
                {([0.5, 1, 1.5, 2] as const).map((speed) => (
                  <button
                    key={speed}
                    aria-pressed={(selected.speed ?? 1) === speed}
                    onClick={() => perform({ op: 'shot', index: current, speed })}
                  >
                    {speed}x
                  </button>
                ))}
              </div>
              <p>Framing</p>
              <div className="shot-controls">
                {['Fit', 'Fill'].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={!!selected.fill === !!i}
                    onClick={() => perform({ op: 'shot', index: current, fill: !!i })}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <label>
                Clip volume {selected.volume ?? 100}%
                <input
                  aria-label="Clip volume"
                  type="range"
                  min={0}
                  max={200}
                  value={selected.volume ?? 100}
                  onChange={(e) =>
                    patch({
                      clips: timeline.clips.map((c, i) =>
                        i === current ? { ...c, volume: +e.target.value } : c,
                      ),
                    })
                  }
                />
              </label>
            </fieldset>
          ) : (
            <fieldset disabled={busy}>
              {(panel === 'Trim' || panel === 'Subtitles' || panel === 'Layers') && ranges}
              {panel === 'Trim' && (
                <>
                  <button onClick={() => perform({ op: 'trim', start, end })}>Keep range</button>
                  <button onClick={() => perform({ op: 'cut', start, end })}>Delete range</button>
                  <button
                    onClick={() =>
                      perform({ op: 'split', at: (player.current?.getCurrentFrame() || 0) / fps })
                    }
                  >
                    Split at playhead
                  </button>
                  <p>
                    Press I or O to mark a range, S to split, and the arrow keys to step one frame.
                  </p>
                </>
              )}
              {panel === 'Audio' && (
                <>
                  <label data-edit="volume">
                    Volume · {Math.round(timeline.gain * 100)}%
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={Math.round(timeline.gain * 100)}
                      onFocus={() => {
                        setRedo([]);
                        setUndo((old) => [...old.slice(-29), timeline]);
                      }}
                      onChange={(e) => setTimeline({ ...timeline, gain: +e.target.value / 100 })}
                    />
                  </label>
                  <button onClick={() => perform({ op: 'pauses' })}>Cut quiet sections</button>
                  <p>
                    FFmpeg detects gaps longer than 0.6 seconds. This sends the clip to Runly for
                    processing.
                  </p>
                </>
              )}
              {panel === 'Transitions' && (
                <label data-edit="fade">
                  Fade through black · {seconds(timeline.fade).toFixed(1)}s
                  <input
                    type="range"
                    min="0"
                    max="60"
                    step="3"
                    value={timeline.fade}
                    onFocus={() => {
                      setRedo([]);
                      setUndo((old) => [...old.slice(-29), timeline]);
                    }}
                    onChange={(e) => setTimeline({ ...timeline, fade: +e.target.value })}
                  />
                </label>
              )}
              {panel === 'Subtitles' && (
                <>
                  <input
                    placeholder="Caption for selected range"
                    maxLength={80}
                    value={caption}
                    onChange={(e) => text(e.target.value)}
                  />
                  <button
                    data-edit="caption"
                    disabled={!caption.trim()}
                    onClick={() => perform({ op: 'caption', text: caption, start, end })}
                  >
                    Add caption
                  </button>
                  {timeline.captions.map((c) => (
                    <button
                      key={c.start}
                      onClick={() => {
                        selectRange(c.start / fps, c.end / fps);
                        player.current?.seekTo(c.start);
                        text(c.text);
                        change({ ...timeline, captions: timeline.captions.filter((a) => a !== c) });
                        selectRange(c.start / fps, c.end / fps);
                      }}
                    >
                      Remove · {timecode(c.start)} · {c.text}
                    </button>
                  ))}
                </>
              )}
              {panel === 'Layers' && !!timeline.videoLayers?.length && (
                <section className="video-layer-controls">
                  <h3>Video overlays</h3>
                  {timeline.videoLayers.map((layer, i) => {
                    const file = library.find((item) => item.source === layer.source);
                    return (
                      <article key={i}>
                        <div className="video-layer-heading">
                          <span title={file?.name}>
                            V{i + 2} · {file?.name ?? 'Video'}
                          </span>
                          <button
                            type="button"
                            aria-label={'Remove video layer ' + (i + 1)}
                            onClick={() =>
                              patch({
                                videoLayers: timeline.videoLayers?.filter(
                                  (_, index) => index !== i,
                                ),
                              })
                            }
                          >
                            <Trash2 />
                          </button>
                        </div>
                        <label>
                          Position
                          <select
                            value={layer.corner}
                            onChange={(e) => updateVideoLayer(i, { corner: +e.target.value })}
                          >
                            {['Bottom right', 'Bottom left', 'Top right', 'Top left'].map(
                              (label, corner) => (
                                <option key={label} value={corner}>
                                  {label}
                                </option>
                              ),
                            )}
                          </select>
                        </label>
                        <label>
                          Start on timeline (s)
                          <input
                            type="number"
                            min={0}
                            max={seconds(total - (layer.end - layer.start))}
                            step={1 / fps}
                            value={seconds(layer.at)}
                            onChange={(e) =>
                              updateVideoLayer(i, {
                                at: Math.max(
                                  0,
                                  Math.min(
                                    total - (layer.end - layer.start),
                                    Math.round(Number(e.target.value) * fps),
                                  ),
                                ),
                              })
                            }
                          />
                        </label>
                        <label>
                          Duration (s)
                          <input
                            type="number"
                            min={0.1}
                            max={seconds(
                              Math.min((file?.frames ?? layer.end) - layer.start, total - layer.at),
                            )}
                            step={1 / fps}
                            value={seconds(layer.end - layer.start)}
                            onChange={(e) =>
                              updateVideoLayer(i, {
                                end:
                                  layer.start +
                                  Math.max(
                                    3,
                                    Math.min(
                                      (file?.frames ?? layer.end) - layer.start,
                                      total - layer.at,
                                      Math.round(Number(e.target.value) * fps),
                                    ),
                                  ),
                              })
                            }
                          />
                        </label>
                      </article>
                    );
                  })}
                </section>
              )}
              <Finishing
                selection={selection}
                choose={chooseLayer}
                panel={panel}
                t={timeline}
                player={player}
                range={[start, end]}
                patch={patch}
                seek={seek}
              />
            </fieldset>
          )}
        </div>
      </section>
      <section
        className="film-canvas"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e)}
      >
        {hideBin && !wide && (
          <button title="Show library" onClick={() => open('Library')}>
            <PanelLeft />
          </button>
        )}
        <div
          className="film-player"
          data-move={panel === 'Layers' && !busy}
          onPointerDownCapture={(e) => {
            if (busy || panel !== 'Layers' || e.button !== 0) return;
            const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-overlay]');
            if (!hit) return;
            e.preventDefault();
            e.stopPropagation();
            const index = Number(hit.dataset.overlay),
              l = timeline.layers[index];
            player.current?.pause();
            chooseLayer(index);
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { index, x: l.x, y: l.y, px: e.clientX, py: e.clientY, first: true };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
            const x = clamp(d.x + ((e.clientX - d.px) * 100) / rect.width);
            const y = clamp(d.y + ((e.clientY - d.py) * 100) / rect.height);
            const cur = timeline.layers[d.index];
            if (!cur || (cur.x === x && cur.y === y)) return;
            patch(
              { layers: timeline.layers.map((l, i) => (i === d.index ? { ...l, x, y } : l)) },
              d.first,
            );
            d.first = false;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          style={{
            aspectRatio: size.join('/'),
            width: 'min(100cqw, ' + (100 * size[0]) / size[1] + 'cqh)',
          }}
        >
          {!source && (
            <button
              className="empty-cut"
              onClick={() => (library.length ? open('Library') : input.current?.click())}
            >
              <Film />
              <span>Drop video here</span>
            </button>
          )}
          {source && (
            <Player
              ref={player}
              component={Cut}
              inputProps={playerProps}
              durationInFrames={total}
              compositionWidth={size[0]}
              compositionHeight={size[1]}
              fps={fps}
              clickToPlay={panel !== 'Layers'}
              style={{ width: '100%', height: '100%' }}
            />
          )}
        </div>
      </section>
      <FilmTimeline
        remove={removeSelection}
        timeline={timeline}
        player={player}
        marks={marks}
        loaded={!!source}
        files={library}
        drop={drop}
        inspect={(i) => {
          selectShot(i);
          open('Shots');
        }}
        busy={busy || !!home || !!remove || saveDialog}
        wide={wide}
        expand={() => expand(!wide)}
        range={[start, end]}
        select={selectRange}
        perform={perform}
        subtitles={() => open('Subtitles')}
        videoLayer={() => {
          open('Layers');
          chooseLayer(-1);
        }}
        layer={(i) => {
          open('Layers');
          chooseLayer(i);
        }}
      />
      <aside className="film-agent">
        <h2>Agent</h2>
        <div className="film-agent-body">
          <h3>{name ? 'Let’s edit, ' + name : 'Let’s edit'}</h3>
          {status && <p role="status">{status}</p>}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void perform();
          }}
        >
          <textarea
            disabled={busy}
            aria-label="Editing instructions"
            value={prompt}
            onChange={(e) => ask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (prompt.trim() && library.length) void perform();
              }
            }}
            placeholder={
              source
                ? 'Try "add clip 2, then trim to 10 seconds"'
                : 'Try "add all clips then apply Cinema"'
            }
            maxLength={2000}
          />
          <div>
            <button type="button" title="Upload video" onClick={() => input.current?.click()}>
              <Plus />
            </button>
            <button
              type="button"
              disabled={!source}
              title="Insert playhead time"
              onClick={() =>
                ask(prompt + ' ' + seconds(player.current?.getCurrentFrame() || 0) + 's ')
              }
            >
              <AtSign />
            </button>
            <Dictation append={(words) => ask(prompt + ' ' + words)} disabled={busy} />
            <button disabled={!library.length || busy || !prompt.trim()} aria-label="Apply edits">
              <ArrowUp />
            </button>
          </div>
        </form>
      </aside>
      {error && !saveDialog && (
        <div className="film-notice" role="alert">
          {error}
          <button onClick={() => report('')}>Dismiss</button>
        </div>
      )}
      {home && (
        <FilmHome
          initial={home}
          select={showHome}
          busyEditor={busy || !ready}
          message={error || status}
          uploadFiles={(f) => importFiles(f)}
          add={(f) => place([f])}
          removeAsset={confirmRemove}
          saveAs={async (d, name, copy) => {
            const id = copy ? crypto.randomUUID() : d.id;
            const saved = await store.save(d.timeline, library, id, name);
            list((old) => [saved, ...old.filter((v) => v.id !== id)]);
            if (id === draftId) rename(name);
          }}
          drive={!!drive}
          drafts={recent}
          files={library}
          active={draftId}
          open={resume}
          forget={async (d) => {
            await store.forget(d.id);
            list((old) => old.filter((x) => x.id !== d.id));
          }}
          look={async (name) => {
            const style = filmStyle.parse(applyEdit(initial(300), { op: 'template', name }));
            await resume(undefined, { name, timeline: emptyDraft({ ...initial(300), ...style }) });
          }}
          t={timeline}
          leave={leave}
          apply={async (name, style) => {
            await resume(undefined, { name, timeline: emptyDraft({ ...initial(300), ...style }) });
          }}
        />
      )}
      {remove && (
        <Modal title="Remove from library?" close={() => confirmRemove(undefined)}>
          <p>
            Remove {remove.name} from {drive ? 'Drive' : 'this browser'}? This also clears undo
            history for edits using this file. Original files stay untouched.
          </p>
          <button className="button" onClick={() => confirmRemove(undefined)}>
            Cancel
          </button>
          <button
            className="button primary"
            onClick={async () => {
              try {
                await store.remove(remove);
                items((l) => l.filter((f) => f !== remove));
                URL.revokeObjectURL(remove.src);
                links.current.delete(remove.src);
                const uses = (t: Timeline) => mediaClips(t).some((c) => c.source === remove.source);
                if (undo.some(uses)) setUndo([]);
                if (redo.some(uses)) setRedo([]);
              } catch {
                report('Could not remove this clip.');
              } finally {
                confirmRemove(undefined);
              }
            }}
          >
            Remove
          </button>
        </Modal>
      )}
      {saveDialog && (
        <Modal title="Save to conversation" close={() => !busy && exporting(false)}>
          <div className="film-save">
            <div className="save-file">
              <span>{saved ? <CheckCircle2 /> : <Film />}</span>
              <div>
                <strong>{movieName}</strong>
                <small>
                  MP4 · {timecode(total)} · {size[0]} × {size[1]}
                </small>
              </div>
            </div>
            {error && <ErrorNotice message={error} />}
            {saved ? (
              <>
                <p>Your MP4 is saved in the conversation.</p>
                <Link onClick={leave} className="button primary" to={'/connect?media=' + saved}>
                  Review in Connectors
                </Link>
              </>
            ) : (
              <>
                <span className="save-label">Destination conversation</span>
                {loading ? (
                  <p role="status">Loading conversations...</p>
                ) : chats.length ? (
                  <Choice
                    label="Save in conversation"
                    menuClass="film-menu"
                    value={chat}
                    change={pick}
                    options={chats.map((c) => [c.id, c.name])}
                  >
                    <span>{chats.find((c) => c.id === chat)?.name || 'Choose a conversation'}</span>
                  </Choice>
                ) : (
                  <Link onClick={leave} to="/workspace">
                    Start a conversation first
                  </Link>
                )}
                <button
                  aria-busy={busy}
                  disabled={busy || !chat}
                  className="button primary"
                  onClick={() => download(chat)}
                >
                  {busy ? (
                    <>
                      <LoaderCircle className="player-spin" />
                      Rendering MP4…
                    </>
                  ) : (
                    <>
                      <Save />
                      Save MP4
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {cursor && (
        <div
          className="film-pointer"
          data-pressing={!!cursor.pressing}
          aria-hidden
          style={{ transform: 'translate(' + cursor.x + 'px,' + cursor.y + 'px)' }}
        >
          <MousePointer2 fill="currentColor" />
          <span>{cursor.label}</span>
        </div>
      )}
    </div>
  );
}
