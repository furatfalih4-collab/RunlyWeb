# Deployment requirements

## Current runtime

One Node 24 process serves the built React client, JSON API, and a bounded background worker. SQLite WAL persists users, sessions, projects, memberships, files, conversations, jobs, events, usage, ledger, and audit records. Generated media is stored in a persistent private directory and streamed only after project authorization.

## Staging verification

The [Staging verification workflow](../.github/workflows/staging.yml) starts a disposable Supabase stack on pushes to `main`. It applies the repository migration and checks registration, sign-in, session revocation, and administrator authorization against Supabase Auth. The normal Checks workflow also uses Chromium to confirm that the public demo downloads the same HTML shown in Source.

The workflow’s manually triggered **Hosted integrations** job starts the production build on the runner’s loopback interface with a fresh SQLite database, a 150-credit limit, and workspace local mode disabled. Create a GitHub Actions environment named `staging`, restrict it to `main`, and set these values using separate test resources. GitHub environment secrets in private repositories require a plan that supports them. [GitHub environment setup](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

| Check                       | Environment secrets                                      | Environment variables                                                                                                          |
| --------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Supabase                    | `SUPABASE_ANON_KEY`, `STAGING_EMAIL`, `STAGING_PASSWORD` | `SUPABASE_URL`                                                                                                                 |
| OpenAI                      | `OPENAI_API_KEY`                                         | `OPENAI_MODEL`, `OPENAI_ECONOMY_MODEL`                                                                                         |
| Anthropic                   | `ANTHROPIC_API_KEY`                                      | `ANTHROPIC_MODEL`                                                                                                              |
| Gemini                      | `GEMINI_API_KEY`                                         | `GEMINI_MODEL`                                                                                                                 |
| Langfuse                    | `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`             | `LANGFUSE_BASE_URL`                                                                                                            |
| PostHog                     | `POSTHOG_PROJECT_TOKEN`, `POSTHOG_READ_TOKEN`            | `POSTHOG_PROJECT_ID`, `POSTHOG_API_HOST`, `POSTHOG_HOST` for non-US ingestion                                                  |
| Sentry                      | `SENTRY_DSN`, `SENTRY_READ_TOKEN`                        | `SENTRY_ORG`, `SENTRY_PROJECT`, optional `SENTRY_API_HOST`                                                                     |
| Social publishing, optional | `STAGING_SOCIAL_EMAIL`, `STAGING_SOCIAL_PASSWORD`        | `STAGING_SOCIAL_ORIGIN`, `STAGING_SOCIAL_PROVIDER`, `STAGING_SOCIAL_ACCOUNT_ID`, plus `STAGING_SOCIAL_MEDIA_URL` for Instagram |

Create one email-confirmed Supabase staging user and configure at least one AI provider with model IDs enabled for that account. Use an AI project with its own spending limit. The job runs a small chat and a file-building agent task. It checks streamed events, the saved response, and the generated preview. It reads the correlated workflow event back from Langfuse and PostHog, and reads a labeled backend probe exception back from Sentry. Use PostHog `query:read` and Sentry `project:read` tokens. [Supabase password sign-in](https://supabase.com/docs/guides/auth/passwords) · [Langfuse API](https://langfuse.com/docs/api-and-data-platform/features/public-api) · [PostHog query API](https://posthog.com/docs/sql) · [Sentry event API](https://docs.sentry.io/api/events/retrieve-an-event-for-a-project/)

Social publishing needs an HTTPS staging web deployment to complete the provider’s interactive OAuth flow. On the staging host, run one instance of the production container behind its reverse proxy with a dedicated domain, persistent data volume, and server-side OAuth configuration. Sign in with a dedicated Runly test user, open Connect, and complete OAuth consent for the nominated social test account. Set the provider’s account ID and staging origin in GitHub. Dispatch **Staging verification** with the publish input enabled to send one labeled test post. The workflow verifies the provider-returned post ID and does not retry an unconfirmed publish. Remove the test post from the provider afterward. YouTube currently supports connecting accounts only.

The hosted job reports missing configuration by name before attempting external work. To check those names locally without starting Runly or contacting any provider, run `node scripts/staging.mjs --preflight` with the staging environment loaded. The GitHub runner itself does not host a persistent public staging site.

## Before opening registration to customers

1. Configure an HTTPS origin and disable local mode. Put the server behind a reverse proxy; configure proxy trust only for that known proxy, rather than accepting arbitrary forwarded headers.
2. Verify API account access, generation quality, cancellation behavior, and cost reconciliation with real provider test runs.
3. Test Stripe webhooks and subscription renewal in test mode, including webhook retries and cancellation. Choose pricing that covers the worst-case model context and tool loop, media, sandbox time, and infrastructure.
4. Add verified email, password recovery, and a production identity provider if required. There is no outbound email transport in this build.
5. Exercise backups and restore for both SQLite and media. Do not copy a live WAL database without using the backup API or a consistent snapshot.
6. Set provider account spending limits. Configure the persistent DAILY_CREDIT_LIMIT and add dollar-level invoice reconciliation before sharing operator-funded keys with unrestricted signups.
7. Move queue leases to a dedicated queue, database to Postgres, media to object storage, and rate limits to shared storage before adding replicas. Current startup recovery assumes one worker owner.
8. Run deployment-specific load, penetration, dependency, and accessibility audits. The included checks are meaningful development checks, not an independent production certification.

## Recovery

Known video task IDs are polled after restart. Other in-flight requests are marked failed because the provider may already have charged them. Saved source files remain intact. Inspect provider history before granting a refund or submitting a replacement run. Logs and costs deliberately distinguish unknown/unpriced operations from successful free operations.

## Code execution

Users explicitly allow commands per run. E2B receives project source files, not platform provider keys. The sandbox has a five-minute lifetime and individual commands have a one-minute timeout. Dependencies and Git state are sandbox-local; UTF-8 project source is checkpointed after successful commands. New process replicas and advanced preview hosting need separate sandbox ownership and networking controls.
