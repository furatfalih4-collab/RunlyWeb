# Deployment requirements

## Current runtime

One Node 24 process serves the built React client, JSON API, and a bounded background worker. The configured database persists users, sessions, projects, memberships, files, conversations, jobs, events, usage, ledger, and audit records. Generated media is stored in a persistent private directory and streamed only after project authorization.

For a fresh Supabase deployment, set `DATABASE_URL` to the Session pooler URL with `sslmode=verify-full&sslrootcert=supabase/prod-ca-2021.crt` and start Runly from the checkout's root directory. On first startup it initializes the private `runly_app` schema and takes a session-level lock to enforce one runtime per database. Stop the local Runly process before starting the server if they share a database. The separate workspace RLS migration does not provision this runtime schema. Leave `DATABASE_URL` empty to use SQLite for local development. An existing SQLite deployment requires a separate import and backup before cutover.

## Private beta

Production always requires per-account approval. Keep WAITLIST_ENABLED=true to use the same gate locally. Only administrators and approved members can reach pricing, product navigation and the workspace.

1. Set `NODE_ENV=production`, `LOCAL_MODE=false`, `APP_ORIGIN=https://your-domain`, `AUTH_BACKEND=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL`, and a stable, secret `TOKEN_ENCRYPTION_KEY` (32 random bytes in base64). Enable Supabase email confirmations and allow the exact origin plus `/login` as a redirect.
2. Set RUNLY_ADMIN_EMAILS on the server to the comma-separated owner addresses. Keep these values out of version control. Each owner signs up and confirms their email before signing in, or uses a verified Google account. Unverified local signups cannot receive this grant. Set RUNLY_ADMIN_KEY_HASH to a server-only verifier in the same scrypt format as hashPassword. Only confirmed allowlisted owners can enter the key under Settings. Unlocking rotates the session and grants access only for that session. Removing an address or rotating the verifier revokes the corresponding access. Separately assigned manual roles stay intact. Positions are assigned on first authenticated enrollment, including existing members returning to the app. Already assigned numbers stay fixed. Names and avatars default to private. Sharing is reversible in Settings. Administrators can see all names.
3. Review Terms, Privacy and Refund drafts in src/pages/Policies.tsx with the operator's legal and support details before launch. Requests from signed-in users go to Admin dashboard / Waitlist. Marking a request resolved records a review status only. Process any refunds separately in Stripe.
4. Set Stripe recurring USD prices using the IDs in .env.example. The internal keys STARTER, STUDIO and PRO correspond to Plus, Pro and Max. Monthly totals are $30, $60 and $100. Quarterly totals are $81, $162 and $270 for three months with a 10% discount. Annual totals are $288, $576 and $960 for one year with a 20% discount. Each signed paid invoice grants the full period allowance once. Configure the webhook signing secret and the billing portal. Verify all prices in test mode before accepting payments. Joining the waitlist is free.
5. In Admin dashboard / Waitlist, approve or revoke individual accounts. Previous beta entry alone does not grant access under the new rules. Reapprove any returning members who need access. Revocation blocks subsequent requests. Background jobs and subscription renewals continue independently.

Project owners can publish a sandboxed snapshot of one saved HTML page to approved project members. The link requires sign-in. Each update replaces the snapshot and resets its page-open count. Moving a conversation or unpublishing removes its link. File favorites are local to the browser.

### Identity, privacy and help

Enable Google, Apple or GitHub in Supabase Auth. Each provider needs its own credentials in Supabase and the callback URL shown by Supabase. Allow `https://your-domain/api/auth/social/callback` under Supabase redirect URLs. Use the same origin as APP_ORIGIN. Only enabled methods appear. Test each provider on a secure staging domain with email verification enabled. The sign-in handoff uses an encrypted, ten-minute, HTTP-only PKCE cookie. See the [Supabase PKCE guide](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

The policy version in shared/access.ts identifies Terms, Privacy and Refund as one set. Keep a copy of each published set with its version. Bump the version and staging test when changing the agreement. Account acceptance records include the version, method and timestamp. Review the policies and consent flow for your operating regions. Optional browser analytics and browser error reporting start disabled. Cookies reopens the choice and Settings allows changes. Operational records are separate from optional browser reporting. The [ICO consent guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-manage-consent-in-practice/) is one reference for UK deployments.

Help includes Runly's social profiles. Set RUNLY_HELP_EMAILS to a comma-separated list of public addresses to enable mail links. No email address appears by default. The contact form sends requests to the Runly admin inbox only.

Run `npm run build` followed by `node scripts/waitlist-audit.mjs` with Playwright Chromium installed. This uses an ephemeral database and local authentication. The separate staging workflow verifies a rejected unconfirmed login, follows the confirmation link from the local Mailpit inbox and tests queue access against local Supabase.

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

## Launch monitoring

Start the reporting window on the confirmed public launch date in the launch timezone. Check the four sources daily through launch day 21, with reports on days 7, 14 and 21. Label data by environment and time window. Record what was inaccessible or incomplete and include a source link and sample size for each recommendation.

| Source   | Launch gate                                                                                                          | Daily evidence                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| PostHog  | Read back the signup-to-activation events from a dedicated staging project                                           | Verified signups, conversion and time between steps, AI submission blocks and failures, eligible D1 and D7 retention |
| Sentry   | Retrieve an intentional staging exception with its request ID and confirm production alert routing separately        | New issues, regressions, affected users, frequency, and the routes and releases involved                             |
| Loops    | With email send approval, confirm opt-in, both send times, delivered messages and working links in a dedicated inbox | Trigger acceptance, sends, delivery and bounce signals where available, clicks, unsubscribes and spam reports        |
| Feedback | Sign in as two users and confirm posting, discovery, voting and moderation work                                      | Deduplicated reports, reproduction evidence, unique votes, and joinable crash or funnel evidence                     |

### Analytics event definitions

Use unique users in the PostHog funnel. Filter for verified signup and exclude local fixtures and QA accounts. `signup_submitted` records a form submission accepted for processing. `signup_verification_required` records a verification response. These attempt IDs do not carry identity across devices, so use them for aggregate attempt counts.

- `signup_completed` with `verified=true` is the first verified account created through Runly signup and issued a session. A later sign-in does not count again.
- `workspace_ready` marks the first successful authenticated workspace configuration request.
- `run_submitted` marks an AI request committed to the queue. Use `run_submission_blocked` and its HTTP status to study attempts that never reached the worker.
- `activated` marks the first chat or build run that completed and saved its result. The launch activation rate is the share of verified signups that reached this state within 24 hours.
- Use another `run_submitted`, project creation, or conversation creation on D1 and D7 as meaningful return activity. Use only cohorts old enough to have completed the interval.

Use a staging Sentry project to test ingestion independently of AI and email with `node --import tsx scripts/staging.mjs --sentry-only`. Set `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, and a read token in a secure environment. Set up native Sentry alerts for new high-impact signup or AI errors, regressions, and spikes. An event reported by a live provider and a daily check-in have different detection times. [PostHog funnels](https://posthog.com/docs/product-analytics/funnels) · [PostHog retention](https://posthog.com/docs/product-analytics/retention) · [Sentry event verification](https://docs.sentry.io/api/events/retrieve-an-event-for-a-project/)

### Welcome workflow

The Loops event is `runly_verified_signup`. Runly queues it after a new Supabase user verifies their address, signs in, and has chosen the two onboarding emails. The Loops contact sync preserves the contact’s subscription state, and retries reuse the same event key. Trigger acceptance indicates Loops acknowledged the event. Delivery and engagement come from Loops metrics.

Use a one-time event trigger and a 24-hour delay between messages. Keep the workflow in draft and `LOOPS_WELCOME_ENABLED=false` until sending is approved. Configure `LOOPS_API_KEY` as a backend secret after setting up the sending domain and unsubscribe handling. Use the deployed HTTPS origin for links.

| Timing                    | Subject                              | Draft                                                                                                                                                                                 | Link         |
| ------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| After the verified signup | Start your first Runly conversation  | Open Runly and tell it one job you’d like to get done. Try “Build a booking page for my studio with a service list and a contact form.” Read the first result and ask for one change. | `/workspace` |
| 24 hours later            | Start with an example you can change | If you’re still deciding what to build, open Starting points and choose a project. Ask Runly to change one thing, then check the result in the preview.                               | `/templates` |

For the inbox check, confirm an opted-out signup receives no workflow event. Use a second, approved test address for both messages. Compare the actual sent timestamps to the trigger and delay, open each link signed out, then confirm it reaches the intended page after sign-in. Check for click records and any sandbox delivery or bounce errors. [Loops signup workflows](https://loops.so/resources/send-welcome-email-after-signup) · [Loops email metrics](https://loops.so/changelog/email-metrics-api-chatgpt)

## Before opening registration to customers

1. Configure an HTTPS origin and disable local mode. Put the server behind a reverse proxy; configure proxy trust only for that known proxy, rather than accepting arbitrary forwarded headers.
2. Verify API account access, generation quality, cancellation behavior, and cost reconciliation with real provider test runs.
3. Test Stripe webhooks and subscription renewal in test mode, including webhook retries and cancellation. Choose pricing that covers the worst-case model context and tool loop, media, sandbox time, and infrastructure.
4. Add verified email, password recovery, and a production identity provider if required. There is no outbound email transport in this build.
5. Exercise database and media backup and restore. For SQLite development databases, use the backup API or a consistent snapshot.
6. Set provider account spending limits. Configure the persistent DAILY_CREDIT_LIMIT and add dollar-level invoice reconciliation before sharing operator-funded keys with unrestricted signups.
7. Move queue leases to a dedicated queue, media to object storage, and rate limits to shared storage before adding replicas. Current startup recovery assumes one worker owner.
8. Run deployment-specific load, penetration, dependency, and accessibility audits. The included checks are meaningful development checks, not an independent production certification.

## Recovery

Known video task IDs are polled after restart. Other in-flight requests are marked failed because the provider may already have charged them. Saved source files remain intact. Inspect provider history before granting a refund or submitting a replacement run. Logs and costs deliberately distinguish unknown/unpriced operations from successful free operations.

## Code execution

Users explicitly allow commands per run. E2B receives project source files, not platform provider keys. The sandbox has a five-minute lifetime and individual commands have a one-minute timeout. Dependencies and Git state are sandbox-local; UTF-8 project source is checkpointed after successful commands. New process replicas and advanced preview hosting need separate sandbox ownership and networking controls.
