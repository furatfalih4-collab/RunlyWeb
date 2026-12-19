import { z } from 'zod';

// All fields from the sandbox are untrusted. No raw HTML, URLs or form values.
export const elementInfo = z.strictObject({
  tag: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/i),
  selector: z.string().min(1).max(600),
  text: z.string().max(180),
  parent: z.string().max(100),
  size: z.string().max(40),
  style: z.string().max(240),
});
export const visualTarget = elementInfo.extend({
  path: z
    .string()
    .max(200)
    .regex(/\.html$/i),
  revision: z.number().int().nonnegative(),
});
export type VisualTarget = z.infer<typeof visualTarget>;
