import { shapes, voiceSchema } from './objects.js';
import { z } from 'zod';
const frame = z.number().int().min(0).max(5400);
const percent = z.number().int().min(0).max(100);
const color = z.string().regex(/^#[a-f0-9]{6}$/i);
export const camera = z.object({
  zoom: z.number().int().min(100).max(250),
  x: percent,
  y: percent,
  angle: z.number().int().min(-180).max(180),
});
export type Camera = z.infer<typeof camera>;
const point = camera.extend({ frame });
export const neutralCamera: Camera = { zoom: 100, x: 50, y: 50, angle: 0 };
const level = z.number().int().min(0).max(200);
export const grade = z.object({
  brightness: level,
  contrast: level,
  saturation: level,
  blur: z.number().int().min(0).max(12),
});
export type Grade = z.infer<typeof grade>;
export const neutralGrade: Grade = { brightness: 100, contrast: 100, saturation: 100, blur: 0 };

const overlay = z.object({
  shape: z.enum(shapes).optional(),
  template: z.boolean().optional(),
  kind: z.enum(['Title', 'Box']),
  start: frame,
  end: frame,
  text: z.string().trim().min(1).max(64),
  color,
  opacity: percent,
  x: percent,
  y: percent,
  width: percent.min(1),
  height: percent.min(1),
  size: z.number().int().min(2).max(14),
  plate: z.boolean(),
  enter: z.enum(['Still', 'Fade', 'Rise']),
});
export type Overlay = z.infer<typeof overlay>;
export const finishing = z.object({
  voice: voiceSchema.optional(),
  camera: camera.default(neutralCamera),
  keys: z.array(point).max(12).default([]),
  ease: z.boolean().default(true),
  mirrorX: z.boolean().default(false),
  mirrorY: z.boolean().default(false),
  grade: grade.default(neutralGrade),
  fadeIn: frame.max(90).default(0),
  fadeOut: frame.max(90).default(0),
  layers: z.array(overlay).max(12).default([]),
  captionColor: color.default('#ffffff'),
  captionSize: z.number().int().min(2).max(9).default(5),
  captionY: percent.default(88),
  captionPlate: z.boolean().default(true),
});
export type Finish = z.infer<typeof finishing>;
export function cameraAt(t: Finish, f: number): Camera {
  if (!t.keys.length) return t.camera;
  const i = t.keys.findIndex((k) => k.frame >= f);
  if (i <= 0) return t.keys[i === 0 ? 0 : t.keys.length - 1];
  const a = t.keys[i - 1],
    b = t.keys[i];
  const u = (f - a.frame) / (b.frame - a.frame);
  const p = t.ease ? (1 - Math.cos(u * Math.PI)) / 2 : u;
  const mix = (k: keyof Camera) => a[k] + (b[k] - a[k]) * p;
  return { zoom: mix('zoom'), angle: mix('angle'), x: mix('x'), y: mix('y') };
}
export function styleGrade(g: Grade, width: number) {
  return (
    'brightness(' +
    g.brightness +
    '%) contrast(' +
    g.contrast +
    '%) saturate(' +
    g.saturation +
    '%)' +
    (g.blur ? ' blur(' + (g.blur * width) / 1000 + 'px)' : '')
  );
}
export function layerLines(l: Overlay) {
  const count = Math.floor(154 / l.size);
  const words = l.text.split(/\s+/);
  let line = '';
  const out: string[] = [];
  for (const word of words) {
    if (line && (line + ' ' + word).length > count) {
      out.push(line);
      line = '';
    }
    line += (line ? ' ' : '') + word;
    while (line.length > count) {
      out.push(line.slice(0, count));
      line = line.slice(count);
    }
  }
  if (line) out.push(line);
  return out.join('\n');
}
