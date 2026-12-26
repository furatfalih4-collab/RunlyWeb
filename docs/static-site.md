# Static Runly website

## Development

Run Node 24 or later with the locked dependencies (`npm ci`). RunlyServer is the authoritative account service. The local default API URL is the same web origin, with Vite's development and preview proxy forwarding `/v1/` to `http://127.0.0.1:8080`.

```sh
npm run dev:site
npm run typecheck:site
npm run build:site
npm run preview:site
```

## Waitlist

Production builds check the [waitlist](waitlist.md) through RunlyServer on the same origin. The static host must proxy `/v1/waitlist`. Keep provider configuration out of the browser.

## Local account

`npm run dev:account` starts the site with a stand-in account service on `127.0.0.1:8080`, so the signed-in pages work without RunlyServer. Open `http://127.0.0.1:5173/login` and sign in with `local@runly.test` and `local-account`. Stop RunlyServer first, because both use port 8080.

All of its values are samples from `scripts/local-account.ts` and `scripts/local-monitor.ts`. Choosing another plan switches at once. They live in memory and reset when it stops. There are no real payments. It is a development script and never part of a build.

The build renders public HTML for `/`, `/features`, `/announcement`, `/pricing`, `/download`, and `/support`. Account, authentication and legacy navigation aliases have blank client-rendered shells. Plans and releases are fetched live so the site cannot publish fabricated or stale commercial data. No provider credentials are required or used by the site. The server supplies real billing redirects; the client validates Stripe's checkout and billing hostnames.

The v1 site supports browser-issued short-lived one-time desktop pairing codes. The updated sign-in visual scene is reused from the synchronized legacy site. The older desktop-specific browser challenge approval protocol remains available through the legacy app during transition. Web handles account management and usage monitoring. Advertisement impressions are handled through the separately linked desktop service.

## Public site

The public release pages follow RunlyWeb main at 36e40ba. The web build includes the Windows landing page, announcement, downloads, support, plans, sign-in and account management. The original /features URL opens Software. Code, video and image editing remain in Runly for Windows. The static site does not load the old browser editors or the legacy Node backend.

Set the public build variable VITE_FREELY_EXTENSION_URL to the official HTTPS listing once Freely ships. With no valid URL, the browser extension is marked as coming soon. The app pictures in `public/studios/app-*` are WebP captures of the desktop app at twice its normal size (3160 × 1976), with sample projects, clips and conversations. Each has a light and a dark version, and `AppShot` in `site/shots.tsx` shows the one that matches the page. Afterburn is always dark. The gallery is a preview only. Model access depends on plan entitlements and the configured RunlyGateway catalog.

## Product pages

The main navigation routes are `/product`, `/software`, `/pricing`, `/download` and `/support`. The legacy `/features` route serves the software tour. The homepage opens on `runtime-chat-window`, the same capture used elsewhere, shown straight with nothing over it. The interactive timeline and color controls live on Software.

The downloads page groups RunlyServer releases by platform. Windows, macOS and Linux retain inactive placeholders until a valid installer is listed. Pricing pre-renders the original monthly plans from `shared/subscriptions.ts`, matching the published defaults in RunlyServer. A nonempty live catalog takes precedence. Only live plans enable checkout in billing.

## Deployment artifact

Set the build-time `VITE_API_BASE` to the public HTTPS RunlyServer origin if different from the static site's origin. Place the API and site on the same HTTPS site (preferably a same-origin API route), since the host-only session cookie uses SameSite=Lax. Configure RunlyServer's CORS allowlist for the site's actual HTTPS origin. Keep private/internal endpoints and credentials outside Vite variables.

Upload the contents of `dist/site/` only. Set directory-index behavior and serve `spa.html` for unknown non-asset page paths. Configure the public CDN to route `/v1/*` directly to RunlyServer when using the same-origin default. Restrict `/internal/*` to private networks. API failures must retain their API response.

Alternatively build the static container with an explicit public account API origin:

```sh
docker build -f Dockerfile.site --build-arg VITE_API_BASE=https://accounts.example.test -t runly-web-static .
```

The container serves static files through Nginx on port 8080. TLS, CORS and routing must be configured on deployment. Use the real authorized account API origin in place of the example. The static container has no Node or FFmpeg runtime and no database connection.

## Verification

```sh
npm run build:site:bearer-test
npx playwright install chromium
npm run smoke:site
```

For locally installed Microsoft Edge on Windows, set `RUNLY_TEST_BROWSER=msedge` when running the test. The smoke test serves only the static build on a random loopback port and intercepts all account and payment requests with isolated fixtures. It checks static public content without JavaScript, client hydration, responsive navigation, sign-in, checkout navigation, usage, device linking and revocation, profile updates, admin spending-limit updates, failure/retry handling and sign-out. Live payment and AI provider verification remains pending.

## Release gate

The old `src/`, `server/`, tests, data paths and deployment scripts are retained during migration. Direct live account traffic to this site after RunlyServer's migration and integrated Web/desktop workflows pass. The standard build uses server-controlled HttpOnly cookies and a session-bound CSRF value held only in memory. The explicit `bearer-test` build retains the earlier per-tab Bearer session storage for the existing development tests. Verify the production cookie lifecycle over deployed TLS, confirm download signing/checksums, migrate original account/project data with backup and restore verification, and review privacy requirements before release.

The development stack also supports a browser integration smoke test against the actual Rust services. After starting the disposable `RunlyOperations/compose.yaml` stack and building the site, run on Windows:

```powershell
$env:RUNLY_E2E_TEST_MODE = 'true'
$env:RUNLY_TEST_BROWSER = 'msedge'
npm run build:site:bearer-test
npm run smoke:site:integration
npm run build:site
npm run smoke:site:cookie
```

These create synthetic accounts in the disposable stack. The Bearer test covers pricing, registration, usage, pairing, device revocation, profile updates and logout. The standard cookie test covers HttpOnly issuance, origin/CSRF rejection, session reload, native pairing, password-change revocation and logout. Both tests require the disposable starter balance; external browser requests are blocked.
