import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';

import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/caveat';
import '@fontsource/lobster/latin-400.css';
import '@fontsource/unbounded/latin-700.css';
import './invitation.css';

const faces = ['serif', 'hand', 'wide', 'script'] as const;

export function Signature({ paused }: { paused: boolean }) {
  const [face, select] = useState(0);
  const word = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (paused || !word.current) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const ready = new Set<number>();
    // Load just this word's faces. A slow or missing face must not stall the others.
    Array.from(word.current.children).forEach((el, index) => {
      const style = getComputedStyle(el);
      const font = [style.fontStyle, style.fontWeight, '48px', style.fontFamily].join(' ');
      void document.fonts.load(font, 'Runly?').then(
        (fonts) => {
          if (fonts.length) ready.add(index);
        },
        () => ready.delete(index),
      );
    });
    const timer = window.setInterval(() => {
      if (document.hidden || motion.matches || ready.size < 2) return;
      select((previous) => {
        for (let offset = 1; offset < faces.length; offset++) {
          const next = (previous + offset) % faces.length;
          if (ready.has(next)) return next;
        }
        return previous;
      });
    }, 3300);
    return () => window.clearInterval(timer);
  }, [paused]);
  return (
    <span ref={word} className="signature" aria-hidden>
      {faces.map((name, i) => (
        <span key={name} data-face={name} className={i === face ? 'chosen' : undefined}>
          Runly?
        </span>
      ))}
    </span>
  );
}
export function Invitation({ tour }: { tour: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="reserve">
      <p>Runly is in private beta. Reserve a spot with your email.</p>
      <form
        aria-label="Private beta waitlist"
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
  );
}
