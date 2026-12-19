import {
  fps,
  clipFrames,
  lengthOf,
  pauseRanges,
  type Timeline,
  type Silence,
  type Edit,
} from '../../shared/edit';
export type Cursor = { x: number; y: number; label: string; pressing?: boolean };
const settle = (ms = 345) => new Promise<void>((done) => setTimeout(done, ms));
export const layout = () =>
  new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export async function traceEdit(
  root: HTMLElement,
  timeline: Timeline,
  e: Edit,
  gaps: Silence[],
  label: string,
  point: (p: Cursor) => void,
  select: (a: number, b: number) => void,
  seek: (frame: number) => void,
  signal: AbortSignal,
) {
  const length = lengthOf(timeline) || 1;
  const track = root.querySelector<HTMLElement>('.film-track')!;
  const viewport = root.querySelector<HTMLElement>('.film-scroll')!;
  const frameAt = (frame: number) => Math.min(length - 1, Math.max(0, frame));
  const move = (el: Element, fraction: number, action: string, pressing = false) => {
    const rect = el.getBoundingClientRect(),
      base = root.getBoundingClientRect();
    const x = Math.min(rect.right - 2, rect.left + rect.width * fraction);
    point({
      x: x - base.left - 3,
      y: rect.top + rect.height * 0.49 - base.top - 2,
      label: action,
      pressing,
    });
  };
  const at = async (frame: number, action: string, down = false) => {
    const ratio = frame / length,
      x = ratio * track.clientWidth;
    if (x < viewport.scrollLeft || x > viewport.scrollLeft + viewport.clientWidth) {
      viewport.scrollLeft = x - viewport.clientWidth * 0.5;
    }
    move(track, ratio, action, down);
    await settle();
    if (!signal.aborted) seek(frameAt(frame));
  };
  if (e.op === 'insert' || e.op === 'template' || e.op === 'shot') {
    const item = root.querySelector<HTMLElement>(
      e.op === 'insert'
        ? '[data-media="' + e.source + '"] .bin-preview'
        : e.op === 'template'
          ? '[data-look="' + e.name + '"]'
          : '[data-shot="' + e.index + '"]',
    );
    if (item) {
      item.scrollIntoView({ block: 'nearest' });
      move(item, 0.5, label);
      await settle();
      if (signal.aborted) return;
      move(item, 0.5, label, true);
      await settle(120);
    }
    if (e.op === 'insert' && !signal.aborted) {
      const target = timeline.clips
        .slice(0, e.before ?? timeline.clips.length)
        .reduce((n, c) => n + clipFrames(c), 0);
      await at(target, 'Place clip', true);
    }
    return;
  }
  if ('start' in e || e.op === 'pauses') {
    const ranges =
      e.op === 'pauses'
        ? pauseRanges(timeline, gaps)
        : [{ start: Math.round(e.start * fps), end: Math.round(e.end * fps) }];
    const first = ranges[0];
    await at(first.start, 'Select');
    if (signal.aborted) return;
    select(first.start / fps, first.start / fps);
    await layout();
    select(first.start / fps, first.end / fps);
    await at(first.end, ranges.length > 1 ? ranges.length + ' pauses' : label, true);
  } else if (e.op === 'split') {
    const frame = Math.round(e.at * fps);
    let start = 0;
    for (const clip of timeline.clips) {
      const end = start + clipFrames(clip);
      if (frame < end) {
        await at(frame, 'Select clip');
        if (signal.aborted) return;
        select(start / fps, end / fps);
        break;
      }
      start = end;
    }
  } else {
    select(0, length / fps);
    await at(0, 'All clips');
  }
  if (signal.aborted) return;
  const control = root.querySelector<HTMLElement>('[data-edit="' + e.op + '"]');
  if (!control) return;
  control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const slider = control.querySelector<HTMLInputElement>('input[type="range"]');
  const dest = slider || control;
  const start = slider ? Number(slider.value) / Number(slider.max) : 0.5;
  move(dest, start, label);
  await settle();
  if (signal.aborted) return;
  const end = e.op === 'volume' ? e.percent / 200 : e.op === 'fade' ? e.seconds / 2 : start;
  move(dest, end, label, true);
  if (slider && end !== start) await settle();
}
