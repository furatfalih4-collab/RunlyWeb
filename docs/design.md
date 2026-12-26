# Runly design record

The source folder began empty. There was no existing interface to audit. The supplied mark and identity sheet established a monochrome brand; both originals are preserved in `public/brand`.

Direction: a composed, precise creation studio for software and its supporting media. Graphite chrome stays quiet. Working template previews carry the material and color; the Runly mark anchors navigation and assistant output.

The Unslop passes were applied in order: shared four-pixel spacing; neutral surfaces and three text roles; one Lucide icon set; task-specific copy without invented metrics; Geist typography; a full-width workspace shell; restrained control radii and keyboard focus; previews of actual starter files; short state transitions with reduced-motion support.

No decorative arrows, bubbles, glowing surfaces, gradient headlines, fabricated customers, or fake generations were added. The two themes share component geometry and independent contrast tokens. Mobile controls stack, the sidebar becomes a menu, and templates use horizontal scrolling rather than shrinking their content.

Browser review found a cramped creation-type row on mobile. The icons are hidden at that breakpoint to preserve readable labels. Desktop and mobile checks found no document-level horizontal overflow. Functional browser checks covered real template creation, file editing/saving, HTML rendering, and the setup message for missing AI credentials.

Workflow credit: [Unslop](https://github.com/heydamir/unslop) by [Damir Sokolovsky](https://x.com/heydamir), CC BY 4.0. No generated imagery was needed for this app interface.

## Website: day and night sky

The static site (`site/`) has a day theme and a night theme. Each public page has a sky at its top and foot, with plain white or black working space between. Clouds and the app's own windows are the only decoration; controls and content stay plain.

- `site/sky.css` holds the theme: sky and glass tokens, pills, cards and account surfaces. Type is San Francisco on Apple devices and Geist elsewhere.
- Every color is a token in `site/styles.css` or `site/sky.css`, written as `light-dark(day, night)`. `public/theme.js` runs before the first paint and sets `data-theme` on the root from the visitor's choice, or from the system. `ThemeToggle` in `site/theme.tsx` changes it. Do not write a fixed color for a surface or its text.
- Main buttons are neutral: black by day and white by night. Blue is for links, checks and meters only.
- `site/motion.css` holds the motion: headline and scroll entrances and press feedback. Its animations sit behind `prefers-reduced-motion: no-preference`.
- The header has no background at the top of a page. Its glass fades in once the page scrolls.
- `site/header.css` holds the header, the full-screen menu below 921px, the footer and `.glide`, the single highlight used by every switch. `useGlide` in `site/motion.ts` measures the current control, so a highlight never leaves its track.
- `site/scenes.css` holds the home page scenes: the hero window, the editor turntable, the workflow story and the toolkit cards. `data-tilt` makes a surface lean toward the pointer. Animate `transform`, `translate` and `opacity` here, and avoid blur on large surfaces. Use `--ease-glide` for things that travel.
- `site/tour.css` styles Product (`site/product.tsx`) and Software (`site/software.tsx`), and `site/pricing.css` styles Pricing. `site/pages.css` holds Download, sign-in, the closing sky and the phone sheet.
- Plan allowances are always written in credits, through `credits()` in `site/ui.tsx`. Never show them as a dollar value.
- Some motion follows the scroll (`animation-timeline: view()`). Keep it inside `@supports`, and use `overflow: clip` around it, because `hidden` would capture the timeline.
- `site/members.css` styles the signed-in pages (`site/account.tsx`): a floating sidebar, or a tab bar along the bottom at 820px and below. Lists use `.rows` and `.setting`, and `site/usage-chart.tsx` draws credits used per day from the real transactions. Plan credits are blue and Chips are orange, always with a label. Do not use a browser default control: `site/controls.tsx` has `Choice` for menus and `useConfirm` for confirmations. `site/admin.tsx` holds Administration; see `docs/admin-monitoring.md`.
- `site/waitlist.tsx` is the waitlist page. Its roller coaster is `site/coaster.ts`, the only 3D scene, loaded on that page alone and never for people who prefer less motion. The ride itself starts only after someone joins. Every change of camera happens behind a cloud, so nothing jumps. Its glow is drawn with wider, softer copies of the shapes rather than a post-processing pass, which keeps it fast on phones. `site/credit-jar.tsx` is the interactive jar on Pricing and the waitlist, where one ball is one million credits.
- `site/shots.tsx` renders every app picture. `Shot` serves a small and a large file by screen density, and `Detail` shows a close view of one part of a window. Pictures are not links and do not zoom. App windows are shown straight, whole and uncovered, except the home page's editor turntable.
- `public/landing/cloud-near.webp` and `cloud-far.webp` are strips of separate clouds, rendered as volumes, with dimmed `-night` copies that keep small text readable on top. The ends of a strip meet, so a deck in `site/sky.css` can slide by exactly one length forever. Clouds never follow the pointer or the scroll.
- `site/sky.tsx` renders the clouds and the `useReveal` hook. Add `data-reveal` to an element to give it an entrance. The entrance is CSS, so content stays visible without JavaScript.
- Glass is used on navigation only. Text colors on the sky are `--on-sky` and `--on-sky-muted`; keep at least 4.5:1 when changing the sky.

## Help, docs and social links

- `site/docs-content.ts` holds every guide. Add one there and it gets a page, a place in the menu and search. Describe only what the app does, with the names on its buttons. `tests/docs.test.ts` checks the links and pictures.
- `site/help.tsx` is the help center, and the shorter one people see while they wait in line. The docs stay behind the waitlist.
- `site/socials.tsx` lists the social accounts once for the whole site.
