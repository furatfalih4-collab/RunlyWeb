import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Settings2, CircleHelp } from 'lucide-react';
import { gsap } from 'gsap';
import { preference, savePreference, type Preference } from '../consent';

export function Sky({ day, paused }: { day: boolean; paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useRef<gsap.core.Timeline | null>(null);
  const stopped = useRef(paused);
  useLayoutEffect(() => {
    stopped.current = paused;
    motion.current?.paused(stopped.current || document.hidden);
  }, [paused]);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const tl = gsap.timeline({ paused: stopped.current || document.hidden });
      motion.current = tl;
      if (!day) {
        tl.to(
          ref.current!.querySelectorAll('.starlight i'),
          {
            opacity: 0.24,
            scale: 0.72,
            duration: 2.6,
            ease: 'sine.inOut',
            stagger: { each: 0.72, repeat: -1, yoyo: true },
          },
          0,
        );
        ref.current!.querySelectorAll('.meteor').forEach((star, i) => {
          const trail = gsap.timeline({ repeat: -1, repeatDelay: 19 + i * 7 });
          trail
            .fromTo(
              star,
              { x: 0, y: 0, opacity: 0, scaleX: 0.12 },
              { opacity: 0.86, scaleX: 1, duration: 0.26, ease: 'sine.in' },
            )
            .to(star, { x: -234, y: 99, ease: 'power1.inOut', duration: 1.2 }, 0)
            .to(star, { opacity: 0, scaleX: 0.15, ease: 'sine.out', duration: 0.55 }, 0.54);
          tl.add(trail, i ? 11 : 1.4);
        });
        tl.fromTo(
          ref.current!.querySelector('.stars'),
          { xPercent: -2, yPercent: 0 },
          { xPercent: 2, yPercent: -2, duration: 72, repeat: -1, yoyo: true, ease: 'sine.inOut' },
          0,
        );
        tl.to(
          ref.current!.querySelector('.starlight'),
          { xPercent: 5, yPercent: 3, duration: 46, repeat: -1, yoyo: true, ease: 'sine.inOut' },
          0,
        );
      } else
        gsap.utils.toArray<HTMLElement>('.cloud-layer', ref.current).forEach((node, i) => {
          tl.to(
            node,
            {
              xPercent: [10, -12, 27, -16][i],
              yPercent: i % 2 ? 3 : -4,
              duration: [39, 49, 58, 67][i],
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            },
            0,
          );
        });
      const sync = () => {
        tl.paused(document.hidden || stopped.current);
      };
      document.addEventListener('visibilitychange', sync);
      return () => {
        motion.current = null;
        document.removeEventListener('visibilitychange', sync);
      };
    });
    return () => mm.revert();
  }, [day]);
  useEffect(() => {
    if (!day || paused) return;
    const layers = Array.from(ref.current!.querySelectorAll<HTMLElement>('.cloud-layer'));
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const restore = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      layers.forEach((layer) => layer.style.removeProperty('translate'));
    };
    const move = (e: PointerEvent) => {
      if (frame || e.pointerType !== 'mouse' || motion.matches) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const shifts = layers.map((layer) => {
          const rect = layer.getBoundingClientRect();
          const dx = rect.left + rect.width * 0.5 - e.clientX,
            dy = rect.top + rect.height * 0.58 - e.clientY;
          const radius = rect.width * 0.63;
          const d = Math.hypot(dx, dy * 1.55);
          const force = 32 * Math.max(0, 1 - d / radius);
          return force < 1
            ? 'none'
            : Math.round((force * dx) / (d + 20)) +
                'px ' +
                Math.round((force * dy) / (d + 20)) +
                'px';
        });
        layers.forEach((layer, i) => {
          if (layer.style.translate !== shifts[i]) layer.style.translate = shifts[i];
        });
      });
    };
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', restore);
    return () => {
      restore();
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', restore);
    };
  }, [day, paused]);
  return (
    <div className="sky" aria-hidden="true" ref={ref}>
      {!day && <div className="stars" />}
      <div className="starlight">
        {!day &&
          [
            [7, 22],
            [19, 64],
            [34, 11],
            [56, 85],
            [76, 28],
            [89, 73],
            [61, 18],
            [13, 88],
            [94, 45],
          ].map(([x, y]) => <i key={x} style={{ left: x + '%', top: y + '%' }} />)}
      </div>
      <div className="meteor" />
      <div className="meteor second" />
      <div className="daylight">
        {day &&
          [0, 1, 2, 2].map((n, i) => (
            <img
              key={i}
              className={'cloud-layer layer-' + i}
              src={'/landing/cumulus-' + n + '.webp'}
              width="1024"
              height="512"
              alt=""
            />
          ))}
      </div>
    </div>
  );
}

export const examples = [
  [
    'Websites',
    'A portfolio, shop or launch page',
    'Build a photography portfolio with a full-screen gallery and a booking form.',
  ],
  [
    'Apps',
    'Interactive tools and dashboards',
    'Make a booking calendar for my studio with separate views for staff and customers.',
  ],
  [
    'Automations',
    'Turn recurring work into a workflow',
    'Turn a weekly sales spreadsheet into a summary of orders and late deliveries.',
  ],
  [
    'Projects',
    'Keep related chats and files together',
    'Upload a brand guide once and use it in each conversation in the same project.',
  ],
  [
    'Previews',
    'Check the result as you build',
    'Open a generated website in your chat and switch between mobile and desktop sizes.',
  ],
  [
    'Files',
    'Review what changed',
    'Compare generated files with the last build before exporting your code.',
  ],
];
export type Guide =
  'Community' | 'Blog' | 'Security' | 'How it works' | 'Help' | 'Settings' | 'Cookies';
export function SkyMenu({ show }: { show: (panel: Guide) => void }) {
  const [open, setOpen] = useState(false),
    [index, select] = useState(0);
  const host = useRef<HTMLDivElement>(null),
    toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!host.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  function go(panel: Guide) {
    setOpen(false);
    toggle.current?.focus();
    show(panel);
  }
  const sections = ['Security', 'Blog'] as const;
  return (
    <>
      <div className="center-nav">
        <div ref={host} className="sky-navigation">
          <button
            ref={toggle}
            className="sky-toggle"
            aria-expanded={open}
            aria-label="Product"
            aria-controls="sky-menu"
            onClick={() => setOpen(!open)}
          >
            <span>Product</span>
            <ChevronDown />
          </button>
          <div className="sky-menu" id="sky-menu" inert={!open}>
            <div className="sky-columns">
              {['Build with Runly', 'Inside the workspace'].map((heading, i) => (
                <section key={heading}>
                  <h2>{heading}</h2>
                  {examples.slice(i * 3, i * 3 + 3).map(([title, summary], j) => (
                    <button
                      key={title}
                      aria-pressed={index === i * 3 + j}
                      onClick={() => select(i * 3 + j)}
                    >
                      <strong>
                        <span className="product-number">
                          {String(i * 3 + j + 1).padStart(2, '0')}
                        </span>
                        {title}
                      </strong>
                      {summary}
                    </button>
                  ))}
                </section>
              ))}
            </div>
            <div className="sky-detail">
              <p key={index} role="status">
                <strong>{examples[index][0]} · Coming soon</strong>
                {examples[index][2]}
              </p>
              <button onClick={() => go('How it works')}>How it works</button>
            </div>
          </div>
        </div>
        {sections.map((title) => (
          <button key={title} onClick={() => show(title)}>
            {title}
          </button>
        ))}{' '}
      </div>
      <button className="help-trigger" aria-label="Help" onClick={() => show('Help')}>
        <CircleHelp />
        <span>Help</span>
      </button>

      <button
        className="settings-trigger"
        aria-label="Settings"
        title="Settings"
        onClick={() => show('Settings')}
      >
        <Settings2 />
      </button>
    </>
  );
}
export function CookieNotice({ policy }: { policy: () => void }) {
  const [open, setOpen] = useState(() => !preference());
  useEffect(() => {
    if (!open) return;
    const dismiss = () => setOpen(false);
    window.addEventListener('runly:consent', dismiss);
    return () => window.removeEventListener('runly:consent', dismiss);
  }, [open]);
  if (!open) return null;
  return (
    <aside className="cookie-notice" aria-label="Cookie choices">
      <p>
        Cookies keep you signed in and save your choices. Analytics are optional.{' '}
        <button aria-haspopup="dialog" onClick={policy}>
          Details
        </button>
      </p>
      <CookieButtons close={() => setOpen(false)} />
    </aside>
  );
}
function CookieButtons({ close }: { close: () => void }) {
  const [error, setError] = useState('');
  function choose(choice: Preference) {
    try {
      savePreference(choice);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="consent-buttons">
        <button aria-pressed={preference() === 'essential'} onClick={() => choose('essential')}>
          Reject optional
        </button>
        <button aria-pressed={preference() === 'optional'} onClick={() => choose('optional')}>
          Accept all
        </button>
      </div>
    </>
  );
}
export function CookieChoice({ settings, privacy }: { settings: () => void; privacy: () => void }) {
  return (
    <aside className="cookie-choice cookie-details" aria-label="Cookie preferences">
      <div className="policy-copy">
        <section>
          <h3>Essential cookies</h3>
          <p>
            <code>runly_session</code> keeps you signed in for up to seven days.{' '}
            <code>runly_signin</code> protects social sign-in for ten minutes.{' '}
            <code>runly_preferences_v1</code> saves your choice for 180 days.
          </p>
        </section>
        <section>
          <h3>Device settings</h3>
          <p>
            This browser remembers display preferences, and the join animation. Clear site data to
            reset them.
          </p>
        </section>
        <section>
          <h3>Optional diagnostics</h3>
          <p>
            If you accept, PostHog can measure usage and Sentry can receive browser error reports.
            You can change your choice in Settings at any time.
          </p>
        </section>
        <p role="status">
          {preference() === 'optional'
            ? 'Optional diagnostics are on.'
            : 'Only essential storage is on.'}
        </p>
      </div>
      <button className="privacy-link" onClick={privacy}>
        Privacy Policy
      </button>
      <button className="privacy-link" onClick={settings}>
        Cookie settings
      </button>
    </aside>
  );
}
