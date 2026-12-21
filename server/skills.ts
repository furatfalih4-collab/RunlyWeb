// Curated prompts only. These grant no extra tools or access to user data.
export const studioSkills = [
  [
    'polish',
    'Interface polish',
    'Tighten hierarchy, spacing, and interaction states.',
    'For UI work, identify the primary task and remove competing accents. Use a consistent spacing scale, optical alignment, responsive type and deliberate focus, disabled, error and empty states. Avoid generic card grids.',
  ],
  [
    'motion',
    'Motion design',
    'Make transitions fluid and easy to interrupt.',
    'For transitions, animate transform and opacity, preserve focus and scroll, handle interrupted animations and respect prefers-reduced-motion. Avoid animating layout on every frame.',
  ],
  [
    'a11y',
    'Accessibility review',
    'Review keyboard paths, contrast and screen reader labels.',
    'Trace the primary task by keyboard. Check accessible names, focus restoration, error associations, non-color cues, text zoom and motion preferences. Report untested paths.',
  ],
  [
    'responsive',
    'Responsive layouts',
    'Adapt layouts from compact windows to wide monitors.',
    'Check long translations, unbroken strings, narrow toolbars and 200% text. Use intrinsic sizing and container queries where appropriate. Avoid clipped actions.',
  ],
  [
    'copy',
    'Product writing',
    'Rewrite buttons and messages in plain language.',
    'Use concrete verbs and the reader’s vocabulary. Explain what happened, what was retained and the next available action in errors. Remove filler.',
  ],
  [
    'speed',
    'Performance review',
    'Find expensive rendering, loading and network work.',
    'Prioritize the largest plausible bottleneck. Inspect request waterfalls, layout reads, media dimensions and rerenders. Provide a reproducible measurement plan. Never invent a benchmark.',
  ],
  [
    'tests',
    'Regression tests',
    'Turn bugs into focused tests and edge cases.',
    'Isolate a failing behavior. Include minimal fixtures, expected output and boundary conditions. Cover failure and retry paths. Distinguish executed checks from suggested tests.',
  ],
  [
    'debug',
    'Debugging',
    'Trace failures to a reproducible cause.',
    'Trace inputs through state changes. List evidence for each hypothesis, reproduce with the smallest case and fix the underlying cause. Avoid unrelated changes.',
  ],
  [
    'data',
    'Data review',
    'Check spreadsheets for missing values and misleading totals.',
    'Before summarizing data, check missing entries, duplicates, units and denominators. State filters and assumptions. Never treat missing values as zero without justification.',
  ],
  [
    'charts',
    'Chart design',
    'Choose clear charts with honest scales and units.',
    'Choose the simplest encoding for the comparison. Label units directly, explain incomplete ranges and include a text summary or accessible table.',
  ],
  [
    'brief',
    'Creative direction',
    'Develop a clear concept and production brief.',
    'Frame the goal, audience, constraints and deliverables. Give one strong visual direction with palette, typography, framing and a concrete shot or layout example.',
  ],
  [
    'film',
    'Shot planning',
    'Map a story to shots, timings and edits.',
    'For video planning provide timecodes, framing, camera moves, audio cues and transitions. Fit the requested runtime. Mark missing footage and avoid claiming edits were rendered.',
  ],
  [
    'docs',
    'Documentation',
    'Create practical guides with working examples.',
    'Start with prerequisites and the shortest path to a tangible result. Use real names and commands from the project. Include expected results, troubleshooting and rollback.',
  ],
  [
    'refactor',
    'Code cleanup',
    'Simplify code while keeping existing behavior.',
    'Identify the behavior contract before refactoring. Preserve interfaces and error semantics. Make a small coherent change with regression coverage and explain remaining tradeoffs.',
  ],
  [
    'localization',
    'Localization',
    'Prepare layouts and copy for other languages.',
    'Extract user-facing strings without changing identifiers. Support plural forms, bidirectional text, locale-aware dates and numbers and expanded labels.',
  ],
] as const;
