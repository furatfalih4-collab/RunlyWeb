import { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SkyAvatar } from './SkyAvatar';
import './holiday.css';

function Ornaments() {
  return (
    <div aria-hidden className="ornaments">
      {[0, 1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 22 48">
          <path d="M11 0v21" stroke="#ffdf9a" strokeWidth="1.3" />
          <rect x="8" y="19" width="6" height="5" fill="#e6bd73" rx="1.2" />
          {n === 0 || n === 3 ? (
            <>
              <circle cx="11" cy="32" r="10" fill="#fff0cb" />
              <path d="M11 25v14M4 32h14M6 27l10 10M6 37l10-10" stroke="#cc8c2e" />
            </>
          ) : (
            <>
              <path d="M11 21Q28 32 11 46Q-6 32 11 21" fill="#ea5035" />
              <path d="M3 32l4 3 4-3 4 3 4-3" stroke="#fff3d6" fill="none" />
            </>
          )}
        </svg>
      ))}
    </div>
  );
}

export function christmasSeason(date = new Date()) {
  return date.getMonth() === 11 && date.getDate() <= 25;
}

export function ChristmasSnow() {
  if (!christmasSeason()) return null;
  return (
    <div aria-hidden className="christmas-snow">
      {Array.from({ length: 18 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 99) + '%',
            width: 2 + (i % 4) + 'px',
            animationDelay: -((i * 9.7) % 17) + 's',
            animationDuration: 14 + (i % 7) * 1.7 + 's',
          }}
        />
      ))}
    </div>
  );
}
export function HolidayBar({ open }: { open: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const date = new Date(now);
  const active = christmasSeason(date);
  useEffect(() => {
    if (!active) return;
    let id: number;
    function tick() {
      clearTimeout(id);
      if (document.hidden) return;
      setNow(Date.now());
      id = window.setTimeout(tick, 1020 - (Date.now() % 1000));
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active]);
  if (!active) return null;
  const left = Math.max(
    0,
    Math.floor((new Date(date.getFullYear(), 11, 25).getTime() - now) / 1000),
  );
  const units = [
    Math.floor(left / 86400),
    Math.floor(left / 3600) % 24,
    Math.floor(left / 60) % 60,
    left % 60,
  ];
  const names = ['Days', 'Hrs', 'Min', 'Sec'];
  return (
    <button className="holiday-bar" aria-haspopup="dialog" onClick={open}>
      <Ornaments />
      <Gift aria-hidden />
      <strong>{left ? 'Christmas countdown' : 'Merry Christmas'}</strong>
      {left > 0 && (
        <span role="timer" aria-live="off" className="holiday-clock">
          {units.map((v, i) => (
            <span key={i}>
              {String(v)
                .padStart(2, '0')
                .split('')
                .map((digit, j) => (
                  <b key={j + digit}>{digit}</b>
                ))}
              <small>{names[i]}</small>
            </span>
          ))}
        </span>
      )}
      <Ornaments />
    </button>
  );
}
export function HolidayGift({ member, settings }: { member: boolean; settings: () => void }) {
  return (
    <section className="holiday-gift">
      <SkyAvatar avatar="evergreen" />
      <p>
        {member
          ? 'Choose Evergreen in your profile settings and save it for the holidays.'
          : 'Join the beta waitlist to pick Evergreen as your profile picture. You can keep it after Christmas.'}
      </p>
      <p>The countdown ends on December 25 in your time zone.</p>
      {member ? (
        <button className="night-primary" onClick={settings}>
          Choose avatar
        </button>
      ) : (
        <Link className="night-pill" to="/signup">
          Join waitlist
        </Link>
      )}
    </section>
  );
}
