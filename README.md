# Runly

## Static website migration

The new independent website is in `site/`. It uses Vite, TypeScript, React, Tailwind and React Router. Public pages are pre-rendered during the build; account screens render in the browser and retrieve authoritative account, plan, release and usage data from RunlyServer. The static output does not include the legacy editor or a Node business server.

```sh
npm ci
npm run dev:site
npm run dev:waitlist # the waitlist with sample people
npm run dev:account # the site with a local sample account
npm run build:site
npm run preview:site
# With Playwright Chromium installed:
npm run smoke:site
```

The development and preview Vite servers proxy `/v1` to the local Rust account service (port 8080). Deploy only `dist/site/` to a CDN/static hosting service. `dist/site-render/` is a build-time intermediate. Serve directory index files, and use `spa.html` as the fallback for client routes. See [Static migration deployment](docs/static-site.md) for API origins, deployment and verification. The existing workspace and Node service remain available via the original scripts and deployment during migration.

The new site passed independent build and browser tests with isolated API fixtures. Switching public traffic requires the integrated Rust service and desktop replacement verification, a secure production browser session design, an approved download manifest, and reconciliation of original account/project data.

The website handles the Windows download, account access, subscriptions and administration. Open projects, chat and edit video in [Runly Desktop](https://github.com/furatfalih4-collab/runly-desktop). Workspace API calls require a paired desktop session.

## Preview with the Windows app

Build the site with `npm run build`. Copy the separately built Windows installer to `dist/downloads/RunlySetup.exe` on the server. This file is excluded from Git. The download dialog checks for it before offering a download.

The preview app uses `http://127.0.0.1:5182` for sign-in and billing. For a local pairing test, set `HOST=127.0.0.1`, `PORT=5182` and `APP_ORIGIN=http://127.0.0.1:5182`, then run `npm start` with the local development settings below. Sign in at `/account`, choose **Get code** and enter it within two minutes in the app under **Link account**. Browser sign-out revokes the linked session.

## Run locally

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The API runs on port 3001. The waitlist is on by default. See [waitlist setup](docs/deployment.md#private-beta) for Supabase, billing periods and individual access approvals. For isolated development without Supabase, set `AUTH_BACKEND=local` and `NODE_ENV=development`. Set `WAITLIST_ENABLED=false` only for isolated workspace development. Production always requires an administrator or individual approval. Development uses full-page registration and sign-in; projects and files are saved in `data/runly.db`. Set `LOCAL_MODE=true` explicitly to access the original loopback-only development account. The 1,000 local credits are a testing allowance, not a payment or provider balance. No AI outputs or production activity are fabricated.

Copy `.env.example` to `.env` to configure providers. Restart the API after changing credentials. The app does not need an AI key for project creation, templates, editing, previews, ZIP export, or account management.

## Platform and desktop features

- Responsive React workspace with supplied Runly branding, dark/light themes, project search, templates, and keyboard shortcuts.
- Projects, conversations, source files, archiving, deletion, profile editing, sharing with registered accounts, and viewer/editor/owner authorization.
- Isolated inline previews for self-contained HTML, Markdown rendering, text-file attachments, and ZIP exports.
- Text streaming through OpenAI Responses, Anthropic Messages, and compatible Google, xAI, and Moonshot adapters. Server-managed model registry, premium gating, safe fallback before any streamed output, explicit provider errors, token records, and estimated text cost records.
- A bounded 12-step coding agent with native tool-call transcripts, persistent file tools, a skills registry, and opt-in E2B execution. Commands run outside the API host and project files are checkpointed in the configured database.
- Nano Banana, Kling via fal, OpenAI images and Runway video with PNG reference uploads. Video tasks are persisted and polled; completed media is copied into private server storage.
- Durable database queue, atomic credit reservations, concurrency limits, queued-cancellation refunds, reconnectable event history, and conservative recovery after interrupted requests.
- Scrypt passwords, hashed session tokens, HttpOnly cookies, origin checks, request validation, rate limits, server-side authorization, and production local-mode lockout.
- Stripe Checkout, customer portal, signature-verified and deduplicated webhooks, paid-invoice credits, cancellation handling, and operator credit grants.
- Administration for account balances, recent jobs, audit records, estimated provider costs, and explicitly unpriced records.

## Workspace redesign

The public marketing site and full-page login/signup routes are separated from the authenticated application. Signed-in visits to public entry routes redirect into the workspace. Existing histories migrate into chats within their original projects. New standalone chats have separate storage; project chats share only their own project’s brief and files.

The application includes conversation search across names and history, rename/archive/delete, persistent drafts, project management, text attachments, file editing/export, media generation, a streamed execution timeline with tool outputs and file revisions, and server-authorized operations analytics. Plugins provide working project search, CSV summaries, and content drafts. Connect includes official OAuth adapters, encrypted token storage, refresh, permissions, disconnect, drafts, explicit publishing, and scheduling for supported account types. YouTube uploads are private. Drive supports file uploads, listing and renaming. See [Studio setup](docs/studio.md).

Langfuse records workflow/model/tool traces and usage. PostHog captures product events; masked browser replay is opt-in. Sentry links exceptions to workflow/request IDs. Exporters require deployment credentials; unconfigured integrations never show a successful connection.

See [workspace architecture, configuration, and verification](docs/workspace.md) for the exact deployment boundaries.

## Configure capabilities

| Capability                 | Server variables                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------ |
| OpenAI text / images       | `OPENAI_API_KEY`; optional `OPENAI_MODEL`, `OPENAI_ECONOMY_MODEL`, `IMAGE_MODEL`     |
| Claude / premium reasoning | `ANTHROPIC_API_KEY`; optional `ANTHROPIC_MODEL`, `ANTHROPIC_PREMIUM_MODEL`           |
| Google                     | `GEMINI_API_KEY`; optional `GEMINI_MODEL`                                            |
| xAI                        | `XAI_API_KEY`, `XAI_MODEL`                                                           |
| Moonshot                   | `MOONSHOT_API_KEY`, `MOONSHOT_MODEL`                                                 |
| Runway video               | `RUNWAYML_API_SECRET` (Gen-4.5, five seconds)                                        |
| Isolated commands          | `E2B_API_KEY`; enable execution for the individual run                               |
| Billing                    | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_STARTER_PRICE_ID`, `STRIPE_STUDIO_PRICE_ID`, `STRIPE_PRO_PRICE_ID`, `APP_ORIGIN` |
| Administrator account      | Register an account, then run `npm run admin -- account@example.com` on the server   |

Set provider credentials in server environment variables. RUNLY_CHAT_MODEL and RUNLY_AGENT_MODEL take internal model IDs. RUNLY_DISABLED_MODELS takes a comma-separated list of IDs. Restart the service to apply changes. Legacy database overrides are ignored. Rotate any previously stored keys at the provider and set their replacements before upgrading. Pricing and credit allowances are centralized in `server/registry.ts`. If you override model names, update their cost rates there too.

Stripe's webhook endpoint is `/api/billing/webhook`. Subscribe to `checkout.session.completed`, `invoice.paid`, and `customer.subscription.deleted`. Use the fixed monthly USD prices in the deployment guide. Test with Stripe's test mode before enabling live billing.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
# Set DATABASE_URL for Supabase Postgres before starting the app
npm audit
```

Integration tests use an isolated in-memory database and never make paid provider requests. Browser verification covers project template creation, file creation/edit/save, HTML preview, missing-key recovery, and mobile/light/dark layouts.

## Deployment

```sh
npm run build
# Set NODE_ENV=production, LOCAL_MODE=false, and APP_ORIGIN=https://your-domain
npm start
```

Alternatively use `docker compose up --build -d` after configuring `.env`. Terminate HTTPS in a reverse proxy. Configure database backups and persist the `runly-data` volume for generated media. Run one API/worker process per database.

This is a substantial local implementation, not a verified public SaaS launch. See [deployment requirements](docs/deployment.md) and [provider research](docs/providers.md) before exposing it to customers.

## Important boundaries

- Live provider generation, sandbox execution, and payment processing require credentials and have not been verified against paid accounts here.
- Inline preview supports self-contained HTML and Markdown. Arbitrary framework dev-server previews and public app deployment are not implemented.
- Terminal commands are agent tools in E2B, not a browser shell on the host. Snapshots persist UTF-8 source files, up to 200 files / 2 MB per project; dependency/build directories and secret files are excluded. ZIP export contains those durable sources.
- Authentication supports existing email/password sessions and a server-side Supabase identity adapter with verified email and refreshed encrypted tokens. Set `DATABASE_URL` to start a fresh Postgres deployment. Existing SQLite deployments need a separate data migration before changing databases.
- The video editor opens at `/editor`. Upload or open a generated MP4, make cuts, add subtitles and export. Runly can also connect a personal Higgsfield account for Soul Standard images. Persist the media volume when hosting.
- An ambiguous paid request is marked failed and held for review. It is not automatically charged again. Video task IDs survive restarts and continue polling. Provider polling errors are retained for operator review.
- Image and some third-party model costs are marked unpriced. Infrastructure costs, automated margin reconciliation, tax, proration, disputes, and enterprise invoicing are not implemented.
- Sharing is account-based. There are no public links or email invitation deliveries. Approved skills and plugin handlers ship with the server. OAuth connections are user-controlled; agents can create drafts but cannot authorize accounts or publish content.

## Architecture

`src/` contains the React client; `server/app.ts` defines authenticated API routes; `server/db.ts` owns durable records; `server/registry.ts` owns models and plans; `server/providers.ts` implements streaming provider adapters; `server/agent.ts` executes bounded tool loops; `server/jobs.ts` reserves credits and processes queued work. `shared/` defines shared types, and `tests/` exercises security and core lifecycle behavior.

The supplied brand assets remain unchanged. Design work followed [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop), licensed CC BY 4.0. See [design notes](docs/design.md).
