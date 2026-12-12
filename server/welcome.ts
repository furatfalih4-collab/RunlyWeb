import { one, run } from './db.js';
import { analyticsContext, captureError, track } from './telemetry.js';

export function welcomeEnabled() {
  return (
    process.env.AUTH_BACKEND === 'supabase' &&
    process.env.LOOPS_WELCOME_ENABLED === 'true' &&
    Boolean(process.env.LOOPS_API_KEY?.trim())
  );
}

const workflowEvent = 'runly_verified_signup';
export function queueWelcome(userId: string) {
  if (!welcomeEnabled()) return;
  const now = Date.now();
  run(
    "INSERT INTO welcome_events(user_id,status,created_at,next_attempt_at,analytics_opt_in) VALUES(?,'pending',?,?,?) ON CONFLICT DO NOTHING",
    userId,
    now,
    now,
    Number(analyticsContext.getStore() === true),
  );
}

class LoopsError extends Error {
  constructor(readonly status: number) {
    super(`Loops welcome request returned HTTP ${status}`);
  }
}

async function send(path: string, method: string, payload: object, key?: string) {
  const response = await fetch('https://app.loops.so/api/v1/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + process.env.LOOPS_API_KEY,
      'Content-Type': 'application/json',
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: JSON.stringify(payload),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new LoopsError(response.status);
  if ((await response.json()).success !== true)
    throw new Error('Loops did not acknowledge the request');
}

export async function deliverWelcome() {
  if (!welcomeEnabled()) return;
  const now = Date.now();
  // Loops keeps idempotency keys for 24 hours. Never retry an event past that window.
  run(
    "UPDATE welcome_events SET status='review' WHERE status='pending' AND created_at<=?",
    now - 23 * 3600000,
  );
  const item = one<{
    user_id: string;
    attempts: number;
    analytics_opt_in: number;
    email: string;
    contact_synced_at: number | null;
  }>(
    `SELECT w.user_id,w.attempts,w.analytics_opt_in,u.email,w.contact_synced_at FROM welcome_events w
     JOIN users u ON u.id=w.user_id WHERE w.status='pending' AND w.next_attempt_at<=?
     ORDER BY w.created_at LIMIT 1`,
    now,
  );
  if (!item) return;
  if (
    !run(
      "UPDATE welcome_events SET status='sending',attempts=attempts+1 WHERE user_id=? AND status='pending'",
      item.user_id,
    ).changes
  )
    return;
  const contact = { email: item.email, userId: item.user_id };
  let sendingEvent = Boolean(item.contact_synced_at);
  try {
    if (!sendingEvent) {
      // This contact opted in during signup. Leave Loops subscription and suppression state intact.
      await send('contacts/update', 'PUT', contact);
      run(
        'UPDATE welcome_events SET contact_synced_at=? WHERE user_id=?',
        Date.now(),
        item.user_id,
      );
      sendingEvent = true;
    }
    await send(
      'events/send',
      'POST',
      { ...contact, eventName: workflowEvent },
      'runly-welcome:' + item.user_id,
    );
  } catch (error) {
    const status = error instanceof LoopsError ? error.status : 0;
    const retry = (!status || status === 429 || status >= 500) && item.attempts < 3;
    run(
      'UPDATE welcome_events SET status=?,next_attempt_at=? WHERE user_id=?',
      retry ? 'pending' : sendingEvent ? 'review' : 'failed',
      now + 60000 * 2 ** item.attempts,
      item.user_id,
    );
    if (!retry) {
      analyticsContext.run(!!item.analytics_opt_in, () =>
        track('welcome_trigger_unconfirmed', item.user_id, { status }),
      );
      captureError(
        new Error(`Welcome trigger needs review (Loops HTTP ${status || 'unavailable'})`),
        {
          userId: item.user_id,
        },
      );
    }
    return;
  }
  run("UPDATE welcome_events SET status='accepted' WHERE user_id=?", item.user_id);
  analyticsContext.run(!!item.analytics_opt_in, () =>
    track('welcome_trigger_accepted', item.user_id),
  );
}

export function startWelcomeWorker() {
  // The previous process may have stopped after Loops accepted the event.
  run("UPDATE welcome_events SET status='pending' WHERE status='sending'");
  let active: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (!active)
      active = deliverWelcome()
        .catch(() => console.error('Runly welcome worker failed'))
        .finally(() => {
          active = undefined;
        });
  }, 5000);
  timer.unref();
  return () => {
    clearInterval(timer);
    return active;
  };
}
