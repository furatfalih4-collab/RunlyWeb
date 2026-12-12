import { avatars, type AvatarId } from '../../shared/avatars';
import { UserRound } from 'lucide-react';

const palettes = [
  ['#638ae9', '#1d3273', '#ffdeb4'],
  ['#737ba9', '#232544', '#fff5cc'],
  ['#ffa779', '#c65341', '#fff4ce'],
  ['#72c7c4', '#0e4c55', '#fff'],
  ['#7c86a7', '#11172c', '#fbdbb0'],
  ['#62b5fc', '#214eb0', '#fff4ee'],
  ['#fab1a4', '#7e4c92', '#fff1a6'],
  ['#aea0f2', '#503db5', '#fff'],
  ['#19815b', '#073525', '#ffecb8'],
];
const stars = (
  <path d="M14 11v6m-3-3h6M48 34v8m-4-4h8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
);
const icons = {
  evergreen: (
    <>
      <path d="M32 10 19 29h6L14 43h14v8h8v-8h14L39 29h6Z" />
      <circle fill="#df4036" cx="31" cy="23" r="3" />
      <circle fill="#df4036" cx="38" cy="36" r="3" />
    </>
  ),
  orbit: (
    <>
      <circle cx="32" cy="32" r="14" />
      <ellipse
        cx="32"
        cy="32"
        rx="25"
        ry="6"
        transform="rotate(-29 32 32)"
        fill="none"
        stroke="white"
        strokeWidth="2.5"
      />
    </>
  ),
  luna: <path d="M38 14a19 19 0 1 0 12 27A18 18 0 0 1 38 14" />,
  solar: (
    <>
      <circle cx="32" cy="32" r="11" />
      <path
        d="M32 11v6m0 30v6M11 32h6m30 0h6M17 17l4 4m22 22 4 4m-30 0 4-4m22-22 4-4"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  peak: (
    <>
      <circle cx="43" cy="21" r="7" fill="#ffe2ac" />
      <path d="M0 54 26 19l12 18 6-7 20 24Z" />
      <path d="M0 54 26 19 16 54Z" fill="#91b4c9" />
    </>
  ),
  eclipse: (
    <>
      <circle cx="32" cy="32" r="18" />
      <circle cx="34" cy="30" r="16.5" fill="#1c2031" />
    </>
  ),
  comet: (
    <>
      <path d="m13 34 36-20-18 35Z" opacity=".55" />
      <circle cx="22" cy="41" r="11" />
      <path d="M29 34 48 15" stroke="white" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  dawn: (
    <>
      <path d="M15 34a17 17 0 0 1 34 0Z" />
      <path d="M10 37h44m-36 5h28m-21 5h14" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  nova: <path d="M32 8Q34 30 56 32Q34 34 32 56Q30 34 8 32Q30 30 32 8" />,
};
export function SkyAvatar({ avatar }: { avatar?: AvatarId | null }) {
  if (!avatar)
    return (
      <i aria-hidden className="sky-avatar private">
        <UserRound />
      </i>
    );
  const [top, bottom, ink] = palettes[avatars.indexOf(avatar)];
  return (
    <i
      aria-hidden
      data-avatar={avatar}
      className="sky-avatar"
      style={{ background: 'linear-gradient(155deg,' + top + ',' + bottom + ')' }}
    >
      <svg viewBox="0 0 64 64" fill={ink}>
        {avatar !== 'solar' && stars}
        {icons[avatar]}
      </svg>
    </i>
  );
}
