import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { SkyMark } from './SkyMark';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/caveat';
import './invitation.css';
function Signature({ paused }: { paused: boolean }) {
  const [face, select] = useState(0);
  const word = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (paused) return;
    const motion = matchMedia('(prefers-reduced-motion:reduce)');
    const id = setInterval(() => {
      if (
        document.hidden ||
        motion.matches ||
        word.current?.closest('.invite-copy')?.matches(':focus-within') ||
        document.fonts.status !== 'loaded'
      )
        return;
      select((previous) => (previous + 1) % 3);
    }, 4800);
    return () => clearInterval(id);
  }, [paused]);
  return (
    <span ref={word} className="signature" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i === face ? 'chosen' : undefined}>
          Runly?
        </span>
      ))}
    </span>
  );
}
export function Invitation({
  plain,
  day,
  paused,
  still,
  tour,
}: {
  plain: boolean;
  day: boolean;
  paused: boolean;
  still: boolean;
  tour: () => void;
}) {
  const navigate = useNavigate();
  return (
    <div className="invitation">
      <div className="invite-copy">
        <SkyMark plain={plain} still={still} day={day} />
        <h1 aria-label="What will you build with Runly?">
          What will you build{' '}
          <span className="with-name">
            with <Signature paused={paused} />
          </span>
        </h1>
        <p>Join the private beta to build websites and apps by chatting with AI.</p>
        <form
          className="sky-entry"
          onSubmit={(e) => {
            e.preventDefault();
            const email = new FormData(e.currentTarget).get('email');
            navigate('/signup', { state: { email } });
          }}
        >
          <label>
            <Mail aria-hidden />
            <input
              name="email"
              aria-label="Email address"
              type="email"
              autoComplete="email"
              maxLength={254}
              placeholder="Enter your email"
            />
          </label>
          <button className="night-primary">Join waitlist</button>
        </form>
        <div className="invite-actions">
          <button className="tour-start" aria-haspopup="dialog" onClick={tour}>
            How it works
          </button>
        </div>
      </div>
    </div>
  );
}
