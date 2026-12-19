import { featurePath, examples, solutions, type Guide, guidePaths } from './guideRoutes';
import { Link } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronDown, Settings2, CircleHelp } from 'lucide-react';
import { gsap } from 'gsap';
import { useConsent, savePreference, type Preference } from '../consent';

export function Sky({ day, paused }: { day: boolean; paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useRef<gsap.core.Timeline | null>(null);
  const stopped = useRef(paused);
  const visible = useRef(true);
  useLayoutEffect(() => {
    stopped.current = paused;
    motion.current?.paused(!visible.current || stopped.current || document.hidden);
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
              xPercent: [12, -11, 21, -21][i],
              yPercent: i % 2 ? 3 : -4,
              duration: [34, 40, 42, 37][i],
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
        tl.paused(!visible.current || document.hidden || stopped.current);
      };
      const observer = new IntersectionObserver(([entry]) => {
        visible.current = entry.isIntersecting;
        sync();
      });
      observer.observe(ref.current!);
      document.addEventListener('visibilitychange', sync);
      return () => {
        observer.disconnect();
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
              className={'cloud-layer wisps layer-' + i}
              src={'/landing/cirrus-' + n + '.webp?v=2'}
              decoding="async"
              onError={({ currentTarget: img }) => {
                if (!img.dataset.retry) {
                  img.dataset.retry = 'yes';
                  img.src = '/landing/cirrus-' + (n === 0 ? 1 : 0) + '.webp';
                } else img.hidden = true;
              }}
              width="960"
              height="690"
              alt=""
            />
          ))}
      </div>
    </div>
  );
}

export type { Guide } from './guideRoutes';
export function SkyMenu({ show }: { show: (panel: Guide) => void }) {
  const timer = useRef<number>(undefined);
  const openedByHover = useRef(false);
  const previousBox = useRef<DOMRect | null>(null);
  const focusFirst = useRef(false);

  const exit = useRef<gsap.core.Tween | null>(null);
  const cancel = () => {
    clearTimeout(timer.current);
    if (exit.current) {
      exit.current.reverse();
      exit.current = null;
    }
  };
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      exit.current?.kill();
    },
    [],
  );
  const [open, setOpen] = useState(''),
    [index, select] = useState(-1);

  const host = useRef<HTMLDivElement>(null),
    toggle = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!host.current?.contains(e.target as Node)) setOpen('');
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancel();
        setOpen('');
        toggle.current?.focus({ preventScroll: true });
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

  function dismiss(label: string, group: HTMLElement) {
    const menu = group.querySelector<HTMLElement>('.sky-menu');
    if (!menu || group.querySelector('.sky-menu :focus-visible')) return;
    const hide = () => {
      exit.current = null;
      setOpen((value) => (value === label ? '' : value));
    };
    if (
      menu.closest('[data-reduce=true]') ||
      matchMedia('(prefers-reduced-motion:reduce)').matches
    ) {
      hide();
      return;
    }
    exit.current = gsap.to(menu, {
      opacity: 0,
      y: -4,
      duration: 0.13,
      ease: 'power2.in',
      onComplete: hide,
      overwrite: 'auto',
    });
  }
  function reveal(label: string) {
    previousBox.current = host.current?.querySelector('.sky-menu')?.getBoundingClientRect() ?? null;
    select(-1);
    setOpen(label);
  }
  useLayoutEffect(() => {
    const menu = host.current?.querySelector<HTMLElement>('.sky-menu');
    const panel = menu?.querySelector<HTMLElement>('.sky-panel');
    if (!menu || !panel) return;
    const previous = previousBox.current;
    previousBox.current = null;
    if (focusFirst.current) {
      panel.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
      focusFirst.current = false;
    }
    const place = () => {
      const start = host.current!.getBoundingClientRect().left;
      const space = document.documentElement.clientWidth - start - 16;
      // Reserve room for the widest menu so the left edge stays fixed when switching.
      const width = parseFloat(getComputedStyle(menu).getPropertyValue('--wide-menu'));
      menu.style.left = Math.min(0, space - width) + 'px';
    };
    place();
    const media = gsap.matchMedia();
    if (!menu.closest('[data-reduce=true]')) {
      media.add('(prefers-reduced-motion:no-preference)', () => {
        const base = {
          duration: 0.31,
          ease: 'power3.out',
          clearProps: 'width,height,transform,opacity',
        };
        if (previous) {
          const next = panel.getBoundingClientRect();
          gsap.fromTo(
            menu,
            { width: previous.width, height: previous.height, x: previous.left - next.left },
            { ...base, width: next.width, height: next.height, x: 0 },
          );
        } else {
          gsap.from(menu, { ...base, y: -7, opacity: 0, duration: 0.2 });
        }
        gsap.from(panel, {
          opacity: previous ? 0.18 : 0.65,
          x: previous ? 6 : 0,
          duration: 0.22,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        });
      });
    }
    window.addEventListener('resize', place);
    return () => {
      exit.current?.kill();
      exit.current = null;
      media.revert();
      window.removeEventListener('resize', place);
    };
  }, [open]);
  function go(panel: Guide) {
    setOpen('');
    toggle.current?.focus();
    show(panel);
  }
  function item(panel: Guide, summary: string, label: string = panel) {
    return (
      <Link to={guidePaths[panel]} onClick={() => setOpen('')} aria-label={label}>
        <strong>{label}</strong>
        {summary}
      </Link>
    );
  }
  const ideas = open === 'Solutions',
    rows = ideas ? solutions : examples;
  const current = index < 0 ? null : rows[index];
  const groups = ideas
    ? [{ heading: 'Who it’s for', start: 0, entries: rows }]
    : [
        { heading: 'Build with Runly', start: 0, entries: rows.slice(0, 3) },
        { heading: 'Inside the workspace', start: 3, entries: rows.slice(3) },
      ];
  return (
    <>
      <div className="center-nav" ref={host}>
        {['Product', 'Solutions', 'Resources'].map((label) => (
          <div
            key={label}
            className="sky-navigation"
            onPointerEnter={cancel}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'mouse') return;
              cancel();
              const group = event.currentTarget;
              timer.current = window.setTimeout(() => dismiss(label, group), 95);
            }}
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
                setOpen((value) => (value === label ? '' : value));
            }}
          >
            <button
              className="sky-toggle"
              aria-label={label}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'mouse') return;
                cancel();
                if (open !== label) {
                  toggle.current = event.currentTarget;
                  openedByHover.current = true;
                  reveal(label);
                }
              }}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown') return;
                event.preventDefault();
                cancel();
                toggle.current = event.currentTarget;
                openedByHover.current = false;
                if (open === label) {
                  host.current?.querySelector<HTMLAnchorElement>('.sky-menu a')?.focus();
                } else {
                  focusFirst.current = true;
                  reveal(label);
                }
              }}
              aria-expanded={open === label}
              aria-controls={open === label ? 'sky-menu' : undefined}
              onClick={(e) => {
                toggle.current = e.currentTarget;
                cancel();
                const close = open === label && (!e.detail || !openedByHover.current);
                openedByHover.current = false;
                if (close) setOpen('');
                else if (open !== label) reveal(label);
              }}
            >
              <span>{label}</span>
              <ChevronDown />
            </button>
            {open === label && (
              <div className="sky-menu" id="sky-menu" data-panel={open}>
                <div className="sky-panel">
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
                        <p>
                          <strong>From the blog</strong> Guides and product updates
                        </p>
                        <button onClick={() => go('Blog')}>
                          Browse posts <ChevronRight />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className={'sky-columns' + (ideas ? ' sky-columns-single' : '')}>
                        {groups.map(({ heading, start, entries }) => (
                          <section key={heading}>
                            <h2>{heading}</h2>
                            {entries.map(([title, summary], offset) => (
                              <Link
                                key={title}
                                to={featurePath(title)}
                                data-preview={index === start + offset}
                                onPointerEnter={(e) => {
                                  if (e.pointerType === 'mouse') select(start + offset);
                                }}
                                onFocus={() => select(start + offset)}
                                onClick={() => setOpen('')}
                              >
                                <strong>{title}</strong>
                                {summary}
                              </Link>
                            ))}
                          </section>
                        ))}
                      </div>
                      <div className="sky-detail">
                        <p key={index} role="status">
                          <strong>
                            {current ? (ideas ? 'Try this idea' : 'Example') : 'First steps'}
                          </strong>
                          {current?.[2] ??
                            (ideas
                              ? 'Choose a starting point for your next project.'
                              : 'Pick a tool to see a sample prompt.')}
                        </p>
                        <button onClick={() => go('How it works')}>
                          How it works <ChevronRight />
                        </button>
                      </div>
                    </>
                  )}
                </div>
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
  if (useConsent()) return null;
  return (
    <aside className="cookie-notice" aria-label="Cookie choices">
      <p>
        Cookies keep you signed in and save your choices. Analytics are optional.{' '}
        <button onClick={policy}>Details</button>
      </p>
      <CookieButtons />
    </aside>
  );
}
function CookieButtons() {
  const [error, setError] = useState('');
  function choose(choice: Preference) {
    try {
      savePreference(choice);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="consent-buttons">
        <button onClick={() => choose('essential')}>Reject optional</button>
        <button onClick={() => choose('optional')}>Accept all</button>
      </div>
    </>
  );
}
export function CookieChoice({ settings }: { settings: () => void }) {
  const optional = useConsent() === 'optional';
  return (
    <aside className="storage-guide" aria-label="Cookie preferences">
      <div className="policy-copy policy-reader">
        <section>
          <h3>Essential cookies</h3>
          <dl>
            <dt>
              <code>runly_session</code>
            </dt>
            <dd>Keeps you signed in for up to seven days.</dd>
            <dt>
              <code>runly_signin</code>
            </dt>
            <dd>Protects social sign-in for ten minutes.</dd>
            <dt>
              <code>runly_preferences_v1</code>
            </dt>
            <dd>Remembers your cookie choice for 180 days.</dd>
          </dl>
        </section>
        <section>
          <h3>Device settings</h3>
          <p>
            This browser remembers display preferences and the join animation. Clear site data to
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
        <div className="cookie-state">
          <p role="status">
            {optional ? 'Optional diagnostics are on.' : 'Only essential storage is on.'}
          </p>
          <button className="night-pill" onClick={settings}>
            Cookie settings
          </button>
        </div>
      </div>
    </aside>
  );
}
