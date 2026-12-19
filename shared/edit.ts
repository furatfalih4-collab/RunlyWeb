import { styleTimeline, templates, type Look } from './filmLooks.js';
import { finishing } from './finishing.js';
import { z } from 'zod';
export const fps = 30,
  maxSeconds = 180;
const frame = z
  .number()
  .int()
  .min(0)
  .max(fps * maxSeconds);
const slot = z.number().int().min(0).max(11);
export const librarySchema = z
  .array(z.object({ source: slot, name: z.string().min(1).max(255), frames: frame.min(3) }))
  .max(12)
  .refine((items) => new Set(items.map((i) => i.source)).size === items.length);
export type LibraryItem = z.infer<typeof librarySchema>[number];
const interval = z
  .object({
    start: frame,
    end: frame,
    source: slot.optional(),
    speed: z.union([z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]).optional(),
    volume: z.number().min(0).max(200).optional(),
    fill: z.boolean().optional(),
  })
  .refine((c) => c.end - c.start >= 2 && clipFrames(c) >= 3, 'Keep at least 0.1 seconds');
// Publish visual settings only. No titles, captions, scripts, media or filenames.
export const filmStyle = finishing
  .pick({
    grade: true,
    camera: true,
    mirrorX: true,
    mirrorY: true,
    fadeIn: true,
    fadeOut: true,
    captionColor: true,
    captionSize: true,
    captionY: true,
    captionPlate: true,
    ease: true,
  })
  .extend({ format: z.enum(['source', '9:16', '16:9', '1:1']), fade: frame.max(60) });
export type FilmStyle = z.infer<typeof filmStyle>;
export const timelineSchema = z
  .object({
    ...finishing.shape,
    format: z.enum(['source', '9:16', '16:9', '1:1']).default('source'),
    clips: z.array(interval).max(24),
    videoLayers: z
      .array(
        z.object({
          source: slot,
          start: frame,
          end: frame,
          at: frame,
          corner: z.number().int().min(0).max(3),
        }),
      )
      .max(12)
      .optional(),
    gain: z.number().min(0).max(2),
    fade: frame.max(60),
    captions: z
      .array(z.object({ start: frame, end: frame, text: z.string().trim().min(1).max(80) }))
      .max(40),
  })
  .superRefine((t, ctx) => {
    if (
      t.keys.some((k, i) => k.frame >= lengthOf(t) || (i > 0 && k.frame <= t.keys[i - 1].frame)) ||
      t.layers.some((l) => l.end <= l.start || l.end > lengthOf(t))
    )
      ctx.addIssue({ code: 'custom', message: 'Invalid layer or keyframe time' });
    if (t.videoLayers?.some((l) => l.end - l.start < 3 || l.at + l.end - l.start > lengthOf(t)))
      ctx.addIssue({ code: 'custom', message: 'Invalid video layer time' });
    if (lengthOf(t) > maxSeconds * fps)
      ctx.addIssue({ code: 'custom', message: 'Keep the timeline under three minutes.' });
    if (
      t.captions.some(
        (c, i) =>
          c.end <= c.start || c.end > lengthOf(t) || (i > 0 && c.start < t.captions[i - 1].end),
      )
    )
      ctx.addIssue({ code: 'custom', message: 'Check caption times' });
  });
export type Timeline = z.infer<typeof timelineSchema>;
export const mediaClips = (t: Timeline) => [...t.clips, ...(t.videoLayers ?? [])];
export function clipFrames(c: { start: number; end: number; speed?: number }) {
  return Math.round((c.end - c.start) / (c.speed ?? 1));
}
export function lengthOf(t: Timeline) {
  return t.clips.reduce((n, c) => n + clipFrames(c), 0);
}
export const initial = (frames: number): Timeline => ({
  ...finishing.parse({}),
  format: 'source',
  clips: [{ start: 0, end: frames }],
  captions: [],
  gain: 1,
  fade: 0,
});
const sec = z.number().min(0).max(maxSeconds);
export const edits = z
  .array(
    z.discriminatedUnion('op', [
      z.object({
        op: z.literal('template'),
        name: z.enum(Object.keys(templates) as [Look, ...Look[]]),
        title: z.string().max(64).optional(),
      }),
      z.object({
        op: z.literal('shot'),
        index: z.number().int().min(0).max(23),
        speed: z.union([z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]).optional(),
        volume: z.number().min(0).max(200).optional(),
        fill: z.boolean().optional(),
      }),
      z.object({
        op: z.literal('insert'),
        source: slot,
        before: z.number().int().min(0).max(24).optional(),
      }),
      z.object({ op: z.literal('split'), at: sec }),
      z.object({ op: z.literal('trim'), start: sec, end: sec }),
      z.object({ op: z.literal('cut'), start: sec, end: sec }),
      z.object({ op: z.literal('volume'), percent: z.number().min(0).max(200) }),
      z.object({ op: z.literal('fade'), seconds: sec.max(2) }),
      z.object({
        op: z.literal('caption'),
        text: z.string().trim().min(1).max(80),
        start: sec,
        end: sec,
      }),
      z.object({ op: z.literal('pauses') }),
    ]),
  )
  .min(1)
  .max(24);
export type Edit = z.infer<typeof edits>[number];
export type Silence = { start: number; end: number; source?: number };
const toFrame = (s: number) => Math.round(s * fps);
function slice(t: Timeline, start: number, end: number) {
  let offset = 0;
  const clips = t.clips.flatMap((c) => {
    const from = Math.max(c.start, c.start + Math.round((start - offset) * (c.speed ?? 1))),
      to = Math.min(c.end, c.start + Math.round((end - offset) * (c.speed ?? 1)));
    offset += clipFrames(c);
    return to - from >= 2 && clipFrames({ ...c, start: from, end: to }) >= 3
      ? [{ ...c, start: from, end: to }]
      : [];
  });
  return clips;
}
function cut(t: Timeline, start: number, end: number) {
  const clips = [...slice(t, 0, start), ...slice(t, end, lengthOf(t))];
  const shift = (f: number) => (f <= start ? f : Math.max(start, f - (end - start)));
  const captions = t.captions
    .map((c) => ({ ...c, start: shift(c.start), end: shift(c.end) }))
    .filter((c) => c.end > c.start);
  const layers = t.layers
    .map((c) => ({ ...c, start: shift(c.start), end: shift(c.end) }))
    .filter((c) => c.end > c.start);
  const frames = clips.reduce((sum, c) => sum + clipFrames(c), 0);
  const keys = t.keys
    .map((k) => ({ ...k, frame: Math.min(frames - 1, shift(k.frame)) }))
    .filter((k, i, all) => k.frame >= 0 && k.frame !== all[i + 1]?.frame);
  return {
    ...t,
    clips,
    captions,
    layers,
    keys,
    videoLayers: t.videoLayers?.flatMap((l) => {
      const before = Math.max(0, Math.min(l.end - l.start, start - l.at));
      const after = Math.max(0, Math.min(l.end - l.start, l.at + l.end - l.start - end));
      return [
        ...(before >= 3 ? [{ ...l, end: l.start + before }] : []),
        ...(after >= 3 ? [{ ...l, start: l.end - after, at: shift(Math.max(l.at, end)) }] : []),
      ];
    }),
    voice:
      t.voice && shift(t.voice.start) < frames
        ? { ...t.voice, start: shift(t.voice.start) }
        : undefined,
  };
}
export function applyEdit(
  t: Timeline,
  e: Edit,
  silences: Silence[] = [],
  library: LibraryItem[] = [],
): Timeline {
  const n = lengthOf(t);
  let next = t;
  if (!n && e.op !== 'insert') throw new Error('Start by adding a clip from the library.');
  if (e.op === 'template') {
    next = {
      ...t,
      ...styleTimeline(e.name, e.title ?? '', n, t.layers),
      clips: t.clips.map((c) => ({ ...c, fill: true })),
    };
  } else if (e.op === 'shot') {
    const old = t.clips[e.index];
    if (!old) throw Error('Choose a clip on the timeline.');
    const clips = t.clips.slice();
    clips[e.index] = {
      ...old,
      speed: e.speed ?? old.speed,
      volume: e.volume ?? old.volume,
      fill: e.fill ?? old.fill,
    };
    const a = clips.slice(0, e.index).reduce((sum, c) => sum + clipFrames(c), 0),
      before = clipFrames(old),
      after = clipFrames(clips[e.index]);
    if (n + after - before > fps * maxSeconds)
      throw Error('Slowing down this clip would exceed three minutes.');
    const shift = (v: number) =>
      v <= a
        ? v
        : v >= a + before
          ? v + after - before
          : a + Math.round(((v - a) * after) / before);
    const range = <T extends { start: number; end: number }>(v: T) => ({
      ...v,
      start: shift(v.start),
      end: shift(v.end),
    });
    next = {
      ...t,
      clips,
      voice: t.voice ? { ...t.voice, start: shift(t.voice.start) } : undefined,
      captions: t.captions.map(range),
      videoLayers: t.videoLayers?.map((layer) => ({ ...layer, at: shift(layer.at) })),
      layers: t.layers.map(range),
      keys: t.keys.map((k) => ({ ...k, frame: shift(k.frame) })),
    };
  } else if (e.op === 'insert') {
    const item = library.find((v) => v.source === e.source);
    if (!item) throw new Error('Choose a video from the library.');
    const index = e.before ?? t.clips.length;
    if (index > t.clips.length)
      throw new Error('Choose an existing cut or the end of the timeline.');
    if (n + item.frames > fps * maxSeconds)
      throw new Error('This would exceed three minutes. Trim the edit first.');
    const clips = t.clips.slice();
    const at = clips.slice(0, index).reduce((a, c) => a + clipFrames(c), 0);
    clips.splice(index, 0, { source: item.source, start: 0, end: item.frames });
    const shift = (v: number) => (v >= at ? v + item.frames : v);
    const range = <T extends { start: number; end: number }>(v: T) => ({
      ...v,
      start: shift(v.start),
      end: v.end > at ? shift(v.end) : v.end,
    });
    next = {
      ...t,
      clips,
      voice: t.voice ? { ...t.voice, start: shift(t.voice.start) } : undefined,
      captions: t.captions.map(range),
      videoLayers: t.videoLayers?.map((layer) => ({ ...layer, at: shift(layer.at) })),
      layers: t.layers.map(range),
      keys: t.keys.map((k) => ({ ...k, frame: shift(k.frame) })),
    };
  } else if (e.op === 'volume') next = { ...t, gain: e.percent / 100 };
  else if (e.op === 'fade') next = { ...t, fade: toFrame(e.seconds) };
  else if (e.op === 'split') {
    const at = toFrame(e.at);
    const clips = [...slice(t, 0, at), ...slice(t, at, n)];
    if (clips.length !== t.clips.length + 1)
      throw new Error('Split inside a clip, away from its edges.');
    next = { ...t, clips };
  } else if (e.op === 'pauses') {
    const gaps = pauseRanges(t, silences);
    if (!gaps.length) throw new Error('No pauses longer than 0.6 seconds found.');
    for (const g of gaps.sort((a, b) => b.start - a.start)) next = cut(next, g.start, g.end);
  } else {
    const start = toFrame(e.start),
      end = toFrame(e.end);
    if (start >= end || end > n) throw new Error('Choose two different times within the video.');
    if (e.op === 'trim') next = cut(cut(t, end, n), 0, start);
    if (e.op === 'cut') next = cut(t, start, end);
    if (e.op === 'caption')
      next = {
        ...t,
        captions: [...t.captions, { start, end, text: e.text }].sort((a, b) => a.start - b.start),
      };
  }
  if (!next.clips.length) throw Error('Keep at least one clip.');
  if (next.videoLayers)
    next = {
      ...next,
      videoLayers: next.videoLayers
        .map((l) => ({ ...l, end: Math.min(l.end, l.start + lengthOf(next) - l.at) }))
        .filter((l) => l.end - l.start >= 3),
    };
  const checked = timelineSchema.safeParse(next);
  if (!checked.success)
    throw new Error('Keep at least one clip, up to 24 cuts and 40 non-overlapping captions.');
  return checked.data;
}
export const fadeFrames = (t: Timeline, length: number) => Math.min(t.fade, Math.floor(length / 2));
export function captionLines(text: string) {
  return (
    text
      .replace(/\s+/g, ' ')
      .match(/.{1,30}(?:\s|$)|.{30}/gu)
      ?.join('\n') || text
  );
}

export const formats = { '9:16': [720, 1280], '16:9': [1280, 720], '1:1': [1080, 1080] } as const;

// Exact, reversible shortcuts do not need a paid model turn. Never execute a partial match.
export function directEdits(prompt: string, duration: number, library: LibraryItem[] = []) {
  const actions: Edit[] = [];
  for (const part of prompt.trim().split(/\s*(?:,|\band then\b|\bthen\b|\band\b)\s*/i)) {
    const s = part.trim().replace(/\.$/, '');
    let match;
    if (
      (match = /^(?:apply|use) (?:the )?(.+?)(?: template)?(?: with title "([^"]+)")?$/i.exec(s)) &&
      Object.keys(templates).some((k) => k.toLowerCase() === match![1].toLowerCase())
    ) {
      const name = Object.keys(templates).find(
        (k) => k.toLowerCase() === match![1].toLowerCase(),
      ) as Look;
      actions.push({ op: 'template', name, title: match[2] });
    } else if ((match = /^(mute|unmute|fill|fit) (?:clip|shot) (\d+)$/i.exec(s))) {
      const action = match[1].toLowerCase();
      actions.push({
        op: 'shot',
        index: Number(match[2]) - 1,
        ...(action.endsWith('mute')
          ? { volume: action === 'mute' ? 0 : 100 }
          : { fill: action === 'fill' }),
      });
    } else if (
      /^(?:add|append|insert|combine|join|use) (?:all|every)(?: (?:the )?(?:library )?(?:videos?|clips?))?$/i.test(
        s,
      ) &&
      library.length
    ) {
      for (const item of library) actions.push({ op: 'insert', source: item.source });
    } else if (
      (match =
        /^(add|append|insert|use|prepend) (?:the )?(?:(?:video|clip) )?(.+?)(?: (?:to|at) the (start|end))?$/i.exec(
          s,
        )) &&
      library.length &&
      !/^(?:add )?(?:caption |(?:a )?fade\b)/i.test(s)
    ) {
      const key = match[2].replace(/^["']|["']$/g, '').toLowerCase();
      const matches = library.filter(
        (v, i) =>
          key === String(i + 1) ||
          v.name.toLowerCase() === key ||
          v.name.toLowerCase().replace(/\.mp4$/, '') === key,
      );
      if (matches.length !== 1) return;
      actions.push({
        op: 'insert',
        source: matches[0].source,
        ...(match[1].toLowerCase() === 'prepend' || match[3]?.toLowerCase() === 'start'
          ? { before: 0 }
          : {}),
      });
    } else if (/^mute(?: the audio)?$/i.test(s)) actions.push({ op: 'volume', percent: 0 });
    else if (/^remove (?:the )?(pauses|silence)$/i.test(s)) actions.push({ op: 'pauses' });
    else if ((match = /^split at ([\d.]+)(?:s| seconds?)?$/i.exec(s)))
      actions.push({ op: 'split', at: Number(match[1]) });
    else if ((match = /^(?:set )?volume(?: to)? (\d+)%$/i.exec(s)))
      actions.push({ op: 'volume', percent: Number(match[1]) });
    else if ((match = /^(?:add )?(?:a )?fade(?: (?:of )?([\d.]+)(?:s| seconds?)?)?$/i.exec(s)))
      actions.push({ op: 'fade', seconds: Number(match[1] || 0.4) });
    else if (
      (match = /^(?:trim|remove|cut) (?:the )?(first|last) ([\d.]+)(?:s| seconds?)?$/i.exec(s)) &&
      actions.length === 0
    ) {
      const n = Number(match[2]);
      actions.push({
        op: 'trim',
        start: match[1].toLowerCase() === 'first' ? n : 0,
        end: match[1].toLowerCase() === 'first' ? duration : duration - n,
      });
    } else if ((match = /^(?:add )?caption "([^"]+)" from ([\d.]+)s? to ([\d.]+)s?$/i.exec(s)))
      actions.push({
        op: 'caption',
        text: match[1],
        start: Number(match[2]),
        end: Number(match[3]),
      });
    else return;
  }
  const parsed = edits.safeParse(actions);
  return parsed.success ? parsed.data : undefined;
}

export function pauseRanges(t: Timeline, silences: Silence[]) {
  let offset = 0;
  return t.clips.flatMap((c) => {
    const ranges = silences
      .filter((g) => (g.source ?? 0) === (c.source ?? 0))
      .map((g) => ({
        start: offset + Math.round(Math.max(0, g.start + 4 - c.start) / (c.speed ?? 1)),
        end: offset + Math.round((Math.min(c.end, g.end - 4) - c.start) / (c.speed ?? 1)),
      }))
      .filter((g) => g.end - g.start >= 6);
    offset += clipFrames(c);
    return ranges;
  });
}
