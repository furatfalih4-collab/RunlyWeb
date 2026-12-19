import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  RefreshCw,
  Type,
  Shapes,
  AudioLines,
  ChevronRight,
  Download,
  ImagePlus,
  Music,
  Scissors,
  Search,
  Upload,
  WandSparkles,
} from 'lucide-react';
import { shapes, colors, polygon, type Shape } from '../../shared/objects';
import type { Timeline } from '../../shared/edit';
import { Choice } from '../design/Choice';
import { api, post } from '../api';
import type { Footage } from './filmLibrary';
import { timecode } from './FilmTimeline';

export async function getBlob(route: string, body: unknown) {
  const res = await fetch('/api/editor/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Error((await res.json()).error || 'Could not import this file.');
  return res.blob();
}
export function Objects({ add }: { add: (text: string, size: number, shape?: Shape) => void }) {
  return (
    <div className="film-extras objects">
      <small>
        <Type /> Text
      </small>
      {['Heading', 'Subheading', 'Body Text', 'Caption'].map((label, i) => (
        <button
          key={label}
          onClick={() => add(label, [9, 6, 4, 3][i])}
          style={{ fontSize: 16 - i }}
        >
          Add {label}
        </button>
      ))}
      <small>
        <Shapes /> Shapes
      </small>
      <div>
        {shapes.map((shape, i) => (
          <button
            key={shape}
            title={shape}
            aria-label={'Add ' + shape}
            onClick={() => add(shape, 5, shape)}
          >
            <i
              style={{
                background: colors[i],
                clipPath: polygon(shape),
                aspectRatio: shape === 'Line' ? '9' : shape === 'Pill' ? '2' : '1',
              }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
export function Narration({
  t,
  set,
  busy,
  src,
}: {
  t: Timeline;
  set: (v: Timeline['voice']) => void;
  busy: boolean;
  src?: string;
}) {
  const [text, script] = useState(t.voice?.text ?? ''),
    [voice, pick] = useState<NonNullable<Timeline['voice']>['voice']>(t.voice?.voice ?? 'slt'),
    [gain, level] = useState(t.voice?.gain ?? 1);
  return (
    <div className="film-extras narration">
      <small>
        Script content <span>{text.length} chars</span>
      </small>
      <textarea
        aria-label="Voiceover script"
        value={text}
        onChange={(e) => script(e.target.value)}
        maxLength={480}
        placeholder="Stay hungry, stay foolish."
      />
      <small>
        Voice actor{' '}
        <button
          title="Cycle voices"
          aria-label="Cycle voices"
          onClick={() => {
            const ids = Object.keys(voices) as (keyof typeof voices)[];
            pick(ids[(ids.indexOf(voice) + 1) % ids.length]);
          }}
        >
          <RefreshCw />
        </button>
      </small>
      <Choice
        label="Voice actor"
        menuClass="film-menu"
        options={Object.entries(voices)}
        value={voice}
        change={(v) => pick(v as typeof voice)}
      >
        {voices[voice]}
      </Choice>
      {t.voice && (
        <label>
          Voice level · {Math.round(gain * 100)}%
          <input
            type="range"
            min="0"
            max="2"
            step=".05"
            value={gain}
            onChange={(e) => level(+e.target.value)}
          />
        </label>
      )}
      <button
        className="generate-voice"
        disabled={busy || !text.trim()}
        onClick={() => set({ voice, text: text.trim(), gain, start: 0 })}
      >
        <WandSparkles />
        Generate voiceover
      </button>
      {t.voice && <p>Starts at the playhead. Speech beyond the edit is trimmed on export.</p>}
      {t.voice && (
        <>
          {src && <audio src={src} controls />}
          <button disabled={busy} onClick={() => set(undefined)}>
            Remove voiceover
          </button>
        </>
      )}
    </div>
  );
}
const voices = {
  slt: 'Sasha · US',
  awb: 'Alex · Scottish',
  rms: 'Ryan · US',
  kal: 'Kai · Classic',
  kal16: 'Kai · Clear',
};
type Stock = {
  url: string;
  link: string;
  name: string;
  poster: string;
  id: number;
  duration: number;
};
const tools = [
  ['AI Image Generator', 'Text or reference image', ImagePlus],
  ['Video Downloader', 'Import from URL', Download],
  ['Scene Splitter', 'Find cuts in a shot', Scissors],
  ['Silence Remover', 'Cut quiet passages', AudioLines],
  ['Beat Detector', 'Mark rhythm on the timeline', Music],
] as const;
async function base64(file: Blob) {
  if (file.size > 2000000) throw Error('Use a PNG under 2 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let result = '';
  for (let i = 0; i < bytes.length; i += 8192)
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(result);
}
export function Extras({
  stock,
  library,
  importFiles,
  place,
  analyze,
  selected,
  configured,
  locked,
  leave,
}: {
  stock: boolean;
  library: Footage[];
  importFiles: (files: File[]) => Promise<void>;
  place: (files: Footage[]) => void;
  analyze: (kind: 'scenes' | 'beats' | 'pauses') => void;
  selected: string;
  configured: boolean;
  locked: boolean;
  leave: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const [tool, open] = useState(-1),
    [q, query] = useState(''),
    [clips, results] = useState<Stock[]>([]),
    [url, change] = useState(''),
    [error, report] = useState(''),
    [busy, wait] = useState(false);
  const [prompt, setPrompt] = useState(''),
    [png, reference] = useState<File>(),
    [job, setJob] = useState<{ chat: string; id: string; complete: boolean }>();
  async function work(fn: () => Promise<void>) {
    if (busy || locked) return;
    report('');
    wait(true);
    try {
      await fn();
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function remote(src: string, name: string) {
    const file = await getBlob('import', { url: src });
    await importFiles([new File([file], name, { type: 'video/mp4' })]);
  }
  function search(s: string) {
    query(s);
    results([]);
    void work(async () => {
      const data = await api('/editor/stock?q=' + encodeURIComponent(s));
      if (!data.configured)
        throw Error(
          'Stock search needs a Pexels API key on the server. Your own footage is available below.',
        );
      results(data.clips);
      if (!data.clips.length) report('No stock clips found. Try a different search.');
    });
  }
  useEffect(() => {
    if (!job || job.complete) return;
    const timer = setInterval(async () => {
      try {
        const rows = await api('/chats/' + job.chat + '/jobs');
        const row = rows.find((r: { id: string }) => r.id === job.id);
        if (row?.status === 'completed') setJob({ ...job, complete: true });
        if (['failed', 'cancelled'].includes(row?.status)) {
          clearInterval(timer);
          report('Image generation stopped. Review the conversation for details.');
        }
      } catch {
        clearInterval(timer);
        report('Check your conversation for the image.');
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [job]);
  const matches = library.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="film-extras">
      {stock ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) search(q);
            }}
          >
            <input
              type="search"
              maxLength={60}
              value={q}
              aria-label="Search B-roll"
              onChange={(e) => query(e.target.value)}
              placeholder="Search assets..."
            />
            <button aria-label="Search stock">
              <Search />
            </button>
          </form>
          <div className="film-pills">
            {['Nature', 'Tech', 'Cities', 'People'].map((s) => (
              <button key={s} onClick={() => search(s)}>
                {s}
              </button>
            ))}
          </div>
          <a href="https://www.pexels.com/" target="_blank" rel="noreferrer">
            Stock by Pexels
          </a>
          <div className="stock-grid">
            {clips.map((c) => (
              <div key={c.id}>
                <button onClick={() => work(() => remote(c.url, 'Stock ' + c.id + '.mp4'))}>
                  <img src={c.poster} alt={c.name} loading="lazy" />
                  <time>{c.duration}s +</time>
                </button>
                <a href={c.link} target="_blank" rel="noreferrer">
                  {c.name}
                </a>
              </div>
            ))}
          </div>
          <small>Your footage</small>
          <div className="stock-grid">
            {matches.map((f) => (
              <button key={f.id} title={f.name} onClick={() => place([f])}>
                <video muted playsInline src={f.src + '#t=0.01'} preload="metadata" />
                <time>{timecode(f.frames)} +</time>
              </button>
            ))}
          </div>
          {!matches.length && (
            <p>Upload videos to Library or clear the search to see your footage.</p>
          )}
        </>
      ) : tool < 0 ? (
        <>
          {tools.map(([label, note, Icon], i) => (
            <button
              key={label}
              className="ai-tool"
              onClick={() => {
                open(i);
                report('');
              }}
            >
              <i>
                <Icon />
              </i>
              <span>
                {label}
                <p>{note}</p>
              </span>
              <ChevronRight />
            </button>
          ))}
        </>
      ) : (
        <>
          <button
            onClick={() => {
              open(-1);
              report('');
            }}
          >
            All tools
          </button>
          <strong>{tools[tool][0]}</strong>
          {tool === 0 ? (
            <>
              <textarea
                value={prompt}
                maxLength={2000}
                placeholder="Describe the image"
                onChange={(e) => setPrompt(e.target.value)}
              />
              <label className="film-file">
                <Upload />
                {png?.name || 'Reference PNG'}
                <input
                  hidden
                  type="file"
                  accept="image/png"
                  onChange={(e) => reference(e.target.files?.[0])}
                />
              </label>
              {png && <button onClick={() => reference(undefined)}>Remove reference</button>}
              <button
                disabled={busy || !configured || !prompt.trim() || (!!job && !job.complete)}
                onClick={() =>
                  work(async () => {
                    const chat = await post('/chats', { name: prompt.slice(0, 60) });
                    const image = png
                      ? await post('/projects/' + chat.project_id + '/reference', {
                          chatId: chat.id,
                          name: png.name,
                          base64: await base64(png),
                        })
                      : null;
                    const j = await post('/chats/' + chat.id + '/jobs', {
                      kind: 'image',
                      prompt,
                      config: { ratio: 'landscape', imageSize: '1K', referenceJobId: image?.id },
                    });
                    setJob({ id: j.id, chat: chat.id, complete: false });
                  })
                }
              >
                Generate using Runly budget
              </button>
              {!configured && <p>Gemini is not connected. You can still import a PNG.</p>}
              {job && (
                <Link to={'/chat/' + job.chat} onClick={leave}>
                  Open generation in chat
                </Link>
              )}
              {job?.complete && <img src={'/api/media/' + job.id} alt="Generated image" />}
              {(png || job?.complete) && (
                <button
                  onClick={() =>
                    work(async () => {
                      const image = job?.complete
                        ? await (await fetch('/api/media/' + job.id)).blob()
                        : png!;
                      const video = await getBlob('still', { png: await base64(image) });
                      await importFiles([new File([video], 'Still.mp4', { type: 'video/mp4' })]);
                    })
                  }
                >
                  Save 4s still to library
                </button>
              )}
            </>
          ) : tool === 1 ? (
            <>
              <input
                type="url"
                placeholder="https://…/clip.mp4"
                value={url}
                onChange={(e) => change(e.target.value)}
              />
              <p>
                Direct MP4s from Pexels, Pixabay CDN, Wikimedia, NASA or Google Cloud Storage. Use
                footage you have rights to edit.
              </p>
              <button
                disabled={busy || !url}
                onClick={() => work(() => remote(url, 'Imported.mp4'))}
              >
                Import to library
              </button>
            </>
          ) : (
            <>
              <p>{selected || 'Choose a shot on the timeline first.'}</p>
              <button
                disabled={locked || !selected}
                onClick={() => analyze(tool === 2 ? 'scenes' : tool === 3 ? 'pauses' : 'beats')}
              >
                {tool === 2
                  ? 'Split at scene changes'
                  : tool === 3
                    ? 'Remove pauses from edit'
                    : 'Detect beats'}
              </button>
            </>
          )}
        </>
      )}
      {(busy || locked) && <p role="status">Working…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
