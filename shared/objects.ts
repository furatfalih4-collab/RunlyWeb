import { z } from 'zod';
export const voiceSchema = z.object({
  voice: z.enum(['slt', 'rms', 'awb', 'kal', 'kal16']),
  text: z.string().trim().min(1).max(480),
  start: z.number().int().min(0).max(5399),
  gain: z.number().min(0).max(2),
});
export const shapes = [
  'Rectangle',
  'Circle',
  'Pill',
  'Triangle',
  'Star',
  'Corner',
  'Diamond',
  'Hexagon',
  'Arrow',
  'Line',
  'Heart',
] as const;
export type Shape = (typeof shapes)[number];
type Point = [number, number];
export const colors = [
  '#448afa',
  '#ffac12',
  '#16b4c8',
  '#9761fe',
  '#ffb417',
  '#18b58d',
  '#0cbbcf',
  '#ed559b',
  '#fd534f',
  '#ffffff',
  '#ff4d57',
];
export function outline(shape: Shape): Point[] {
  const radial = (n: number, point: (a: number, i: number) => Point) =>
    Array.from({ length: n }, (_, i) => point((i * 2 * Math.PI) / n, i));
  switch (shape) {
    case 'Triangle':
      return [
        [50, 0],
        [100, 100],
        [0, 100],
      ];
    case 'Corner':
      return [
        [0, 50],
        [50, 50],
        [50, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ];
    case 'Arrow':
      return [
        [0, 34],
        [60, 34],
        [60, 0],
        [100, 50],
        [60, 100],
        [60, 66],
        [0, 66],
      ];
    case 'Hexagon':
    case 'Diamond':
    case 'Star':
      return radial(shape === 'Hexagon' ? 6 : shape === 'Diamond' ? 4 : 10, (a, i) => {
        const r = shape === 'Star' && i % 2 ? 21 : 50;
        return [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
      });
    case 'Heart':
      return radial(80, (a) => [
        50 + 49 * Math.sin(a) ** 3,
        44 -
          3.35 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)),
      ]);
    case 'Circle':
      return radial(64, (a) => [50 + 50 * Math.cos(a), 50 + 50 * Math.sin(a)]);
    case 'Pill':
      return radial(64, (a) => [
        50 + 30 * Math.sign(Math.cos(a)) + 20 * Math.cos(a),
        50 + 50 * Math.sin(a),
      ]);
    default:
      return [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ];
  }
}
export function polygon(shape: Shape) {
  return (
    'polygon(' +
    outline(shape)
      .map(([x, y]) => x + '% ' + y + '%')
      .join(',') +
    ')'
  );
}
