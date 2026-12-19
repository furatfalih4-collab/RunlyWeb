import { AsyncLocalStorage } from 'node:async_hooks';
import * as Sentry from '@sentry/node';
import { PostHog } from 'posthog-node';
import { BasicTracerProvider } from '@opentelemetry/sdk-trace-base';
import { trace } from '@opentelemetry/api';
import { LangfuseSpanProcessor } from '@langfuse/otel';
import { startObservation, type LangfuseAgent } from '@langfuse/tracing';
import { all, one, run, id, databaseSql } from './db.js';
import { errorDataCollection } from '../shared/error-reporting.js';
export const analyticsContext = new AsyncLocalStorage<boolean>();
const posthog = process.env.POSTHOG_PROJECT_TOKEN
  ? new PostHog(process.env.POSTHOG_PROJECT_TOKEN, {
      host: process.env.POSTHOG_HOST || 'https://us.i.posthog.com',
      disableGeoip: true,
    })
  : null;
if (process.env.SENTRY_DSN)
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    tracesSampleRate: Number(process.env.SENTRY_TRACE_SAMPLE_RATE || 0.1),
    dataCollection: errorDataCollection,
    beforeSend(event) {
      delete event.request;
      return event;
    },
  });
const tracing =
  process.env.LANGFUSE_SECRET_KEY && process.env.LANGFUSE_PUBLIC_KEY
    ? new BasicTracerProvider({ spanProcessors: [new LangfuseSpanProcessor()] })
    : null;
if (tracing) trace.setGlobalTracerProvider(tracing);
export function track(event: string, userId: string, properties: Record<string, unknown> = {}) {
  const written = run(
    'INSERT INTO product_events VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
    id(),
    userId,
    event,
    properties.projectId || null,
    properties.chatId || null,
    properties.jobId || null,
    properties.requestId || null,
    JSON.stringify(properties),
    Date.now(),
  );
  if (written.changes && analyticsContext.getStore() === true)
    posthog?.capture({ distinctId: userId, event, properties });
}
export function captureError(
  error: unknown,
  context: {
    userId?: string;
    projectId?: string;
    jobId?: string;
    requestId?: string;
    method?: string;
  },
) {
  const message = error instanceof Error ? error.message : 'Operation failed';
  run(
    'INSERT INTO operational_errors VALUES(?,?,?,?,?,?,?)',
    id(),
    context.userId || null,
    context.projectId || null,
    context.jobId || null,
    context.requestId || null,
    message.slice(0, 2000),
    Date.now(),
  );
  return Sentry.withScope((scope) => {
    if (context.userId) scope.setUser({ id: context.userId });
    for (const [k, v] of Object.entries(context)) if (v) scope.setTag(k, v);
    return Sentry.captureException(error);
  });
}
const workflows = new Map<string, LangfuseAgent>();
export async function observe<T>(job: any, work: () => Promise<T>) {
  const span = tracing
    ? startObservation(
        'agent.run',
        {
          metadata: {
            userId: job.user_id,
            sessionId: job.chat_id,
            projectId: job.project_id,
            workflowId: job.id,
            requestId: job.request_id,
            kind: job.kind,
          },
        },
        { asType: 'agent' },
      )
    : undefined;
  if (span) {
    span.otelSpan.setAttributes({
      'langfuse.user.id': job.user_id,
      'langfuse.session.id': job.chat_id || job.project_id,
    });
    workflows.set(job.id, span);
  }
  track('run_started', job.user_id, {
    projectId: job.project_id,
    chatId: job.chat_id,
    jobId: job.id,
    requestId: job.request_id,
  });
  try {
    const result = await work();
    track('run_' + one('SELECT status FROM jobs WHERE id=?', job.id)?.status, job.user_id, {
      projectId: job.project_id,
      chatId: job.chat_id,
      jobId: job.id,
      requestId: job.request_id,
    });
    return result;
  } catch (error) {
    span?.update({ level: 'ERROR', statusMessage: 'Workflow failed' });
    captureError(error, {
      userId: job.user_id,
      projectId: job.project_id,
      jobId: job.id,
      requestId: job.request_id,
    });
    throw error;
  } finally {
    span?.end();
    workflows.delete(job.id);
  }
}
export function generationObservation(job: any, model: string) {
  return workflows
    .get(job.id)
    ?.startObservation(
      'model.request',
      { model, metadata: { workflowId: job.id, projectId: job.project_id } },
      { asType: 'generation' },
    );
}
export function toolObservation(job: any, name: string) {
  return workflows
    .get(job.id)
    ?.startObservation(
      name,
      { metadata: { workflowId: job.id, projectId: job.project_id } },
      { asType: 'tool' },
    );
}
export async function shutdownTelemetry() {
  await Promise.allSettled([posthog?.shutdown(), tracing?.shutdown(), Sentry.close(2000)]);
}
export function refreshAlerts() {
  const since = Date.now() - 86400000;
  const add = (kind: string, resource: string, message: string, severity = 'warning') =>
    run(
      'INSERT INTO alerts VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
      id(),
      kind,
      resource,
      message,
      severity,
      null,
      Date.now(),
    );
  for (const row of all(
    'SELECT user_id,SUM(charged)/10000000.0 consumed FROM budget_runs WHERE settled_at>? GROUP BY user_id HAVING SUM(charged)/10000000.0>?',
    since,
    Number(process.env.ALERT_USER_DAILY_CREDITS || 2000),
  ))
    add('consumption', row.user_id, `${row.consumed} credits used in the last 24 hours`);
  const costs = one('SELECT SUM(cost_usd) total FROM usage WHERE created_at>?', since)?.total || 0;
  if (costs > Number(process.env.ALERT_DAILY_COST_USD || 50))
    add(
      'spending',
      'daily',
      `Recorded provider cost reached $${costs.toFixed(2)} in 24 hours`,
      'critical',
    );
  for (const row of all(
    "SELECT provider_id,COUNT(*) n FROM jobs WHERE status='failed' AND created_at>? GROUP BY provider_id HAVING COUNT(*)>=?",
    since,
    Number(process.env.ALERT_FAILURE_COUNT || 3),
  ))
    add(
      'provider',
      row.provider_id || 'unknown',
      `${row.n} failed workflows in the last 24 hours`,
      'critical',
    );
  for (const row of all(
    "SELECT id FROM jobs WHERE status IN ('queued','running','waiting') AND updated_at<?",
    Date.now() - 600000,
  ))
    add('timeout', row.id, 'Workflow has had no update for ten minutes');
}
export function operations() {
  refreshAlerts();
  const today = Math.floor(Date.now() / 86400000) * 86400000;
  const from = today - 29 * 86400000;
  const days = all(
    `SELECT ${databaseSql.utcDay} AS "day",COUNT(*) requests,SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) failures FROM jobs WHERE created_at>=? GROUP BY "day" ORDER BY "day"`,
    from,
  );
  const daily = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(from + i * 86400000).toISOString().slice(0, 10);
    const row = days.find((d) => d.day === day);
    return { day, requests: Number(row?.requests || 0), failures: Number(row?.failures || 0) };
  });
  return {
    daily,
    finances: one(`SELECT
      (SELECT COALESCE(SUM(amount_minor),0) FROM revenue WHERE lower(currency)='usd') receipts,
      (SELECT COUNT(*) FROM revenue WHERE lower(currency)<>'usd') foreign_receipts,
      (SELECT COUNT(*) FROM usage WHERE cost_usd IS NULL) missing,
      (SELECT COUNT(*) FROM infrastructure_usage i WHERE cost_usd IS NULL AND NOT EXISTS (SELECT 1 FROM usage s WHERE s.job_id=i.job_id AND s.provider='e2b')) missing_infra,
      (SELECT COALESCE(SUM(cost_usd),0) FROM infrastructure_usage i WHERE NOT EXISTS (SELECT 1 FROM usage s WHERE s.job_id=i.job_id AND s.provider='e2b')) historical_infra,
      (SELECT COALESCE(SUM(charged),0) FROM budget_runs) spent,
      (SELECT COALESCE(SUM(held),0) FROM budget_runs WHERE charged IS NULL) pending`),
    snapshotAt: Date.now(),
    inbox: one(
      'SELECT (SELECT COUNT(*) FROM waitlist) waiting, (SELECT COUNT(*) FROM member_requests WHERE resolved_at IS NULL) unresolved,(SELECT COUNT(*) FROM users WHERE suspended=1) suspended',
    ),
    totals: one(
      `SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(DISTINCT e.user_id) FROM product_events e JOIN users u ON u.id=e.user_id WHERE e.created_at>?) "activeUsers",
         (SELECT COUNT(*) FROM jobs) requests,(SELECT COALESCE(SUM(input_tokens+output_tokens),0) FROM usage) tokens,
         (SELECT COALESCE(SUM(cost_usd),0) FROM usage WHERE cost_basis<>'credits') "recordedCost",

         (SELECT AVG(finished_at-started_at) FROM jobs WHERE finished_at IS NOT NULL AND started_at IS NOT NULL) "responseMs"`,
      Date.now() - 30 * 86400000,
    ),

    byUser: all(
      `SELECT u.id,u.name,COALESCE(s.requests,0) requests,COALESCE(s.cost,0) cost_usd,COALESCE(s.tokens,0) tokens,COALESCE(b.spent,0) spent
      FROM users u LEFT JOIN (SELECT user_id,COUNT(*) requests,SUM(cost_usd) cost,SUM(input_tokens+output_tokens) tokens FROM usage WHERE cost_basis<>'credits' GROUP BY user_id) s ON s.user_id=u.id
      LEFT JOIN (SELECT user_id,SUM(charged) spent FROM budget_runs GROUP BY user_id) b ON b.user_id=u.id
      ORDER BY cost_usd DESC`,
    ),
    byProject: all(
      'SELECT p.id,p.name,COALESCE(SUM(u.cost_usd),0) cost_usd,COALESCE(SUM(u.input_tokens+u.output_tokens),0) tokens FROM projects p LEFT JOIN jobs j ON j.project_id=p.id LEFT JOIN usage u ON u.job_id=j.id GROUP BY p.id ORDER BY cost_usd DESC LIMIT 100',
    ),
    models: all(
      "SELECT u.provider,u.model,COUNT(*) requests,SUM(u.input_tokens+u.output_tokens) tokens,SUM(u.cost_usd) cost_usd,AVG(j.finished_at-j.started_at) latency_ms FROM usage u LEFT JOIN jobs j ON j.id=u.job_id WHERE u.cost_basis<>'credits' GROUP BY u.provider,u.model",
    ),
    revenue: all('SELECT currency,SUM(amount_minor) amount_minor FROM revenue GROUP BY currency'),
    sandbox: one(
      'SELECT COUNT(*) sessions,SUM(duration_ms) duration_ms,SUM(cost_usd) cost_usd FROM infrastructure_usage WHERE kind=?',
      'sandbox',
    ),
    alerts: all(
      'SELECT * FROM alerts WHERE acknowledged_at IS NULL ORDER BY created_at DESC LIMIT 100',
    ),
    errors: all('SELECT * FROM operational_errors ORDER BY created_at DESC LIMIT 100'),
    telemetry: { langfuse: !!tracing, posthog: !!posthog, sentry: !!process.env.SENTRY_DSN },
    health: {
      database: !!one('SELECT 1 ok'),
      queue: one("SELECT COUNT(*) n FROM jobs WHERE status='queued'")?.n,
      uptimeSeconds: Math.floor(process.uptime()),
    },
  };
}
