import { neutralCamera, neutralGrade, type Overlay } from './finishing.js';

export const templates = {
  Cinema: ['16:9', 106, 116, 82, 7, 110, '#f8d48b'],
  Noir: ['16:9', 92, 138, 0, 12, 116, '#ffffff'],
  'Travel reel': ['9:16', 108, 110, 125, 4, 114, '#fcf3cd'],
  Editorial: ['1:1', 107, 92, 72, 6, 105, '#f5ebdd'],
  Documentary: ['16:9', 100, 104, 91, 0, 103, '#f0f1ed'],
  Launch: ['9:16', 102, 122, 130, 0, 121, '#bafef6'],
} as const;
export type Look = keyof typeof templates;
export function styleTimeline(name: Look, title: string, frames: number, layers: Overlay[]) {
  const [format, brightness, contrast, saturation, fade, zoom, color] = templates[name];
  const wide = name === 'Cinema' || name === 'Noir';
  const next = layers.filter((l) => !l.template);
  const base: Overlay = {
    kind: 'Title',
    text: title.trim() || 'Title',
    start: 0,
    end: Math.min(frames, 90),
    enter: 'Rise',
    size: format === '9:16' ? 8 : 5,
    color,
    opacity: 100,
    x: 50,
    y: name === 'Documentary' ? 76 : 50,
    plate: name === 'Documentary',
    width: 100,
    height: 12,
    template: true,
  };
  if (wide)
    for (const y of [6, 94])
      next.unshift({
        ...base,
        kind: 'Box',
        text: 'Letterbox',
        y,
        color: '#000000',
        enter: 'Still',
        end: frames,
      });
  if (title.trim()) next.push({ ...base, enter: wide ? ('Fade' as const) : base.enter });
  if (next.length > 12) throw Error('Free up a layer before applying this template.');
  const keys = [
    { ...neutralCamera, frame: 0 },
    { ...neutralCamera, frame: frames - 1, zoom },
  ];
  if (name === 'Launch') keys.reverse().forEach((k, i) => (k.frame = i ? frames - 1 : 0));
  return {
    format,
    grade: { ...neutralGrade, brightness, contrast, saturation },
    fade,
    fadeIn: fade * 2,
    fadeOut: fade * 3,
    keys,
    ease: true,
    layers: next,
    captionColor: color,
    captionY: wide ? 79 : 84,
    captionSize: format === '9:16' ? 6 : 4,
    captionPlate: true,
  };
}
