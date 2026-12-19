# Studio and visual editing

## Local development

Use Node 24, npm ci, and a current FFmpeg installation with ffprobe, libx264, AAC, drawtext, Flite and silencedetect on PATH. The Dockerfile installs FFmpeg and DejaVu fonts. Run npm run dev or npm run build followed by npm start. For local-only testing, follow the isolated workspace instructions in the README. Never enable local mode on a public host.

Use a single Node API worker with writable temporary storage and persistent MEDIA_PATH. Back up the database before startup. The PostgreSQL runner applies schema changes through version 8. The static waitlist worker cannot run FFmpeg or the application job worker.

## Video editor

Open /editor?view=projects for Video studio or /editor for the current edit. The Assets view supports separate upload, playback, download and reuse. The library holds 12 MP4 files of up to 63 MiB and three minutes each. A 30 fps timeline supports up to 24 shots across 63 MiB of distinct source files and three minutes total. Drag from Library, click to append, or enter “add all clips then apply Cinema”. Drag over the timeline to select multiple items, Shift-click to adjust, then Delete or Undo. Use Objects for shapes and titles and Voiceover for local Flite narration. Stock search requires PEXELS_API_KEY.

Hosted users must authorize Google Drive with drive.file permission. The editor saves media and project JSON to the connected Drive account. Runly handles file transfers and temporary processing on the API server. Disconnecting does not delete Drive files. Shared templates contain style settings only. The isolated local workspace stores drafts and clips in IndexedDB instead. Only that workspace offers Save to conversation, which stores a rendered copy on the local API server. Export downloads an MP4.

The player uses Remotion. Check [license eligibility](https://www.remotion.dev/license) before a commercial rollout. FFmpeg runs on the API host for silence detection and rendering. Input is uploaded for those operations and the temporary working directory is removed afterward. Original fits within 1280 pixels. Portrait, landscape and square use 720x1280, 1280x720 and 1080x1080 with padding.

### Manual editing

- Drag the blue ends of a selection on the timeline. Press I and O to set endpoints, S to split, and the left and right arrows to move by a frame. Shift with an arrow moves by one second.
- Motion supports up to twelve keyframes for scale, focal point and rotation. Set the scale above 100% to see the focal point move. Choose smooth or linear interpolation.
- Color includes six presets, brightness, contrast, saturation and blur. Layers supports up to twelve timed titles and boxes. Drag a title or box on the canvas to place it. Select a track to change the layer.
- Subtitles supports custom text, color, size, position and background. Audio includes level, fade in, fade out and pause removal. Video transitions fade through black.

### Agent editing

Try these instructions individually on a short clip with audio.

- Split at 1s then mute
- Trim the first 0.5s
- Add a fade of 0.4s
- Add caption "Hello" from 0s to 2s
- Remove pauses

Exact commands resolve locally. Other prompts need a configured Claude route. The planner receives the prompt and timeline metadata including caption text. It cannot inspect footage or transcribe audio. Edits use a validated list of operations. The cursor follows their selections and controls unless reduced motion is on. One undo reverses the batch. Volume and fades apply to the whole timeline.

## Website preview

Use Comment to select a rendered HTML element. Choose the parent if needed and send an instruction with Ask Runly. A Build job receives the comment, HTML file revision, selector, short text sample, viewport, dimensions and style hints. Form values and raw HTML are excluded from the selection payload. Page content can still contain sensitive text. The agent can read the conversation files. Do not include secrets. The server checks write access and rejects stale HTML revisions. The sandbox remains opaque. The inspection script is excluded from publications.

## Provider configuration

Set secrets only in the API process environment. Before enabling paid jobs, compare the rates in server/registry.ts and server/generation.ts with the provider contract. See [budget setup](budget.md) for monthly resets, reservations and settlement.

- ANTHROPIC_API_KEY enables Claude routing. Haiku handles simple tasks, Sonnet general work and Opus complex work on eligible plans. Default input/output dollars per million tokens are 0.10/0.50, 2/10 and 4/20. Haiku input above 100,000 tokens uses 0.50/2.50. Verify [pricing](https://platform.claude.com/docs/en/about-claude/pricing) and model access before rollout. OPENCODE_API_KEY is an optional separately billed route. Rotate any credentials exposed in chat.
- GEMINI_API_KEY enables Nano Banana 2.1 generation and reference editing. Metering uses input, text and image token counts. See [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing).
- FAL_KEY enables Kling v4. Configured USD per second is 0.094 for [Flash](https://fal.ai/models/kling/v4/flash/text-to-video) and 0.157, 0.235 or 0.549 for [standard](https://fal.ai/models/kling/v4/text-to-video) 720p, 1080p or 4K. Use standard for image references.
- Set APP_ORIGIN and a stable TOKEN_ENCRYPTION_KEY. Configure YOUTUBE, DRIVE and INSTAGRAM with the matching _CLIENT_ID and _CLIENT_SECRET variables. Register APP_ORIGIN/api/connections/{youtube|drive|instagram}/callback separately. Instagram also requires META_GRAPH_VERSION. Set the applicable RUNLY_POST_*_USD tariffs.
- YouTube requests channel read and upload scopes and sends private videos. Drive uses drive.file for files created or shared with the app. Instagram requires a supported professional account and a public HTTPS image. Media deliveries require explicit confirmation. Higgsfield uses the individual account's encrypted API credential for Soul Standard and charges that account directly.

## Verification

Run npm run typecheck, npm run lint, npm test and npm run build. With Playwright Chromium installed or PLAYWRIGHT_CHANNEL set to msedge, run node scripts/workspace-audit.mjs --editor and node scripts/workspace-audit.mjs --preview. These use isolated storage and local media. Provider responses in automated tests are simulated.

For staging, verify each enabled provider with approved test credentials and spending limits. Check an actual completion against the budget ledger, confirm the OAuth callback and revocation with a dedicated account, and verify the provider receipt for each explicitly authorized delivery. A successful local audit alone does not establish live access.
