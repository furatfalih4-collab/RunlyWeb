import { useState, useRef, useEffect, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Diamond,
  FlipHorizontal2,
  FlipVertical2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { PlayerRef } from '@remotion/player';
import { fps, lengthOf, type Timeline } from '../../shared/edit';
import {
  cameraAt,
  neutralCamera,
  neutralGrade,
  styleGrade,
  type Grade,
  type Overlay,
  type Camera,
} from '../../shared/finishing';
import { timecode } from './FilmTimeline';
const looks: Record<string, Grade> = {
  Original: neutralGrade,
  Mono: { ...neutralGrade, contrast: 118, saturation: 0 },
  Soft: { ...neutralGrade, brightness: 112, contrast: 86, saturation: 84 },
  Vivid: { ...neutralGrade, contrast: 110, saturation: 134 },
  Noir: { ...neutralGrade, brightness: 80, contrast: 142, saturation: 0 },
  Matte: { ...neutralGrade, brightness: 97, contrast: 79, saturation: 68 },
};
type Props = {
  t: Timeline;
  selection: number;
  choose: (i: number) => void;
  panel: string;
  player: RefObject<PlayerRef | null>;
  patch: (p: Partial<Timeline>, remember?: boolean) => void;
  range: [number, number];
  seek: (frame: number) => void;
};
function Slider({
  label,
  value,
  max = 100,
  min = 0,
  unit = '%',
  set,
}: {
  label: string;
  value: number;
  max?: number;
  min?: number;
  unit?: string;
  set: (n: number, first: boolean) => void;
}) {
  const active = useRef(false);
  return (
    <label className="fx-slider">
      <span>
        {label}
        <output>
          {value}
          {unit}
        </output>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onPointerDown={() => {
          active.current = false;
        }}
        onPointerUp={() => {
          active.current = false;
        }}
        onBlur={() => {
          active.current = false;
        }}
        onKeyUp={() => {
          active.current = false;
        }}
        onChange={(e) => {
          set(+e.target.value, !active.current);
          active.current = true;
        }}
      />
    </label>
  );
}
const colors = ['#ffffff', '#161620', '#ffbc59', '#fd7068', '#a29af7', '#56d9d7'];
function Palette({ value, set }: { value: string; set: (color: string) => void }) {
  return (
    <div className="fx-colors">
      {colors.map((c) => (
        <button
          type="button"
          key={c}
          title={c}
          aria-pressed={c === value}
          style={{ background: c }}
          onClick={() => set(c)}
        />
      ))}
    </div>
  );
}
export function Finishing({ t, panel, player, patch, range, seek, selection, choose }: Props) {
  const index = selection < 0 ? t.layers.length - 1 : Math.min(selection, t.layers.length - 1);
  const current = t.layers[index];
  const n = lengthOf(t);
  const [at, frame] = useState(() => player.current?.getCurrentFrame() || 0);
  useEffect(() => {
    if (panel !== 'Motion') return;
    const p = player.current;
    if (!p) return;
    const sync = () => frame(p.getCurrentFrame());
    sync();
    p.addEventListener('seeked', sync);
    p.addEventListener('pause', sync);
    p.addEventListener('ended', sync);
    return () => {
      p.removeEventListener('seeked', sync);
      p.removeEventListener('pause', sync);
      p.removeEventListener('ended', sync);
    };
  }, [panel, player, n]);
  const pos = Math.max(0, Math.min(n - 1, at));
  const cam = cameraAt(t, pos);
  const key = t.keys.find((k) => k.frame === pos);
  const full = !key && t.keys.length >= 12;
  function setCamera(c: Partial<Camera>, first = true, add = false) {
    player.current?.pause();
    const values = {
      zoom: Math.round(cam.zoom),
      x: Math.round(cam.x),
      y: Math.round(cam.y),
      angle: Math.round(cam.angle),
      ...c,
    };
    if (!t.keys.length && !add) return patch({ camera: values }, first);
    if (!full)
      patch(
        {
          keys: [...t.keys.filter((k) => k.frame !== pos), { ...values, frame: pos }].sort(
            (a, b) => a.frame - b.frame,
          ),
        },
        first,
      );
  }
  const edit = (p: Partial<Overlay>, first = true) =>
    patch({ layers: t.layers.map((l, i) => (i === index ? { ...l, ...p } : l)) }, first);
  function add(kind: Overlay['kind']) {
    const start = Math.min(n - 1, Math.max(0, Math.round(range[0] * fps))),
      end = Math.max(start + 1, Math.min(n, Math.round(range[1] * fps)));
    const layer: Overlay = {
      kind,
      start,
      end,
      text: 'Your title',
      color: kind === 'Box' ? '#56d9d7' : '#ffffff',
      opacity: 100,
      x: 50,
      y: 50,
      width: 46,
      height: 19,
      size: 7,
      plate: false,
      enter: 'Still',
    };
    choose(t.layers.length);
    patch({ layers: [...t.layers, layer] });
    seek(start);
  }
  function move(to: number) {
    const layers = t.layers.slice();
    layers.splice(index, 1);
    layers.splice(to, 0, current);
    patch({ layers });
    choose(to);
  }
  if (panel === 'Color')
    return (
      <>
        <div className="fx-looks">
          {Object.entries(looks).map(([name, g]) => (
            <button
              key={name}
              onClick={() => patch({ grade: g })}
              aria-pressed={Object.entries(g).every(([k, v]) => t.grade[k as keyof Grade] === v)}
            >
              <i style={{ filter: styleGrade(g, 150) }} />
              {name}
            </button>
          ))}
        </div>
        {(['brightness', 'contrast', 'saturation', 'blur'] as const).map((k) => (
          <Slider
            key={k}
            label={k[0].toUpperCase() + k.slice(1)}
            value={t.grade[k]}
            max={k === 'blur' ? 12 : 200}
            unit={k === 'blur' ? '' : '%'}
            set={(v, f) => patch({ grade: { ...t.grade, [k]: v } }, f)}
          />
        ))}
        <button onClick={() => patch({ grade: neutralGrade })}>
          <RotateCcw />
          Reset color
        </button>
      </>
    );
  if (panel === 'Motion')
    return (
      <>
        <div className="fx-pair">
          <button onClick={() => patch({ mirrorX: !t.mirrorX })} aria-pressed={t.mirrorX}>
            <FlipHorizontal2 /> Flip X
          </button>
          <button onClick={() => patch({ mirrorY: !t.mirrorY })} aria-pressed={t.mirrorY}>
            <FlipVertical2 /> Flip Y
          </button>
        </div>
        <button
          disabled={full}
          onClick={() =>
            key
              ? patch({
                  keys: t.keys.filter((k) => k.frame !== pos),
                  camera: {
                    ...cam,
                    zoom: Math.round(cam.zoom),
                    x: Math.round(cam.x),
                    y: Math.round(cam.y),
                    angle: Math.round(cam.angle),
                  },
                })
              : setCamera({}, true, true)
          }
        >
          <Diamond fill={key ? 'currentColor' : 'none'} />
          {key ? 'Remove' : 'Add'} keyframe
        </button>
        {!!t.keys.length && (
          <div className="fx-pair">
            {t.keys.map((k) => (
              <button
                key={k.frame}
                onClick={() => {
                  frame(k.frame);
                  seek(k.frame);
                }}
                aria-pressed={k === key}
              >
                {timecode(k.frame)}.{String(k.frame % fps).padStart(2, '0')}
              </button>
            ))}
          </div>
        )}
        <p>
          {t.keys.length
            ? 'Scrub to a new time and adjust a value to animate it.'
            : 'Set a keyframe to animate between two views.'}
        </p>
        <fieldset disabled={full}>
          <Slider
            label="Scale"
            value={Math.round(cam.zoom)}
            min={100}
            max={250}
            set={(zoom, f) => setCamera({ zoom }, f)}
          />
          <Slider label="Focus X" value={Math.round(cam.x)} set={(x, f) => setCamera({ x }, f)} />
          <Slider label="Focus Y" value={Math.round(cam.y)} set={(y, f) => setCamera({ y }, f)} />
          <Slider
            label="Rotation"
            value={Math.round(cam.angle)}
            unit="°"
            min={-180}
            max={180}
            set={(angle, f) => setCamera({ angle }, f)}
          />
        </fieldset>
        <button aria-pressed={t.ease} onClick={() => patch({ ease: !t.ease })}>
          {t.ease ? 'Smooth easing' : 'Linear motion'}
        </button>
        <button
          onClick={() => patch({ keys: [], camera: neutralCamera, mirrorX: false, mirrorY: false })}
        >
          <RotateCcw />
          Reset motion
        </button>
      </>
    );
  if (panel === 'Layers')
    return (
      <>
        <div className="fx-pair">
          {(['Title', 'Box'] as const).map((kind) => (
            <button key={kind} disabled={t.layers.length >= 12} onClick={() => add(kind)}>
              <Plus />
              {kind}
            </button>
          ))}
        </div>
        {!current ? (
          <p>Set In and Out to place text or a shape over part of the video.</p>
        ) : (
          <>
            <div className="fx-pair">
              {t.layers.map((l, i) => (
                <button
                  key={i}
                  aria-pressed={index === i}
                  onClick={() => {
                    choose(i);
                    seek(l.start);
                  }}
                >
                  {l.kind} {i + 1}
                </button>
              ))}
            </div>
            {current.kind === 'Title' && (
              <input
                aria-label="Title text"
                maxLength={64}
                value={current.text}
                onChange={(e) => edit({ text: e.target.value })}
                onBlur={() => {
                  if (!current.text.trim()) edit({ text: 'Your title' });
                }}
              />
            )}
            <Palette value={current.color} set={(color) => edit({ color })} />
            <button
              disabled={range[0] >= range[1]}
              onClick={() => {
                const start = Math.round(range[0] * fps),
                  end = Math.round(range[1] * fps);
                if (end > start) {
                  edit({ start, end });
                  seek(start);
                }
              }}
            >
              Use selected range
            </button>
            <div className="fx-pair">
              <button title="Move down" disabled={!index} onClick={() => move(index - 1)}>
                <ArrowDown />
              </button>
              <button
                title="Move up"
                disabled={index === t.layers.length - 1}
                onClick={() => move(index + 1)}
              >
                <ArrowUp />
              </button>
              <button
                title="Delete layer"
                onClick={() => patch({ layers: t.layers.filter((_, i) => i !== index) })}
              >
                <Trash2 />
              </button>
            </div>
            {current.kind === 'Title' && (
              <>
                <div className="fx-pair">
                  {(['Still', 'Fade', 'Rise'] as const).map((enter) => (
                    <button
                      key={enter}
                      aria-pressed={current.enter === enter}
                      onClick={() => {
                        edit({ enter });
                        seek(current.start);
                      }}
                    >
                      {enter}
                    </button>
                  ))}
                </div>
                <button
                  aria-pressed={current.plate}
                  onClick={() => edit({ plate: !current.plate })}
                >
                  Text background
                </button>
              </>
            )}
            {(['x', 'y', 'opacity', 'size', 'width', 'height'] as const)
              .filter((k) =>
                current.kind === 'Title' ? !['width', 'height'].includes(k) : k !== 'size',
              )
              .map((k) => (
                <Slider
                  key={k}
                  label={k[0].toUpperCase() + k.slice(1)}
                  value={current[k]}
                  min={k === 'size' ? 2 : k === 'width' || k === 'height' ? 1 : 0}
                  max={k === 'size' ? 14 : 100}
                  set={(v, f) => edit({ [k]: v }, f)}
                />
              ))}
          </>
        )}
      </>
    );
  if (panel === 'Audio')
    return (
      <>
        <Slider
          label="Fade in"
          value={t.fadeIn}
          max={Math.min(90, n)}
          unit=" frames"
          set={(fadeIn, f) => patch({ fadeIn }, f)}
        />
        <Slider
          label="Fade out"
          value={t.fadeOut}
          max={Math.min(90, n)}
          unit=" frames"
          set={(fadeOut, f) => patch({ fadeOut }, f)}
        />
      </>
    );
  if (panel === 'Subtitles')
    return (
      <>
        <Palette value={t.captionColor} set={(captionColor) => patch({ captionColor })} />
        <Slider
          label="Caption size"
          value={t.captionSize}
          min={2}
          max={9}
          set={(captionSize, f) => patch({ captionSize }, f)}
        />
        <Slider
          label="Caption baseline"
          value={t.captionY}
          min={0}
          set={(captionY, f) => patch({ captionY }, f)}
        />
        <button
          aria-pressed={t.captionPlate}
          onClick={() => patch({ captionPlate: !t.captionPlate })}
        >
          Caption background
        </button>
      </>
    );
  return null;
}
