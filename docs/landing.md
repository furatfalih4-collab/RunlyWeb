# Public landing and build handoff

The public page is served at `/`. The existing signed-in overview is now `/workspace`; project, studio, file, settings, billing, and administration routes retain their existing paths. Public pages do not depend on a successful account or provider-config request to render.

## Visual direction

Runly helps a founder turn a brief into software and supporting creative work. The character is open, assured, and inventive. A daylight-blue sky settles into a deep-blue working studio; the two primary moments are the dark composer and the interactive project examples. The supplied Runly mark remains the identity anchor.

The previous root was a private product dashboard, so it lacked a public explanation, public navigation, an authentication-aware prompt entry, and a visitor path into the application. The requested sky, blue gradients, clouds, atmosphere, and parallax intentionally supersede Unslop's defaults against those treatments.

The nine craft passes cover:

1. **Spacing:** a shared four-pixel rhythm, a centered 792px composer, and grouped sections with distinct purposes.
2. **Color:** daylight blue through cobalt and navy, with dark working surfaces and readable text roles.
3. **Icons:** the existing Lucide set; no decorative arrows, sparkle labels, or emoji icons.
4. **Copy:** specific software workflows, honest examples, and no invented customers, revenue, or completed generations.
5. **Type:** the existing Geist family, large solid-color headlines, and readable preview controls.
6. **Layout:** a public hero, an interactive product example, practical solutions, resource answers, and centralized credit costs.
7. **Details:** keyboard-operable tabs, native expandable answers, a mobile navigation menu, visible focus, and responsive controls.
8. **Visuals:** an original 2KB SVG cloud bank and a ceramic product illustration built in CSS. No paid image-generation prompt was used.
9. **Motion:** GSAP entrance choreography, cloud drift, composer feedback, scroll reveals, and desktop atmosphere parallax. Motion is disabled for reduced-motion preference; idle atmosphere pauses offscreen and when the document is hidden. GSAP contexts are reverted on unmount.

## Authentication and execution

The page reuses the existing login/register form, scrypt password verification, server sessions, credit reservations, job queue, and workspace. It does not create a second authentication system.

`GET /api/session` reports the current account or `null`, with `Cache-Control: no-store`. `GET /api/public/config` exposes only the centralized operation-credit schedule. Protected APIs still require a session.

Submitting a prompt stores a stable request ID, brief, and project kind in tab-scoped session storage. A signed-out visitor sees the existing account form in a dialog. After authentication, or immediately for an existing account, `POST /api/projects/start` creates a durable project and attempts to enqueue the real coding agent. `project_intents` deduplicates retries for the same user and request ID. Reusing an ID with a different brief is rejected. Unknown credentials, insufficient credits, and provider-configuration failures preserve the brief and produce a workspace setup message.

The workspace shows the original brief when no job could start; when a job was queued, its real conversation and event stream appear instead. No generated output is simulated.

## Verification

The regression suite includes session discovery, prompt preservation, private-project access, duplicate-run protection, single credit reservation, and browser-draft validation. Manual browser checks cover public exploration, the sign-in dialog, an exact prompt handoff into a project, Get Started, keyboard example tabs, resource answers, and responsive layouts. The original local database is preserved; authentication QA uses a separate ignored database.

The production build, built-server smoke check, lint, type checks, and dependency audit are run before publishing the code. Live provider generation remains dependent on configured credentials and available credits.

Design workflow: [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop), CC BY 4.0. Animation implementation follows [GSAP matchMedia](<https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/>) and [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) guidance.
