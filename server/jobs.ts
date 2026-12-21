import type { VisualTarget } from '../shared/selection.js';
import {
  banana,
  bananaHold,
  klingPrice,
  soulAccount,
  submitGeneration,
  generationOutput,
  imageFormat,
} from './generation.js';
import { authorize, CENT, recordCost, reserve, settle, syncBudget } from './budget.js';
import { imageCost, tokenCost, videoCost, videoMaximum } from './costs.js';
import { policy, credential, fail as reject } from './policy.js';
import OpenAI, { toFile } from 'openai';
import RunwayML from '@runwayml/sdk';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { all, one, run, id, transaction, event } from './db.js';
import { selectModel, operationCredits, isSubscriber } from './registry.js';
import { runAgent } from './agent.js';
import { userCancellation } from './meteredText.js';
import { providerError } from './providers.js';
import type { User } from '../shared/types.js';
import { analyticsContext, observe, track } from './telemetry.js';
import { access } from './auth.js';
export const mediaPath = resolve(process.env.MEDIA_PATH || './data/media');
export type JobConfig = {
  target?: VisualTarget;
  scopedFiles?: boolean;
  model?: string;
  chatId?: string;
  requestId?: string;
  pluginIds?: string[];
  allowExecution?: boolean;
  ratio?: 'landscape' | 'portrait' | 'square';
  referenceJobId?: string;
  duration?: number;
  imageSize?: '1K' | '2K' | '4K';
  videoQuality?: 'flash' | '720p' | '1080p' | '4k';
  imageSource?: 'auto' | 'higgsfield';
};
export function enqueue(
  user: User,
  projectId: string,
  kind: keyof typeof operationCredits,
  prompt: string,
  config: JobConfig,
) {
  try {
    return enqueueRun(user, projectId, kind, prompt, config);
  } catch (error) {
    track('run_submission_blocked', user.id, {
      projectId,
      chatId: config.chatId,
      requestId: config.requestId,
      kind,
      status: (error as { status?: number }).status || 500,
    });
    throw error;
  }
}
function enqueueRun(
  user: User,
  projectId: string,
  kind: keyof typeof operationCredits,
  prompt: string,
  config: JobConfig,
) {
  const rules = policy();
  if (!isSubscriber(user.plan) && ['image', 'video'].includes(kind))
    reject('Media generation requires a Runly subscription', 403);
  if (rules.maintenance && user.role !== 'admin') reject('Maintenance in progress', 503);
  if (kind === 'agent' && !rules.builds) reject('Builds are paused', 403);
  if (['image', 'video'].includes(kind) && !rules.media) reject('Media generation is paused', 403);
  const soul = kind === 'image' && config.imageSource === 'higgsfield';
  const google = kind === 'image' && !soul && !!credential('GEMINI_API_KEY');
  const fal = kind === 'video' && !!credential('FAL_KEY');
  if (soul) {
    soulAccount(user.id);
    if (config.referenceJobId) reject('Soul Standard accepts text only', 400);
  }
  if (fal && config.referenceJobId && config.videoQuality === 'flash')
    reject('Choose standard Kling for an image reference', 400);
  if (fal && config.referenceJobId && !config.videoQuality)
    config = { ...config, videoQuality: '720p' };
  if (kind === 'image' && !google && !soul && !credential('OPENAI_API_KEY'))
    throw Object.assign(
      new Error('Image generation is temporarily unavailable. Your work is saved'),
      {
        status: 503,
      },
    );
  if (kind === 'video' && !fal && !process.env.RUNWAYML_API_SECRET)
    throw Object.assign(
      new Error('Video generation is temporarily unavailable. Your work is saved'),
      {
        status: 503,
      },
    );
  const model =
    kind === 'chat' || kind === 'agent'
      ? selectModel(config.model, kind, user.plan, prompt, user.credits)
      : undefined;
  if (config.allowExecution)
    throw Object.assign(new Error('Use Runly desktop sandbox to execute local commands'), {
      status: 503,
    });
  if (kind === 'video' && prompt.length > 1000)
    throw Object.assign(new Error('Video prompts must be at most 1,000 characters'), {
      status: 400,
    });
  if (config.referenceJobId) {
    const ref = one(
      'SELECT * FROM jobs WHERE id=? AND project_id=? AND kind=? AND status=?',
      config.referenceJobId,
      projectId,
      'image',
      'completed',
    );
    if (!ref || (config.chatId && ref.chat_id !== config.chatId))
      throw Object.assign(new Error('Choose a completed image from this project'), { status: 400 });
  }
  const project = access(projectId, user.id, true);
  if (project.archived)
    throw Object.assign(new Error('Restore this project before starting a run'), { status: 409 });
  let chatId = config.chatId;
  if (chatId && !one('SELECT id FROM chats WHERE id=? AND project_id=?', chatId, projectId))
    throw Object.assign(new Error('Conversation not found'), { status: 404 });
  if (chatId && one('SELECT archived FROM chats WHERE id=?', chatId)?.archived)
    reject('Restore this conversation first', 409);
  if (!chatId) {
    chatId = one(
      'SELECT id FROM chats WHERE project_id=? ORDER BY created_at LIMIT 1',
      projectId,
    )?.id;
    if (!chatId) {
      chatId = id();
      run(
        'INSERT INTO chats(id,project_id,owner_id,name,archived,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
        chatId,
        projectId,
        user.id,
        'Conversation',
        0,
        Date.now(),
        Date.now(),
      );
    }
  }
  config = { ...config, scopedFiles: !!config.chatId, chatId };
  const job = transaction(() => {
    if (
      one(
        "SELECT id FROM jobs WHERE chat_id=? AND status IN ('queued','running','waiting')",
        chatId,
      )
    )
      throw Object.assign(new Error('This conversation already has an active run'), {
        status: 409,
      });
    if (
      kind !== 'chat' &&
      one(
        "SELECT id FROM jobs WHERE project_id=? AND kind<>'chat' AND status IN ('queued','running','waiting')",
        projectId,
      )
    )
      throw Object.assign(new Error('Finish the active build or media run in this project first'), {
        status: 409,
      });
    if (
      one(
        "SELECT COUNT(*) n FROM jobs WHERE user_id=? AND status IN ('queued','running','waiting')",
        user.id,
      )!.n >= 3
    )
      throw Object.assign(new Error('Wait for one of your active runs to finish'), { status: 429 });
    const jobId = id();
    if (model) tokenCost(model, 1, 1);
    const estimate =
      kind === 'image'
        ? soul
          ? 0
          : google
            ? bananaHold(config, prompt)
            : imageCost(config)
        : kind === 'video'
          ? fal
            ? klingPrice(config)
            : videoMaximum()
          : operationCredits[kind] * CENT;
    const cost = reserve(user.id, jobId, kind, estimate, !!model);
    const now = Date.now();
    const provider =
      model?.provider ||
      (soul
        ? 'higgsfield'
        : google
          ? 'google'
          : fal
            ? 'fal'
            : kind === 'image'
              ? 'openai'
              : 'runway');
    run(
      'INSERT INTO jobs(id,project_id,user_id,kind,status,prompt,config,provider_id,reserved,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      jobId,
      projectId,
      user.id,
      kind,
      'queued',
      prompt,
      JSON.stringify({
        ...config,
        model: model?.id,
        fallback: !config.model || config.model === 'auto',
      }),
      provider,
      cost,
      now,
      now,
    );
    run(
      'UPDATE jobs SET chat_id=?,request_id=?,analytics_opt_in=? WHERE id=?',
      chatId,
      config.requestId || jobId,
      Number(analyticsContext.getStore() === true),
      jobId,
    );
    if (!config.target)
      run(
        "UPDATE chats SET updated_at=?,draft=CASE WHEN trim(draft)=? THEN '' ELSE draft END WHERE id=?",
        now,
        prompt.trim(),
        chatId,
      );
    else run('UPDATE chats SET updated_at=? WHERE id=?', now, chatId);
    if (kind === 'chat' || kind === 'agent')
      run(
        'INSERT INTO messages(id,project_id,role,content,created_at,chat_id) VALUES(?,?,?,?,?,?)',
        id(),
        projectId,
        'user',
        prompt,
        now,
        chatId,
      );
    event(jobId, 'status', { status: 'queued' });
    return one('SELECT * FROM jobs WHERE id=?', jobId);
  });
  track('run_submitted', user.id, {
    projectId,
    chatId: job.chat_id,
    jobId: job.id,
    requestId: job.request_id,
    kind,
  });
  return job;
}
const controllers = new Map<string, AbortController>();
export function cancelJob(job: any) {
  if (job.status === 'queued') {
    const cancelled = transaction(() => {
      if (
        !run(
          "UPDATE jobs SET status=?,updated_at=? WHERE id=? AND status='queued'",
          'cancelled',
          Date.now(),
          job.id,
        ).changes
      )
        return false;
      settle(job.id);
      return true;
    });
    if (!cancelled) return;
    run('UPDATE jobs SET finished_at=? WHERE id=?', Date.now(), job.id);
    event(job.id, 'status', { status: 'cancelled' });
    return;
  }
  if (job.kind === 'video' || job.provider_id === 'higgsfield')
    throw Object.assign(
      new Error('Generation has already been submitted. It will finish in the background'),
      { status: 409 },
    );
  controllers.get(job.id)?.abort(userCancellation);
}
async function saveMedia(jobId: string, data: Buffer, ext: string) {
  await mkdir(mediaPath, { recursive: true });
  await writeFile(join(mediaPath, jobId + '.' + ext), data);
  return { url: `/api/media/${jobId}`, extension: ext };
}
async function imageJob(job: any, signal: AbortSignal) {
  const config = JSON.parse(job.config);
  if (job.provider_id === 'google') {
    const bytes = await banana(job, config, mediaPath, signal);
    return saveMedia(job.id, bytes, imageFormat(bytes));
  }
  const client = new OpenAI({
    apiKey: credential('OPENAI_API_KEY'),
    maxRetries: 0,
    timeout: 180000,
  });
  const size =
    config.ratio === 'portrait'
      ? '1024x1536'
      : config.ratio === 'landscape'
        ? '1536x1024'
        : '1024x1024';
  const model = process.env.IMAGE_MODEL || 'gpt-image-2.6-flare';
  const price = imageCost(config);
  authorize(job.id, price);
  const result = config.referenceJobId
    ? await client.images.edit(
        {
          model,
          prompt: job.prompt,
          image: await toFile(
            await readFile(join(mediaPath, config.referenceJobId + '.png')),
            'reference.png',
            { type: 'image/png' },
          ),
          size,
          n: 1,
        },
        { signal },
      )
    : await client.images.generate(
        { model, prompt: job.prompt, size, n: 1, quality: 'medium' },
        { signal },
      );
  const base64 = result.data?.[0]?.b64_json;
  if (!base64) throw new Error('The provider returned no image');
  recordCost(job.id, 'openai', model, price, 'configured image rate');
  return saveMedia(job.id, Buffer.from(base64, 'base64'), 'png');
}
async function submitVideo(job: any) {
  const config = JSON.parse(job.config);
  if (['fal', 'higgsfield'].includes(job.provider_id)) {
    const task = await submitGeneration(job, config, mediaPath);
    run(
      "UPDATE jobs SET provider_task=?,status='waiting',updated_at=? WHERE id=?",
      task,
      Date.now(),
      job.id,
    );
    event(job.id, 'status', { status: 'waiting' });
    return;
  }
  const client = new RunwayML({
    apiKey: process.env.RUNWAYML_API_SECRET,
    maxRetries: 0,
    timeout: 60000,
  });
  const args = {
    model: 'gen4.5' as const,
    promptText: job.prompt,
    ratio: config.ratio === 'portrait' ? ('720:1280' as const) : ('1280:720' as const),
    duration: 5,
  };
  authorize(job.id, videoMaximum());
  const task = config.referenceJobId
    ? await client.imageToVideo.create({
        ...args,
        promptImage: `data:image/png;base64,${(await readFile(join(mediaPath, config.referenceJobId + '.png'))).toString('base64')}`,
      })
    : await client.textToVideo.create(args);
  run(
    'UPDATE jobs SET provider_task=?,status=?,updated_at=? WHERE id=?',
    task.id,
    'waiting',
    Date.now(),
    job.id,
  );
  event(job.id, 'status', { status: 'waiting' });
}
async function downloadOutput(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('Invalid provider output URL');
  const response = await fetch(url, { signal: AbortSignal.timeout(90000), redirect: 'error' });
  if (!response.ok || !response.body) throw new Error('Could not store provider output');
  if (Number(response.headers.get('content-length')) > 150_000_000)
    throw new Error('Video exceeds the storage limit');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as any) {
    size += chunk.length;
    if (size > 150_000_000) throw new Error('Video exceeds the storage limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function complete(job: any, result: unknown) {
  if (controllers.get(job.id)?.signal.aborted) throw new Error('Run cancelled');
  transaction(() => {
    run(
      'UPDATE jobs SET status=?,result=?,updated_at=? WHERE id=?',
      'completed',
      JSON.stringify(result),
      Date.now(),
      job.id,
    );
    settle(job.id);
  });
  run('UPDATE jobs SET finished_at=? WHERE id=?', Date.now(), job.id);
  event(job.id, 'status', { status: 'completed' });
  if (job.kind === 'chat' || job.kind === 'agent') {
    track('activated', job.user_id, {
      projectId: job.project_id,
      chatId: job.chat_id,
      jobId: job.id,
      requestId: job.request_id,
      kind: job.kind,
    });
  }
}
export async function pollVideo(job: any) {
  if (!one("SELECT id FROM jobs WHERE id=? AND status='waiting'", job.id)) return;
  if (Date.now() - job.created_at > 86400000) {
    if (!one('SELECT 1 FROM usage WHERE job_id=?', job.id))
      recordCost(
        job.id,
        job.provider_id,
        job.provider_id === 'runway' ? 'gen4.5' : job.kind,
        null,
        'provider timeout',
      );
    fail(
      job,
      'Video processing has exceeded 24 hours. Ask an operator to reconcile this provider task before retrying',
    );
    return;
  }
  try {
    if (['fal', 'higgsfield'].includes(job.provider_id)) {
      const url = await generationOutput(job);
      run('UPDATE jobs SET updated_at=? WHERE id=?', Date.now(), job.id);
      if (url === false) return fail(job, 'The provider could not complete generation.');
      if (!url) return;
      const bytes = await downloadOutput(url);
      complete(
        job,
        await saveMedia(job.id, bytes, job.kind === 'image' ? imageFormat(bytes) : 'mp4'),
      );
      return;
    }
    const client = new RunwayML({
      apiKey: process.env.RUNWAYML_API_SECRET,
      maxRetries: 0,
      timeout: 30000,
    });
    const task = await client.tasks.retrieve(job.provider_task);
    run('UPDATE jobs SET updated_at=? WHERE id=?', Date.now(), job.id);
    if (task.status === 'SUCCEEDED') {
      if (!one('SELECT 1 FROM usage WHERE job_id=?', job.id))
        recordCost(
          job.id,
          'runway',
          'gen4.5',
          videoCost(task.cost.credits),
          'reported provider credits',
        );
      const output = task.output[0];
      if (!output) throw new Error('Video output is missing');
      const result = await saveMedia(job.id, await downloadOutput(output), 'mp4');
      complete(job, result);
    } else if (task.status === 'FAILED' || task.status === 'CANCELLED') {
      fail(job, 'The video provider could not complete this generation');
    }
  } catch (error) {
    if (
      ['fal', 'higgsfield'].includes(job.provider_id) &&
      ([400, 401, 403, 404, 422].includes((error as any).status) ||
        (error as Error).message.includes('Connect your Higgsfield'))
    )
      return fail(job, 'Check your generation account and request.');
    run(
      'UPDATE jobs SET error=?,updated_at=? WHERE id=?',
      providerError(error),
      Date.now(),
      job.id,
    );
  }
}
function fail(job: any, error: string) {
  transaction(() => {
    run(
      'UPDATE jobs SET status=?,error=?,updated_at=? WHERE id=?',
      'failed',
      error,
      Date.now(),
      job.id,
    );
    settle(job.id);
  });
  run('UPDATE jobs SET finished_at=? WHERE id=?', Date.now(), job.id);
  event(job.id, 'status', { status: 'failed', error });
  track('run_failed', job.user_id, {
    projectId: job.project_id,
    chatId: job.chat_id,
    jobId: job.id,
    requestId: job.request_id,
    kind: job.kind,
  });
}
export async function processNext() {
  const job = transaction(() => {
    const next = one('SELECT * FROM jobs WHERE status=? ORDER BY created_at LIMIT 1', 'queued');
    if (next)
      run(
        'UPDATE jobs SET status=?,attempts=attempts+1,updated_at=? WHERE id=?',
        'running',
        Date.now(),
        next.id,
      );
    return next;
  });
  if (!job) return;
  run('UPDATE jobs SET started_at=? WHERE id=?', Date.now(), job.id);
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 600000);
  controllers.set(job.id, controller);
  event(job.id, 'status', { status: 'running' });
  try {
    syncBudget(job.user_id);
    const user = one('SELECT plan,suspended FROM users WHERE id=?', job.user_id);
    if (!user || user.suspended) reject('Account suspended', 403);
    if (!isSubscriber(user.plan) && ['image', 'video'].includes(job.kind))
      reject('Media generation requires a Runly subscription', 403);
    access(job.project_id, job.user_id, true);
    await analyticsContext.run(!!job.analytics_opt_in, () =>
      observe(job, async () => {
        if (job.kind === 'video' || job.provider_id === 'higgsfield') await submitVideo(job);
        else
          complete(
            job,
            job.kind === 'image'
              ? await imageJob(job, controller.signal)
              : await runAgent(job, controller.signal),
          );
      }),
    );
  } catch (error) {
    if (controller.signal.aborted) {
      transaction(() => {
        settle(job.id);
        run(
          'UPDATE jobs SET status=?,finished_at=?,updated_at=? WHERE id=?',
          'cancelled',
          Date.now(),
          Date.now(),
          job.id,
        );
      });
      event(job.id, 'status', { status: 'cancelled' });
    } else fail(job, providerError(error));
  } finally {
    clearTimeout(deadline);
    controllers.delete(job.id);
  }
}
export function startWorker() {
  // Never resubmit a paid request after an ambiguous crash. Persisted video task IDs remain pollable.
  for (const job of all('SELECT * FROM jobs WHERE status=?', 'running')) {
    if (job.provider_task) run('UPDATE jobs SET status=? WHERE id=?', 'waiting', job.id);
    else
      fail(
        job,
        'The server restarted during this run. Saved files are intact; review before starting again',
      );
  }
  let running = false,
    polling = false;
  const work = setInterval(() => {
    if (!running) {
      running = true;
      void processNext()
        .catch((e) => console.error('worker', e.message))
        .finally(() => {
          running = false;
        });
    }
  }, 750);
  const poll = setInterval(() => {
    if (!polling) {
      polling = true;
      void Promise.all(
        all(
          'SELECT * FROM jobs WHERE status=? AND updated_at<? LIMIT 10',
          'waiting',
          Date.now() - 5000,
        ).map(pollVideo),
      ).finally(() => {
        polling = false;
      });
    }
  }, 5500);
  return () => {
    clearInterval(work);
    clearInterval(poll);
    for (const controller of controllers.values()) controller.abort();
  };
}
