import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { issueImpression, maxImpressionNanos, rewardAd } from './budget.js';

function sponsorURL() {
  try {
    const url = new URL(process.env.RUNLY_AD_SPONSOR_URL || '');
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.hash &&
      !url.hostname.includes('*') &&
      url.origin !== process.env.APP_ORIGIN
    )
      return url;
  } catch {
    // Missing or invalid configuration keeps the placement off.
  }
  return null;
}

function partner() {
  const url = sponsorURL();
  const secret = process.env.RUNLY_AD_REWARD_SECRET?.trim();
  if (
    !url ||
    !secret ||
    secret.length < 32 ||
    process.env.RUNLY_AD_REWARDED_IMPRESSIONS_APPROVED !== 'true' ||
    process.env.LOCAL_MODE === 'true'
  )
    return null;
  return { url, secret };
}

// The native shell only receives the approved public frame origin at build time.
export function sponsorOrigins() {
  const url = process.env.RUNLY_DESKTOP_KEY ? sponsorURL() : partner()?.url;
  return url ? [url.origin] : [];
}

export const sponsorAvailable = () => !!partner();

export function sponsorPlacement(req: Request, res: Response) {
  const config = partner();
  const token = config && issueImpression(req.user.id);
  res.set('Cache-Control', 'private, no-store');
  if (!config || !token) return res.json({ sponsorUrl: null });
  // Fragments stay out of HTTP request logs. The partner reads the token in
  // its own sandbox and must independently verify viewability and revenue.
  config.url.hash = 'runly_impression=' + token;
  return res.json({ sponsorUrl: config.url.href });
}

const eventSchema = z.strictObject({
  type: z.literal('verified_display_impression'),
  eligible: z.literal(true),
  provider: z.string(),
  eventId: z.string().regex(/^[a-zA-Z0-9_:-]{8,160}$/),
  impressionToken: z.string().regex(/^[a-f0-9]{64}$/),
  revenueNanos: z.number().int().min(2).max(maxImpressionNanos),
  currency: z.literal('usd'),
});
export function adRewardWebhook(req: Request, res: Response) {
  const config = partner();
  if (!config) {
    res.sendStatus(503);
    return;
  }
  const { secret, url } = config;
  const timestamp = req.get('X-Runly-Reward-Timestamp') || '';
  const signature = req.get('X-Runly-Reward-Signature') || '';
  if (
    !/^\d{13}$/.test(timestamp) ||
    Math.abs(Date.now() - Number(timestamp)) > 300000 ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !Buffer.isBuffer(req.body)
  ) {
    res.sendStatus(401);
    return;
  }
  const expected = createHmac('sha256', secret)
    .update(timestamp + '.')
    .update(req.body)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
    res.sendStatus(401);
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(req.body.toString('utf8'));
  } catch {
    res.sendStatus(400);
    return;
  }
  const validated = eventSchema.safeParse(parsed);
  if (!validated.success || validated.data.provider !== url.hostname) {
    res.sendStatus(400);
    return;
  }
  const event = validated.data;
  res
    .set('Cache-Control', 'no-store')
    .json({
      received: true,
      credited: rewardAd(event.impressionToken, event.eventId, event.revenueNanos),
    });
}
