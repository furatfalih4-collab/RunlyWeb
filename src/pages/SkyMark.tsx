// Keep the silhouette fixed. Only the light crossing the inside of the strokes moves.
export function SkyMark() {
  return (
    <svg className="sky-signature" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <path
          id="runly-strokes"
          d="M7 6H31C42 6 46 18 36 24M7 34L18 24L36 42"
          fill="none"

          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <mask id="runly-highlight" maskUnits="userSpaceOnUse" x="-4" y="-4" width="56" height="56">
          <use href="#runly-strokes" stroke="white" />
        </mask>
        <linearGradient id="runly-light" x1="0" x2="1">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".5" stopColor="white" stopOpacity=".55" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <use href="#runly-strokes" stroke="currentColor" />
      <g mask="url(#runly-highlight)">
        <g transform="skewX(-18)">
          <rect className="logo-sheen" width="24" height="48" x="-25" fill="url(#runly-light)" />
        </g>
      </g>
    </svg>
  );
}
