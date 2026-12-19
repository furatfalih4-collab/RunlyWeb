import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { authorize, recordCost, nanos } from './budget.js';
import { one } from './db.js';
import { decrypt } from './vault.js';
import { fail } from './policy.js';
import type { JobConfig } from './jobs.js';

const imageModel = 'gemini-nano-banana-2.1';
const imageTokens = { '1K': 1120, '2K': 1680, '4K': 3780 };
const klingRates = { flash: 0.094, '720p': 0.157, '1080p': 0.235, '4k': 0.549 };
export const klingPrice = (c: JobConfig) =>
  nanos(klingRates[c.videoQuality || 'flash'] * (c.duration ?? 5));
export function bananaPrice(input: number, text: number, image: number) {
  return nanos((input * 1.5 + text * 7.5 + image * 30) / 1e6);
}
export function bananaHold(c: JobConfig, prompt: string) {
  return bananaPrice(
    Buffer.byteLength(prompt) + 256 + (c.referenceJobId ? 4096 : 0),
    8192,
    imageTokens[c.imageSize || '1K'],
  );
}
function aspect(c: JobConfig) {
  return c.ratio === 'portrait' ? '9:16' : c.ratio === 'square' ? '1:1' : '16:9';
}
async function reference(dir: string, id: string) {
  const ext = JSON.parse(
    one("SELECT result FROM jobs WHERE id=? AND kind='image' AND status='completed'", id)?.result ||
      '{}',
  ).extension;
  if (!['png', 'jpg', 'webp'].includes(ext)) fail('Reference unavailable', 400);
  const data = await readFile(join(dir, id + '.' + ext));
  if (data.length > 14_000_000) fail('Reference exceeds 14 MB', 400);
  return { data: data.toString('base64'), mimeType: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext };
}
export function imageFormat(data: Buffer) {
  if (data[0] === 137 && data.subarray(1, 4).toString() === 'PNG') return 'png';
  if (data[0] === 255 && data[1] === 216) return 'jpg';
  if (data.subarray(8, 12).toString() === 'WEBP') return 'webp';
  throw new Error('Unsupported image output');
}
async function request(
  url: string,
  headers: Record<string, string>,
  body?: object,
  signal = AbortSignal.timeout(30000),
) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { ...headers, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal,
  });
  if (!response.ok)
    throw Object.assign(new Error('Generation service returned ' + response.status), {
      status: response.status,
    });
  return response.json() as Promise<any>;
}
export async function banana(job: any, c: JobConfig, dir: string, signal: AbortSignal) {
  const parts: unknown[] = [{ text: job.prompt }];
  if (c.referenceJobId) parts.push({ inlineData: await reference(dir, c.referenceJobId) });
  authorize(job.id, bananaHold(c, job.prompt));
  const out = await request(
    'https://generativelanguage.googleapis.com/v1beta/models/' + imageModel + ':generateContent',
    { 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: aspect(c), imageSize: c.imageSize || '1K' },
      },
    },
    signal,
  );
  const img = out.candidates?.[0]?.content?.parts?.find(
    (p: any) => p.inlineData?.data && !p.thought,
  )?.inlineData;
  const u = out.usageMetadata;
  const reported = u?.candidatesTokensDetails?.find((d: any) => d.modality === 'IMAGE')?.tokenCount;
  const images = reported ?? (img ? imageTokens[c.imageSize || '1K'] : 0);
  const input = u?.promptTokenCount || 0;
  const text = (u?.thoughtsTokenCount || 0) + Math.max(0, (u?.candidatesTokenCount || 0) - images);
  recordCost(
    job.id,
    'google',
    imageModel,
    bananaPrice(input, text, images),
    reported == null
      ? 'resolution estimate plus reported tokens'
      : 'reported image and text tokens',
    input,
    text + images,
  );
  if (!img) throw new Error('Google returned no image');
  return Buffer.from(img.data, 'base64');
}
const falHeaders = () => ({ Authorization: 'Key ' + process.env.FAL_KEY });
function queueUrl(s: string) {
  const url = new URL(s);
  if (url.origin !== 'https://queue.fal.run' || url.username || url.password)
    throw new Error('Invalid queue response');
  return url.href;
}
export function soulAccount(uid: string) {
  const account = one(
    "SELECT * FROM connections WHERE user_id=? AND provider='higgsfield' AND status='connected'",
    uid,
  );
  if (!account) fail('Connect your Higgsfield account first', 403);
  return account;
}
const soulHeaders = (uid: string) => ({
  Authorization: 'Key ' + decrypt(soulAccount(uid).encrypted_tokens).credential,
});
const soulModel = 'higgsfield-ai/soul/standard';
const hf = 'https://api.higgsfield.ai/';
export async function verifySoul(credential: string) {
  await request(
    hf + 'files/generate-upload-url',
    { Authorization: 'Key ' + credential },
    { content_type: 'image/png' },
  );
}
export async function submitGeneration(job: any, c: JobConfig, dir: string) {
  if (job.provider_id === 'higgsfield') {
    authorize(job.id, 0);
    const response = await request(hf + soulModel, soulHeaders(job.user_id), {
      prompt: job.prompt,
      batch_size: 1,
      resolution: '720p',
      aspect_ratio: aspect(c),
    });
    return JSON.stringify({
      request: z
        .string()
        .regex(/^[\w-]+$/)
        .parse(response.request_id),
      model: soulModel,
    });
  }
  const quality = c.videoQuality || 'flash';
  const model =
    'kling/v4/' +
    (c.referenceJobId
      ? 'image-to-video'
      : quality === 'flash'
        ? 'flash/text-to-video'
        : 'text-to-video');
  const ref = c.referenceJobId ? await reference(dir, c.referenceJobId) : null;
  const price = klingPrice(c);
  authorize(job.id, price);
  const response = await request('https://queue.fal.run/' + model, falHeaders(), {
    prompt: job.prompt,
    duration: c.duration ?? 5,
    ...(quality === 'flash' ? {} : { resolution: quality }),
    ...(ref
      ? { start_image_url: 'data:' + ref.mimeType + ';base64,' + ref.data }
      : { aspect_ratio: aspect(c) }),
  });
  return JSON.stringify({
    model,
    price,
    status: queueUrl(response.status_url),
    result: queueUrl(response.response_url),
  });
}
export async function generationOutput(job: any) {
  const task = JSON.parse(job.provider_task);
  const soul = job.provider_id === 'higgsfield';
  const result = soul
    ? await request(hf + 'requests/' + task.request + '/status', soulHeaders(job.user_id))
    : await request(queueUrl(task.status), falHeaders());
  const status = String(result.status).toLowerCase();
  if (['failed', 'nsfw', 'canceled', 'cancelled'].includes(status) || result.error) return false;
  if (status !== 'completed') return null;
  const output = soul
    ? result.images?.[0]?.url
    : (await request(queueUrl(task.result), falHeaders())).video?.url;
  if (!output) return false;
  const url = new URL(output);
  if (
    url.protocol !== 'https:' ||
    !(soul ? /(^|\.)(higgsfield\.ai|higgsfield\.im)$/i : /(^|\.)fal\.media$/i).test(url.hostname)
  )
    throw new Error('Invalid media host');
  if (!one('SELECT 1 FROM usage WHERE job_id=?', job.id))
    recordCost(
      job.id,
      job.provider_id,
      task.model,
      soul ? 0 : task.price,
      soul ? 'User-paid Higgsfield account' : 'Kling duration and resolution',
    );
  return url.href;
}
