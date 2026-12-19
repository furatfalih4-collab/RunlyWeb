import { useId } from 'react';

// The same small illustrations work as directory thumbnails and larger guide covers.
function Landscape() {
  return (
    <>
      <rect width="116" height="63" rx="4" fill="#abd6f8" />
      <circle cx="81" cy="17" r="9" fill="#fff4cb" />
      <path d="M0 42 24 20 48 40 65 30 109 54 109 60H0Z" fill="#5580ab" />
      <path d="M0 45Q31 24 62 44T116 38V63H0Z" fill="#203b60" />
      <path d="M10 45h33m-33 8h20" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </>
  );
}
function BrowserWindow() {
  return (
    <>
      <rect width="130" height="88" rx="9" fill="white" />
      <path d="M10 9h.1m6 0h.1m6 0h.1" stroke="#94a9c5" strokeLinecap="round" strokeWidth="4" />
      <path d="M46 9h38" stroke="#e0e7f1" strokeLinecap="round" strokeWidth="5" />
      <g transform="translate(7 18)">
        <Landscape />
      </g>
    </>
  );
}
export function ProductArt({ name }: { name: string }) {
  const id = useId();
  const blue = 'url(#' + id + ')';
  return (
    <svg viewBox="0 0 200 150" className="product-art" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.25" y2="1">
          <stop stopColor="#7bbdff" />
          <stop offset="1" stopColor="#1263cd" />
        </linearGradient>
      </defs>
      {name === 'Websites' ? (
        <>
          <g transform="translate(32 32)">
            <BrowserWindow />
          </g>
          <g className="art-detail">
            <path
              d="M131 85 138 119 145 109 155 122 163 115 151 103 164 99Z"
              fill="#13243d"
              stroke="white"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        </>
      ) : name === 'Apps' ? (
        <>
          <rect x="37" y="26" width="127" height="99" rx="15" fill="#fbfcff" />
          <rect x="49" y="38" width="31" height="12" rx="6" fill="#d2deee" />
          <rect x="86" y="38" width="31" height="12" rx="6" fill="#e7eff9" />
          <circle cx="144" cy="44" r="7" fill={blue} />
          {[24, 40, 30, 57, 46].map((h, i) => (
            <rect
              className="art-bar"
              key={i}
              x={50 + i * 21}
              width="15"
              rx="5"
              y={114 - h}
              height={h}
              fill={i === 3 ? blue : '#aecdf9'}
              style={{ transitionDelay: i * 28 + 'ms' }}
            />
          ))}
        </>
      ) : name === 'Automations' ? (
        <>
          <path
            d="M46 56H93Q105 56 105 68V88Q105 100 117 100H150"
            stroke="#4b82c2"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            className="wire-pulse"
            d="M46 56H93Q105 56 105 68V88Q105 100 117 100H150"
            stroke="#fff"
            pathLength="1"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
            strokeDasharray=".14 .86"
          />
          <rect x="26" y="28" width="56" height="56" rx="16" fill="white" />
          <circle cx="54" cy="56" r="16" stroke="#2e6ac6" strokeWidth="4" fill="none" />
          <path
            className="time-hand"
            d="M54 45V56L62 60"
            stroke="#2e6ac6"
            strokeWidth="3.6"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="124" y="72" width="54" height="54" rx="16" fill={blue} />
          <path fill="#fff" d="m162 79-28 23h14l-7 17 27-25h-13Z" />
        </>
      ) : name === 'Projects' ? (
        <>
          <path
            d="M29 54Q29 42 40 42H77L88 53H160Q171 53 171 65V113Q171 124 160 124H40Q29 124 29 113Z"
            fill="#285b9a"
          />
          <g className="art-paper">
            <rect
              x="44"
              y="37"
              width="110"
              height="74"
              rx="8"
              fill="#d7e7ff"
              transform="rotate(-9 100 76)"
            />
            <rect
              x="50"
              y="37"
              width="110"
              height="74"
              rx="8"
              fill="#fff"
              transform="rotate(5 100 76)"
            />
            <path
              d="m62 46 56 5m-57 4 31 3"
              stroke="#a6bad4"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
          <rect x="27" y="65" width="146" height="61" rx="11" fill={blue} />
          <path d="M32 68H168" stroke="#fff" strokeOpacity=".4" strokeLinecap="round" />
        </>
      ) : name === 'Previews' ? (
        <>
          <g transform="translate(19 24)">
            <BrowserWindow />
          </g>
          <g className="art-detail">
            <rect
              x="124"
              y="48"
              width="53"
              height="86"
              rx="10"
              fill="#182d4b"
              stroke="#eef6ff"
              strokeWidth="2"
            />
            <rect x="129" y="55" width="43" height="72" rx="6" fill="white" />
            <rect x="132" y="61" width="37" height="39" rx="3" fill="#b2defb" />
            <circle cx="157" cy="72" r="6" fill="#fff5c1" />
            <path d="m132 86 12-11 14 14 11-6v17h-37Z" fill="#365789" />
            <path d="M135 108h28m-28 7h15" stroke="#a1b9d5" strokeWidth="4" strokeLinecap="round" />
          </g>
        </>
      ) : (
        <>
          <rect
            x="44"
            y="27"
            width="83"
            height="100"
            rx="11"
            fill={blue}
            transform="rotate(-12 85 77)"
          />
          <g className="art-paper">
            <path
              d="M77 27h49l26 26v59a10 10 0 0 1-10 10H77a10 10 0 0 1-10-10V37a10 10 0 0 1 10-10Z"
              fill="#fff"
            />
            <path d="M126 27v19q0 7 7 7h19" fill="#c9def9" />
            <path
              d="m96 65-13 12 13 12m26-24 13 12-13 12m-8-31-10 38"
              stroke="#1c5fae"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </g>
        </>
      )}
    </svg>
  );
}
