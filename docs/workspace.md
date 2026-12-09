# Runly workspace

The application uses the existing React/Vite client, Express server, SQLite store, durable worker, Stripe billing, and E2B sandbox integration. The supplied Rakazo archive was inspected as a reference; its independent Prisma/Postgres stack was not imported. The original Runly mark and public marketing page are retained.

## Data and navigation

`/` is public marketing. `/login` and `/signup` are full-page forms. Signed-in users visiting any of these routes are redirected to `/workspace`. Marketing prompts survive authentication through the existing deduplicated project-intent flow. Registration cannot grant administrator privileges.

`/workspace`, `/chats`, `/projects`, `/project/:id`, `/chat/:id`, `/plugins`, `/connect`, `/settings`, `/usage`, and `/admin` are authenticated application routes. API authorization remains authoritative regardless of frontend navigation. The sidebar groups conversations by project ID, with separate personal conversations, persisted collapse/theme preferences, and mobile navigation.

The additive migration in `server/db.ts` creates a chat for each legacy project containing work and links existing messages and jobs. It does not replace users, balances, files, or histories. A standalone chat owns a hidden project to isolate its files from other conversations. Project instructions, knowledge uploads and the brief are shared. Conversation attachments, build outputs, previews and message histories follow the chat. Legacy files are assigned by revision history or to the oldest conversation if the origin is unknown. Context is bounded to 24,000 characters of ranked project excerpts and 40 recent chat messages; it is not unlimited memory. UTF-8 attachments use the existing 200 KB/file, 200 files/2 MB project limits.

Back up the SQLite database and media before deployment. Continue to run one API/worker process. This implementation does not migrate live data to Postgres or provide horizontal worker coordination.

## Authentication and RLS

Existing scrypt/password sessions remain supported. Development now defaults to real sign-in. Set `LOCAL_MODE=true` explicitly for the original loopback development account; never enable it in production.

For Supabase identity, set `AUTH_BACKEND=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `TOKEN_ENCRYPTION_KEY` in the backend environment. Supabase sign-in/signup and `getUser` run on the server. Email verification must succeed before an identity maps to a local account. Existing matching verified email accounts retain their original projects and role. User metadata cannot grant administrator access. Access/refresh tokens are encrypted behind HttpOnly server sessions, and remote identity is verified on authenticated requests. No service-role key is needed or sent to the browser.

`supabase/migrations/202612070001_workspace.sql` provides a separate deployment schema with RLS for projects, members, chats, messages, files, runs, events, and plugin preferences. Encrypted connections and administrator grants are private tables with no client access. Applying it does **not** switch the runtime SQLite store. Its policies are executed in the embedded PostgreSQL test engine against anonymous, owner, viewer, editor, and revoked-member roles. A hosted Supabase deployment still needs configuration and staging validation.

## Runs and plugins

The same worker reserves credits atomically, streams provider output, executes approved tools, persists files, and records actual events. `/api/jobs/:id/events` replays persisted SSE events, including `Last-Event-ID` reconnection. `/activity` returns durable events, workflow timestamps, and file revisions. Running/completed/failed tool statuses come from execution results. Nonzero command exits are failures. Cancellation aborts streaming and kills an active sandbox; requests with ambiguous provider expenditure are not blindly retried or refunded.

The UI shows workflow summaries and tool output, never private model reasoning. Inline previews remain sandboxed self-contained HTML or Markdown. Arbitrary React/Vite dev-server previews, public deployment, and a host terminal are not implemented; editable sources and ZIP export remain available.

`server/plugins.ts` is a server-owned registry of manifests, JSON schemas, permissions, and handlers. The discovery UI reads this registry, so adding a backend integration does not require a new frontend screen. Handlers are invoked only after checking the user’s enabled preferences and the run’s selected tools. The current handlers search project files, summarize CSV data, and save content drafts. No arbitrary uploaded plugin code is evaluated. Agents cannot publish posts.

## Official account connections

Set a stable `APP_ORIGIN` and a 32-byte base64 `TOKEN_ENCRYPTION_KEY` using deployment secrets. Rotating the key requires re-encrypting stored tokens or reconnecting accounts; do not discard it on restart. Register the exact callback `/api/connections/<provider>/callback` with each provider. Client IDs/secrets are server environment variables only. Missing credentials leave Connect visibly unavailable.

| Account   | Environment                                                            | Implemented scope                                                                                |
| --------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Instagram | `INSTAGRAM_CLIENT_ID`, `INSTAGRAM_CLIENT_SECRET`, `META_GRAPH_VERSION` | Business/creator identity, long-lived token exchange/refresh, image posts from public HTTPS URLs |
| Facebook  | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET`, `META_GRAPH_VERSION`   | Managed Page identity and text Page posts; no personal-profile publishing                        |
| X         | `X_CLIENT_ID`, `X_CLIENT_SECRET`                                       | PKCE, identity, refresh, text posts subject to access tier                                       |
| LinkedIn  | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_API_VERSION` | OpenID identity and member text posts; approved products/scopes required                         |
| YouTube   | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`                           | PKCE, channel identity/read-only access and refresh; no video upload                             |

OAuth states are random, short-lived, one-time, and tied to the current account. Tokens use authenticated AES-256-GCM encryption and are excluded from API responses. Expired accounts refresh where supported or require reconnection. Disconnect removes Runly’s stored token and cancels scheduled posts; users can separately revoke the app in the provider’s account settings. Draft creation is private. Publishing requires an explicit user action or a user-approved schedule. The scheduler claims each due post once; ambiguous failures move to review rather than automatically posting again. A process interrupted while publishing also requires operator review.

All external OAuth and publishing endpoints require provider approval and a live staging round trip before launch. Automated tests use controlled responses at the official adapter boundary; no live social account was connected during development.

## Observability and operations

Langfuse uses its OTEL span processor and official tracing SDK, with agent roots and generation/tool children. Model usage and estimated cost are attached without exporting conversation text or files. Configure `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `LANGFUSE_BASE_URL` for your Langfuse deployment.

PostHog uses `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` for backend events and frontend product events. The ingestion token is public by design; it is unrelated to AI provider credentials. Session replay is disabled by default, with an account opt-in. All input/text is masked, and conversation/file/tool-output containers are blocked. Sentry uses `SENTRY_DSN` on the backend and optional `SENTRY_PUBLIC_DSN` in the browser. Workflow/request/project/user IDs correlate exceptions; browser request data is removed before export. No private observability administration credentials are exposed.

The administrator screen reads actual users, workflow records, tokens, recorded costs, credit reservations, Stripe paid-invoice receipts, model timings, sandbox time, exceptions, and operational alerts. Active users are based on recorded product actions within 30 days. Admins can manage user limits and sessions, archive and restore projects and chats, configure maintenance and registration, and change AI routing. API key overrides require the encrypted vault. Removing an override restores the environment default. The activity log records changes without key values. The server checks the database role on every admin request. Grant administrator access from the server with `npm run admin -- verified-owner@example.com` after verifying the owner.

Text costs are estimates from server model rates; image/unpriced costs remain explicit. Sandbox costs are unpriced unless `E2B_COST_PER_SECOND_USD` is supplied. Credits are distinct from provider costs. Invoice reconciliation and complete infrastructure accounting are still needed for reliable margins, so margins are not invented. Alerts for daily spend, per-user consumption, repeated failures, and stale workflows use configurable thresholds. External alert delivery and provider billing reconciliation are not implemented.

## Verification

Run `node scripts/workspace-audit.mjs` after building for responsive and session checks. Run `npm run lint`, `npm test`, `npm run build`, `npm run smoke`, and `npm audit`. The tests cover migration preservation, authorization/RLS, separated histories, plugin functionality, actual worker streaming/tool persistence, OAuth state/PKCE/encryption, private content drafts, billing deduplication, previews, credit limits, and server-managed provider configuration.

Browser checks cover signup, workspace entry, project creation, project chat creation, plugin enablement, unavailable AI/account states, mobile navigation, and both themes. Paid AI generation, E2B execution, live social publishing, hosted Supabase identity, and observability delivery need real deployment accounts and have not been claimed as live-tested.

The requested daisyUI skill was installed using `npx skills add saadeghi/daisyui --agent codex --yes`. The interface uses daisyUI 5 with a prefix to preserve the existing component system, Tailwind 4, and GSAP. The design follows [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop), CC BY 4.0: quiet chrome, monochrome materials, consistent spacing, and restrained motion.
