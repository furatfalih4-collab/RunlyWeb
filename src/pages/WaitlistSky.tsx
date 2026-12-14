import { Link } from 'react-router-dom';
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
              duration: [18, 23, 22, 17][i],
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            },
            0,
          );
        });
      // Start partway through each glide, away from the stationary turnarounds.
      if (day) tl.time(6);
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
export const solutions = [
  [
    'Small businesses',
    'Bookings, quotes and customer requests',
    'Build a request form for a repair shop that sorts appointments by urgency and location.',
  ],
  [
    'Side projects',
    'Test an idea with a small first version',
    'Make a local walking guide with a filter for distance and a printable route.',
  ],
  [
    'Creators',
    'Portfolio sites and client handoffs',
    'Build a portfolio for a ceramicist with a gallery, dimensions and commission requests.',
  ],
];
export type Guide =
  | 'Documentation'
  | 'What’s new'
  | 'About'
  | 'Careers'
  | 'Community'
  | 'Blog'
  | 'Security'
  | 'How it works'
  | 'Help'
  | 'Settings'
  | 'Cookies';
export function SkyMenu({ show, access }: { access: boolean; show: (panel: Guide) => void }) {
  const timer = useRef<number>(undefined);
  const openedByHover = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  const [open, setOpen] = useState(''),
    [index, select] = useState(0);
  const host = useRef<HTMLDivElement>(null),
    toggle = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!host.current?.contains(e.target as Node)) setOpen('');
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen('');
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
    setOpen('');
    toggle.current?.focus();
    show(panel);
  }
  function item(panel: Guide, summary: string, label: string = panel) {
    return (
      <button onClick={() => go(panel)} aria-label={label}>
        <strong>{label}</strong>
        {summary}
      </button>
    );
  }
  const ideas = open === 'Solutions',
    rows = ideas ? solutions : examples;
  const current = rows[index] ?? rows[0];
  const groups = ideas
    ? [{ heading: 'Who it’s for', start: 0, entries: rows }]
    : [
        { heading: 'Build with Runly', start: 0, entries: rows.slice(0, 3) },
        { heading: 'Inside the workspace', start: 3, entries: rows.slice(3) },
      ];
  return (
    <>
      {access && (
        <div className="center-nav" ref={host}>
          {['Product', 'Solutions', 'Resources'].map((label) => (
            <div
              key={label}
              className="sky-navigation"
              onPointerEnter={(e) => {
                if (e.pointerType !== 'mouse') return;
                cancel();
                toggle.current = e.currentTarget.querySelector('button');
                if (open !== label) {
                  openedByHover.current = true;
                  select(0);
                  setOpen(label);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') {
                  cancel();
                  const navigation = e.currentTarget;
                  timer.current = window.setTimeout(() => {
                    if (!navigation.contains(document.activeElement))
                      setOpen((value) => (value === label ? '' : value));
                  }, 180);
                }
              }}
              onBlur={(e) => {
                if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
                  setOpen((value) => (value === label ? '' : value));
              }}
            >
              <button
                className="sky-toggle"
                aria-label={label}
                aria-expanded={open === label}
                aria-controls={open === label ? 'sky-menu' : undefined}
                onClick={(e) => {
                  toggle.current = e.currentTarget;
                  cancel();
                  const close = open === label && (!e.detail || !openedByHover.current);
                  if (open !== label) select(0);
                  openedByHover.current = false;
                  setOpen(close ? '' : label);
                }}
              >
                <span>{label}</span>
                <ChevronDown />
              </button>
              {open === label && (
                <div className="sky-menu" id="sky-menu">
                  {open === 'Resources' ? (
                    <>
                      <div className="sky-columns">
                        <section>
                          <h2>Learn</h2>
                          {item('Documentation', 'Learn the workspace.')}
                          {item('Blog', 'Guides and notes from Runly.')}
                          {item('Help', 'Account and waitlist support.', 'Help center')}
                          {item('What’s new', 'The latest changes in Runly.')}
                        </section>
                        <section>
                          <h2>Connect</h2>
                          {item('Community', 'Find Runly on social media.')}
                          <a
                            href="https://discord.gg/gzq6wqXT36"
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            <strong>Discord</strong>Join the conversation.
                          </a>
                          <h2>Company</h2>
                          {item('About', 'Why we’re building Runly.')}
                          {item('Careers', 'Hiring updates from Runly.')}
                        </section>
                      </div>
                      <div className="sky-detail">
                        <p>From the blog</p>
                        <button onClick={() => go('Blog')}>Browse posts</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={'sky-columns' + (ideas ? ' sky-columns-single' : '')}>
                        {groups.map(({ heading, start, entries }) => (
                          <section key={heading}>
                            <h2>{heading}</h2>
                            {entries.map(([title, summary], offset) => (
                              <button
                                key={title}
                                aria-pressed={index === start + offset}
                                onPointerEnter={(e) => {
                                  if (e.pointerType === 'mouse') select(start + offset);
                                }}
                                onFocus={() => select(start + offset)}
                                onClick={() => select(start + offset)}
                              >
                                <strong>{title}</strong>
                                {summary}
                              </button>
                            ))}
                          </section>
                        ))}
                      </div>
                      <div className="sky-detail">
                        <p role="status">
                          <strong>{ideas ? 'Try this idea' : 'Example'}</strong>
                          {current[2]}
                        </p>
                        <button onClick={() => go('How it works')}>How it works</button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
          <Link to="/pricing" className="price-link" onClick={() => setOpen('')}>
            Pricing
          </Link>
          <button
            onClick={() => {
              setOpen('');
              show('Security');
            }}
          >
            Security
          </button>
        </div>
      )}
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
