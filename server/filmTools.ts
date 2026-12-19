import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { writeFile, mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Router } from 'express';
import { z } from 'zod';
import { voiceSchema, outline } from '../shared/objects.js';
import type { Overlay } from '../shared/finishing.js';
import { fail } from './policy.js';
const execute = promisify(execFile);
export const toolsRouter = Router();
export async function speak(dir: string, voice: z.infer<typeof voiceSchema>) {
  await writeFile(join(dir, 'script.txt'), voice.text);
  await execute(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-nostdin',
      '-f',
      'lavfi',
      '-i',
      'flite=textfile=script.txt:voice=' + voice.voice,
      '-t',
      '180',
      '-ar',
      '48000',
      'voice.wav',
    ],
    { cwd: dir, windowsHide: true, timeout: 20000 },
  );
}
toolsRouter.post('/editor/voice', async (req, res) => {
  const voice = voiceSchema.parse(req.body);
  const dir = await mkdtemp(join(tmpdir(), 'runly-voice-'));
  try {
    await speak(dir, voice);
    res
      .type('audio/wav')
      .set('Cache-Control', 'no-store')
      .send(await readFile(join(dir, 'voice.wav')));
  } catch {
    fail('Voice generation requires FFmpeg with Flite on this host.', 503);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
export async function shapeFile(dir: string, file: string, l: Overlay, w: number, h: number) {
  const width = Math.max(1, Math.round((w * l.width) / 100)),
    height = Math.max(1, Math.round((h * l.height) / 100));
  const pixels = Buffer.alloc(width * height * 4);
  const color = Buffer.from(
    l.color.slice(1) +
      Math.round(l.opacity * 2.55)
        .toString(16)
        .padStart(2, '0'),
    'hex',
  );
  const poly = outline(l.shape!);
  for (let row = 0; row < height; row++) {
    const y = ((row + 0.5) * 100) / height;
    const hits: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = poly[i],
        [x2, y2] = poly[(i + 1) % poly.length];
      if (b <= y !== y2 <= y)
        hits.push(
          Math.round(
            (Math.max(0, Math.min(100, a + ((x2 - a) * (y - b)) / (y2 - b))) * width) / 100,
          ),
        );
    }
    hits.sort((a, b) => a - b);
    for (let j = 0; j + 1 < hits.length; j += 2)
      pixels.fill(color, (row * width + hits[j]) * 4, (row * width + hits[j + 1]) * 4);
  }
  await writeFile(
    join(dir, file),
    Buffer.concat([
      Buffer.from(
        'P7\nWIDTH ' +
          width +
          '\nHEIGHT ' +
          height +
          '\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n',
      ),
      pixels,
    ]),
  );
}
export function beats(pcm: Buffer) {
  const onset: number[] = [];
  let previous = 0;
  for (let i = 0; i + 320 <= pcm.length; i += 320) {
    let power = 0;
    for (let k = 0; k < 320; k += 2) power += pcm.readInt16LE(i + k) ** 2;
    const rms = Math.sqrt(power / 160);
    onset.push(Math.max(0, rms - previous));
    previous = rms;
  }
  const hits: number[] = [];
  let last = -20;
  for (let i = 1; i < onset.length - 1; i++) {
    const window = onset.slice(Math.max(0, i - 20), i + 21);
    const mean = window.reduce((a, b) => a + b, 0) / window.length;
    if (
      i - last >= 10 &&
      onset[i] > Math.max(mean * 2.25, 120) &&
      onset[i] >= onset[i - 1] &&
      onset[i] > onset[i + 1]
    ) {
      hits.push(Math.round(i * 0.02 * 30));
      last = i;
    }
  }
  return hits;
}

const trustedMedia = new Set([
  'videos.pexels.com',
  'player.vimeo.com',
  'cdn.pixabay.com',
  'storage.googleapis.com',
  'archive.org',
  'media.w3.org',
  'upload.wikimedia.org',
  'images-assets.nasa.gov',
]);
toolsRouter.post('/editor/import', async (req, res) => {
  const url = new URL(z.url().parse(req.body.url));
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !trustedMedia.has(url.hostname)
  )
    fail('Use a direct HTTPS file from a supported host or upload your MP4.', 400);
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(25000) });
  if (!response.ok || !response.body) fail('Use a direct public MP4 link without redirects.', 422);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    if ((size += chunk.length) > 63 * 1024 * 1024) fail('Video exceeds 63 MB.', 413);
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (bytes.toString('ascii', 4, 8) !== 'ftyp') fail('This link is not a direct MP4.', 422);
  res.type('video/mp4').set('Cache-Control', 'no-store').send(bytes);
});
toolsRouter.get('/editor/stock', async (req, res) => {
  const query = z.string().trim().min(1).max(60).parse(req.query.q);
  if (!process.env.PEXELS_API_KEY) return res.json({ configured: false, clips: [] });
  const response = await fetch(
    'https://api.pexels.com/videos/search?per_page=12&query=' + encodeURIComponent(query),
    { headers: { Authorization: process.env.PEXELS_API_KEY }, signal: AbortSignal.timeout(12000) },
  );
  if (!response.ok) fail('Stock search is unavailable. Try again later.', 503);
  const data = await response.json();
  res.json({
    configured: true,
    clips: data.videos.flatMap((v: any) => {
      const file = v.video_files
        .filter(
          (f: any) =>
            f.file_type === 'video/mp4' &&
            f.width <= 1280 &&
            f.link.startsWith('https://videos.pexels.com/'),
        )
        .sort((a: any, b: any) => b.width - a.width)[0];
      return file && v.duration <= 180
        ? [
            {
              name: v.user.name,
              link: v.url,
              id: v.id,
              url: file.link,
              poster: v.image,
              duration: v.duration,
            },
          ]
        : [];
    }),
  });
});
toolsRouter.post('/editor/still', async (req, res) => {
  const bytes = Buffer.from(z.string().max(2800000).parse(req.body.png), 'base64');
  if (
    bytes.length < 24 ||
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    bytes.readUInt32BE(16) * bytes.readUInt32BE(20) > 9000000
  )
    fail('Use a PNG up to 2 MB and 4K.');
  const dir = await mkdtemp(join(tmpdir(), 'runly-still-'));
  try {
    await writeFile(join(dir, 'still.png'), bytes);
    await execute(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-nostdin',
        '-loop',
        '1',
        '-framerate',
        '30',
        '-f',
        'image2',
        '-c:v',
        'png',
        '-i',
        'still.png',
        '-t',
        '4',
        '-vf',
        'scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2',
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        'still.mp4',
      ],
      { cwd: dir, windowsHide: true, timeout: 30000 },
    );
    res.type('video/mp4').send(await readFile(join(dir, 'still.mp4')));
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
});
