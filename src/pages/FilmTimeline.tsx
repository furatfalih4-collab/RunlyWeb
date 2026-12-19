import { TimelineSelection } from './TimelineSelection';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlayerRef } from '@remotion/player';
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Scissors,
  Pause,
  Play,
  Trash2,
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  VolumeX,
  Volume2,
  AudioLines,
  ScanLine,
} from 'lucide-react';
import {
  clipFrames,
  type LibraryItem,
  fps,
  lengthOf,
  type Timeline,
  type Edit,
} from '../../shared/edit';

export function timecode(f: number) {
  const s = Math.floor(f / fps);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
type Props = {
  timeline: Timeline;
  remove: (ids: Set<string>) => void;
  marks: number[];
  files: LibraryItem[];
  drop: (e: React.DragEvent, index?: number) => void;
  inspect: (i: number) => void;
  player: RefObject<PlayerRef | null>;
  loaded: boolean;
  busy: boolean;
  wide: boolean;
  expand: () => void;
  range: [number, number];
  select: (a: number, b: number) => void;
  perform: (e: Edit) => void;
  subtitles: () => void;
  layer: (index: number) => void;
  videoLayer: () => void;
};
export function FilmTimeline({
  timeline: t,
  marks,
  files,
  drop,
  inspect,
  remove,
  player,
  loaded,
  busy,
  wide,
  expand,
  range,
  select,
  perform,
  subtitles,
  layer,
  videoLayer,
}: Props) {
  const [playing, play] = useState(false),
    [zoom, setZoom] = useState(1);
  const length = lengthOf(t) || 300,
    head = useRef<HTMLDivElement>(null),
    clock = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const start = () => play(true),
      stop = () => play(false);
    const grid = area.current,
      scroller = grid?.parentElement;
    let width = 0;
    const size = () => {
      width = grid?.clientWidth || 0;
      draw();
    };
    const observer = new ResizeObserver(size);
    if (grid) observer.observe(grid);
    function draw() {
      const n = player.current?.getCurrentFrame() || 0;
      if (head.current)
        head.current.style.transform =
          'translate3d(' + Math.max(0, Math.min(width - 2, (width * n) / length)) + 'px,0,0)';
      head.current?.parentElement
        ?.querySelector('[role=slider]')
        ?.setAttribute('aria-valuenow', String(n));
      if (clock.current && clock.current.textContent !== timecode(n))
        clock.current.textContent = timecode(n);
      if (p?.isPlaying() && n % 6 === 0) reveal();
    }
    function reveal() {
      if (!scroller || !grid) return;
      const x = ((p?.getCurrentFrame() || 0) / length) * grid.clientWidth;
      if (x < scroller.scrollLeft || x >= scroller.scrollLeft + scroller.clientWidth - 1)
        scroller.scrollLeft = Math.max(0, x - scroller.clientWidth * 0.25);
    }
    p.addEventListener('seeked', reveal);
    p.addEventListener('play', start);
    p.addEventListener('pause', stop);
    p.addEventListener('ended', stop);
    p.addEventListener('frameupdate', draw);
    size();
    return () => {
      observer.disconnect();
      p.removeEventListener('seeked', reveal);
      p.removeEventListener('play', start);
      p.removeEventListener('pause', stop);
      p.removeEventListener('ended', stop);
      p.removeEventListener('frameupdate', draw);
    };
  }, [length, player, loaded]);
  function seek(x: number) {
    const box = area.current!.getBoundingClientRect();
    player.current?.seekTo(
      Math.max(0, Math.min(length - 1, Math.round(((x - box.left) * length) / box.width))),
    );
  }
  const ticks = Math.round(10 * zoom);
  let offset = 0;
  return (
    <section className="film-timeline" inert={busy}>
      <div className="film-transport">
        <div>
          <button
            disabled={!loaded || busy}
            title="Keep selected range"
            data-edit="trim"
            onClick={() => perform({ op: 'trim', start: range[0], end: range[1] })}
          >
            <ScanLine />
          </button>
          <button disabled={!loaded} title="Go to start" onClick={() => player.current?.seekTo(0)}>
            <ArrowLeftToLine />
          </button>
          <button
            disabled={!loaded}
            title="Go to end"
            onClick={() => player.current?.seekTo(length - 1)}
          >
            <ArrowRightToLine />
          </button>
          <button
            disabled={!loaded || busy}
            title="Split here"
            aria-label="Split here"
            data-edit="split"
            onClick={() =>
              perform({ op: 'split', at: (player.current?.getCurrentFrame() || 0) / fps })
            }
          >
            <Scissors />
          </button>
          <button
            disabled={!loaded || busy}
            title="Remove pauses"
            aria-label="Remove pauses"
            data-edit="pauses"
            onClick={() => perform({ op: 'pauses' })}
          >
            <AudioLines />
          </button>
          <button
            disabled={!loaded || busy}
            title="Remove selected range"
            data-edit="cut"
            onClick={() => perform({ op: 'cut', start: range[0], end: range[1] })}
          >
            <Trash2 />
          </button>
        </div>
        <div className="film-play">
          <span ref={clock}>0:00</span>
          <button
            disabled={!loaded}
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => player.current?.toggle()}
          >
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <span>{timecode(length)}</span>
        </div>
        <div>
          <button
            title="Zoom out"
            disabled={zoom <= 1}
            onClick={() => setZoom(Math.max(1, zoom - 0.5))}
          >
            <Minus />
          </button>
          <input
            type="range"
            aria-label="Timeline zoom"
            min="1"
            max="5"
            step=".5"
            value={zoom}
            onChange={(e) => setZoom(+e.target.value)}
          />
          <button
            title="Zoom in"
            disabled={zoom >= 5}
            onClick={() => setZoom(Math.min(5, zoom + 0.5))}
          >
            <Plus />
          </button>
          <button aria-label={wide ? 'Restore panels' : 'Expand canvas'} onClick={expand}>
            {wide ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div className="film-rows">
        <aside>
          <div>
            <span>
              {timecode(length)}:{String(length % fps).padStart(2, '0')}
            </span>
          </div>
          <div>
            <strong>V1</strong>Video
            <button
              aria-label={t.gain ? 'Mute' : 'Unmute'}
              disabled={!loaded || busy}
              onClick={() => perform({ op: 'volume', percent: t.gain ? 0 : 100 })}
            >
              {t.gain ? <Volume2 /> : <VolumeX />}
            </button>
          </div>
          <button disabled={!loaded} aria-label="Subtitle track" onClick={subtitles}>
            {t.captions.length ? 'Subtitles' : <Plus />}
          </button>
        </aside>
        <div className="film-scroll">
          <div
            ref={area}
            className="film-gridlines"
            style={{ width: zoom * 100 + '%', backgroundSize: 100 / ticks + '% 100%' }}
          >
            <div
              role="slider"
              aria-label="Playhead"
              aria-valuemin={0}
              aria-valuemax={length}
              aria-valuenow={0}
              tabIndex={0}
              className="film-ruler"
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  player.current?.seekTo(
                    Math.max(
                      0,
                      Math.min(
                        length - 1,
                        (player.current?.getCurrentFrame() || 0) +
                          (e.key === 'ArrowRight' ? 1 : -1),
                      ),
                    ),
                  );
                }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                seek(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX);
              }}
            >
              {Array.from({ length: ticks }, (_, i) => (
                <span key={i}>
                  {timecode((i * length) / ticks)}:
                  {String(Math.floor((i * length) / ticks) % fps).padStart(2, '0')}
                </span>
              ))}
            </div>
            <div
              className="film-track"
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.dataset.over = 'true';
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                  delete e.currentTarget.dataset.over;
              }}
              onDrop={(e) => {
                delete e.currentTarget.dataset.over;
                const clips = [...e.currentTarget.querySelectorAll('.film-clip')];
                const index = clips.findIndex((el) => {
                  const box = el.getBoundingClientRect();
                  return e.clientX < box.left + box.width / 2;
                });
                drop(e, index < 0 ? undefined : index);
              }}
            >
              {!loaded && <small>Drop clips here to start</small>}
              {loaded &&
                t.clips.map((c, i) => {
                  const a = offset,
                    b = offset + clipFrames(c);
                  offset = b;
                  return (
                    <button
                      key={i + ':' + c.source + ':' + c.start}
                      disabled={busy}
                      data-item={'clip:' + i}
                      className="film-clip"
                      style={{ flex: b - a }}
                      title={'Select clip ' + (i + 1)}
                      onClick={() => {
                        player.current?.pause();
                        inspect(i);
                        select(a / fps, b / fps);
                        player.current?.seekTo(a);
                      }}
                    >
                      {files.find((f) => f.source === c.source)?.name}{' '}
                      {(c.speed ?? 1) !== 1 ? c.speed + 'x' : ''} / {((b - a) / fps).toFixed(2)}s
                    </button>
                  );
                })}
              {loaded && (
                <span
                  style={{
                    left: ((range[0] * fps) / length) * 100 + '%',
                    width: ((Math.max(0, range[1] - range[0]) * fps) / length) * 100 + '%',
                  }}
                >
                  {(['start', 'end'] as const).map((edge, i) => (
                    <button
                      key={edge}
                      className={'fx-edge ' + edge}
                      title={'Drag range ' + edge}
                      aria-label={'Range ' + edge}
                      onPointerDown={(e) => {
                        player.current?.pause();
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                        const r = area.current!.getBoundingClientRect();
                        const f = Math.round((length * (e.clientX - r.left)) / r.width);
                        const pos = i
                          ? Math.min(length, Math.max(Math.round(range[0] * fps) + 3, f))
                          : Math.max(0, Math.min(Math.round(range[1] * fps) - 3, f));
                        select(i ? range[0] : pos / fps, i ? pos / fps : range[1]);
                        player.current?.seekTo(Math.min(length - 1, pos));
                      }}
                      onKeyDown={(e) => {
                        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const v = range[i] + (e.key === 'ArrowLeft' ? -1 : 1) / fps;
                        if (v < 0 || v > length / fps || (i ? v - range[0] : range[1] - v) < 0.1)
                          return;
                        select(i ? range[0] : v, i ? v : range[1]);
                      }}
                    />
                  ))}
                </span>
              )}
            </div>
            <div className="film-cues">
              {t.captions.map((c, i) => (
                <button
                  data-item={'caption:' + i}
                  key={c.start}
                  onClick={() => {
                    player.current?.seekTo(c.start);
                    subtitles();
                    select(c.start / fps, c.end / fps);
                  }}
                  style={{
                    left: (100 * c.start) / length + '%',
                    width: (100 * (c.end - c.start)) / length + '%',
                  }}
                >
                  {c.text}
                </button>
              ))}
            </div>
            {marks.map((at, i) => (
              <button
                className="beat-mark"
                key={i}
                aria-label={'Beat ' + (i + 1)}
                onClick={() => player.current?.seekTo(at)}
                style={{ left: (100 * at) / length + '%' }}
              />
            ))}
            {t.voice && (
              <div className="fx-track">
                <button
                  data-item="voice"
                  className="voice-track"
                  style={{
                    left: (100 * t.voice.start) / length + '%',
                    width: 100 * (1 - t.voice.start / length) + '%',
                  }}
                  onClick={() => player.current?.seekTo(t.voice!.start)}
                >
                  Voiceover / {t.voice.text}
                </button>
              </div>
            )}
            {t.keys.map((k) => (
              <button
                data-item={'key:' + k.frame}
                className="fx-key"
                title={'Keyframe at ' + (k.frame / fps).toFixed(2) + 's'}
                key={k.frame}
                style={{ left: (100 * k.frame) / length + '%' }}
                onClick={() => player.current?.seekTo(k.frame)}
              />
            ))}
            {(t.videoLayers ?? []).map((l, i) => (
              <div className="fx-track video-layer-track" key={'video-layer:' + i}>
                <button
                  data-item={'video-layer:' + i}
                  title="Picture-in-picture layer"
                  style={{
                    left: (100 * l.at) / length + '%',
                    width: (100 * (l.end - l.start)) / length + '%',
                  }}
                  onClick={() => {
                    player.current?.pause();
                    player.current?.seekTo(l.at);
                    videoLayer();
                  }}
                >
                  V{i + 2} · {files.find((f) => f.source === l.source)?.name ?? 'Video'}
                </button>
              </div>
            ))}
            {t.layers.map((l, i) => (
              <div className="fx-track" key={i}>
                <button
                  data-item={'layer:' + i}
                  onClick={() => {
                    layer(i);
                    player.current?.pause();
                    player.current?.seekTo(l.start);
                    select(l.start / fps, l.end / fps);
                  }}
                  style={{
                    left: (100 * l.start) / length + '%',
                    width: (100 * (l.end - l.start)) / length + '%',
                  }}
                >
                  {l.kind === 'Title' ? l.text : l.kind}
                </button>
              </div>
            ))}
            <div className="film-playhead" ref={head} />
            <TimelineSelection
              area={area}
              player={player}
              timeline={t}
              busy={busy}
              remove={remove}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
