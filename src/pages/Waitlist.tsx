import { gsap } from 'gsap';
import { HolidayBar, HolidayGift } from './Holiday';
import { Blog, Tour, Security } from './WaitlistGuide';
import type { Guide } from './WaitlistSky';
import { Sky, SkyMenu, CookieNotice, CookieChoice } from './WaitlistSky';

import { useLayoutEffect, useRef, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LockKeyhole, ChartNoAxesCombined } from 'lucide-react';
import { ErrorNotice, Mark, Modal } from '../components';
import { post } from '../api';
import { clearTelemetryIdentity } from '../telemetry';
import type { User } from '../../shared/types';
import { Preferences, useOption } from './WaitlistSettings';
import type { Queue } from './WaitlistRoster';
import { Activity, Roster, useQueue } from './WaitlistRoster';
import { PhoneMenu, usePhoneMenu } from './PhoneMenu';
import { SocialLinks, Help, Policies, policyTitles } from './Policies';
import './waitlist.css';
import './waitlist-guide.css';
import { Pricing } from './Pricing';
import { Invitation } from './Invitation';

type Overlay =
  keyof typeof policyTitles | Guide | 'Waitlist activity' | 'A holiday avatar for your spot';
export default function Waitlist({
  user,
  initial,
  children,
  onEnter,
}: {
  user?: User;
  initial?: Queue;
  children: ReactNode;
  onEnter: () => Promise<void>;
}) {
  const phone = usePhoneMenu();
  const [day, setDay] = useState(() => localStorage.getItem('runly-sky') !== 'night');
  const motion = useOption('runly-sky-motion', true);
  const plain = useOption('runly-plain', false);
  const compact = useOption('runly-compact-list', false);
  const dates = useOption('runly-join-dates', true);
  const reduced = useOption('runly-reduce-motion', false);
  const [displayName, rename] = useState<string>();
  const name = displayName || user?.name;
  const [limitMotion] = reduced;
  function setTheme(next: boolean) {
    setDay(next);
    localStorage.setItem('runly-sky', next ? 'day' : 'night');
  }
  const frame = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Overlay | null>(null);
  const [pendingShare, setPendingShare] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const queue = useQueue(!!user, initial);
  const { pathname } = useLocation();
  useEffect(() => {
    setPanel(null);
    setError('');
  }, [pathname]);
  async function action(path: string, body?: { visible: boolean }) {
    if (busy) return;
    const pendingValue = body?.visible;
    setPendingShare(pendingValue);
    setBusy(true);
    setError('');
    try {
      await post(path, body);
      if (path === '/waitlist/visibility') queue.setVisible(!!pendingValue);
      if (path === '/auth/logout') {
        try {
          localStorage.setItem('runly-logout', String(Date.now()));
          clearTelemetryIdentity();
        } finally {
          window.location.replace('/');
        }
      } else if (path === '/waitlist/enter') await onEnter();
      else queue.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPendingShare(undefined);
      setBusy(false);
    }
  }
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  const data = queue.data;
  const scene = pathname === '/pricing' ? 'pricing' : children ? 'auth' : user ? 'member' : 'home';
  useLayoutEffect(() => {
    if (limitMotion) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const elements = frame.current?.querySelectorAll(
        '.invite-copy>*:not(.sky-signature),.night-auth>form,.member-card>*',
      );
      if (elements?.length)
        gsap.from(elements, {
          y: 10,
          opacity: 0,
          duration: 0.46,
          ease: 'power3.out',
          stagger: 0.045,
          clearProps: 'transform,opacity',
        });
    });
    return () => mm.revert();
  }, [pathname, scene, data?.open, limitMotion]);
  return (
    <div
      ref={frame}
      data-reduce={limitMotion}
      data-still={!motion[0] || limitMotion}
      data-plain={plain[0]}
      data-compact={compact[0]}
      className={'night scene-' + scene}
      data-theme={day ? 'light' : 'dark'}
    >
      {plain[0] ? (
        <div className="sky" aria-hidden />
      ) : (
        <Sky day={day} paused={!motion[0] || limitMotion} />
      )}
      {scene !== 'auth' && <HolidayBar open={() => setPanel('A holiday avatar for your spot')} />}
      <header className="night-bar">
        <Link className="night-logo" to="/" aria-label="Runly home">
          <Mark />
          Runly
        </Link>
        {phone ? (
          <PhoneMenu
            key={pathname}
            show={setPanel}
            signedIn={!!user}
            busy={busy}
            reduced={limitMotion}
            logout={() => void action('/auth/logout')}
          />
        ) : (
          <nav aria-label="Waitlist navigation">
            <SkyMenu show={setPanel} />
            {user ? (
              <button
                className="night-pill"
                disabled={busy}
                onClick={() => void action('/auth/logout')}
              >
                Sign out
              </button>
            ) : pathname === '/login' ? (
              <Link className="night-pill" to="/signup">
                Join waitlist
              </Link>
            ) : (
              <Link className="night-pill" to="/login">
                Sign in
              </Link>
            )}
          </nav>
        )}
      </header>
      <main>
        {scene === 'pricing' ? (
          <Pricing waiting member={!!user} />
        ) : (
          <section
            className={
              children
                ? 'night-card glass night-auth'
                : user
                  ? 'night-card glass member-card'
                  : 'hero-space'
            }
            key={pathname + (user ? 'joined' : 'guest')}
          >
            {children || (
              <>
                {user ? (
                  <>
                    {data && (
                      <>
                        <div className="queue-heading">
                          <div>
                            <h1>{data.open ? 'The beta is open' : 'Beta waitlist'}</h1>
                            <button
                              className="open-stats"
                              onClick={() => setPanel('Waitlist activity')}
                              aria-label="Waitlist activity"
                            >
                              <MemberCount total={data.total} reduced={limitMotion} />
                              <ChartNoAxesCombined />
                            </button>
                          </div>
                          <div className="my-rank">
                            <Arrival joinedAt={data.joinedAt} reduced={limitMotion} />
                            <span>Your spot</span>
                            <strong className="night-rank">
                              #{data.position?.toLocaleString()}
                            </strong>
                          </div>
                        </div>
                        <Roster reduced={limitMotion} queue={queue} dates={dates[0]} />
                        <p className="night-message">
                          {data.open
                            ? 'Your workspace is ready.'
                            : 'Come back here to try Runly when the beta opens.'}
                        </p>
                        <button
                          disabled={!data.open || busy}
                          className="night-primary"
                          onClick={() => void action('/waitlist/enter')}
                        >
                          {!data.open && <LockKeyhole />}
                          {data.open ? 'Try Runly' : 'Beta opens soon'}
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <Invitation
                    paused={limitMotion || !!panel}
                    tour={() => setPanel('How it works')}
                  />
                )}
              </>
            )}
            {(queue.error || error) && !panel && <ErrorNotice message={queue.error || error} />}
            {queue.error && !panel && <button onClick={queue.reload}>Retry</button>}
          </section>
        )}
      </main>
      <footer>
        <CookieNotice policy={() => setPanel('Cookies')} />
        <div className="sky-links">
          <button aria-haspopup="dialog" onClick={() => setPanel('Cookies')}>
            Cookies
          </button>
          {(Object.keys(policyTitles) as (keyof typeof policyTitles)[]).map((key) => (
            <button key={key} onClick={() => setPanel(key)}>
              {policyTitles[key]}
            </button>
          ))}
        </div>
        <small className="rights">© {new Date().getFullYear()} Runly. All rights reserved.</small>
      </footer>
      {panel && (
        <Modal
          scrollBody
          key={panel}
          wide={panel === 'Blog' || panel === 'How it works'}
          title={
            panel === 'Cookies'
              ? 'Cookie Policy'
              : panel in policyTitles
                ? policyTitles[panel as keyof typeof policyTitles]
                : panel
          }
          close={() => {
            setPanel(null);
            setError('');
          }}
        >
          {panel === 'A holiday avatar for your spot' ? (
            <HolidayGift member={!!user} settings={() => setPanel('Settings')} />
          ) : panel === 'Community' ? (
            <div className="policy-copy">
              <div className="help-links">
                <SocialLinks />
              </div>
            </div>
          ) : panel === 'Waitlist activity' ? (
            <Activity reduced={limitMotion} />
          ) : panel === 'What’s new' ? (
            <div className="policy-copy">
              <h3>Beta waitlist</h3>
              <p>
                Choose a public name or hide it on the roster. You can change your avatar and
                privacy choice in Settings.
              </p>
              <h3>Inside the workspace</h3>
              <p>
                The new preview lets you switch between pages, test a phone layout and inspect the
                files for a single conversation.
              </p>
            </div>
          ) : panel === 'About' ? (
            <div className="policy-copy">
              <p>
                Runly is a workspace for turning a conversation into a working site or app. A
                project holds the brief and shared files. Each chat keeps its own drafts, so you can
                try a different direction without replacing the original.
              </p>
            </div>
          ) : panel === 'Careers' ? (
            <div className="policy-copy">
              <p>There are no openings listed here. Follow Runly for hiring updates.</p>
              <div className="help-links">
                <SocialLinks />
              </div>
            </div>
          ) : panel === 'Blog' ? (
            <Blog />
          ) : panel === 'Security' ? (
            <Security help={() => setPanel('Help')} />
          ) : panel === 'How it works' ? (
            <Tour />
          ) : panel === 'Cookies' ? (
            <CookieChoice
              settings={() => setPanel('Settings')}
              privacy={() => setPanel('Privacy')}
            />
          ) : panel === 'Help' ? (
            <Help signedIn={!!user} />
          ) : panel === 'Settings' ? (
            <>
              <Preferences
                adminAccess={initial?.adminAccess}
                avatar={data?.avatar}
                day={[day, setTheme]}
                plain={plain}
                motion={motion}
                compact={compact}
                dates={dates}
                reduced={reduced}
                name={name}
                rename={(next) => {
                  rename(next);
                  queue.reload();
                }}
                privateName={[
                  !(pendingShare ?? data?.visible),
                  (next) => void action('/waitlist/visibility', { visible: !next }),
                ]}
                busy={busy}
              />
              {error && <ErrorNotice message={error} />}
            </>
          ) : (
            <Policies section={panel} />
          )}
        </Modal>
      )}
    </div>
  );
}

function MemberCount({ total, reduced }: { total: number; reduced: boolean }) {
  const previous = useRef(total);
  const [delta, setDelta] = useState(0);
  const host = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const change = total - previous.current;
    previous.current = total;
    if (change <= 0) return;
    setDelta(change);
    const timer = setTimeout(() => setDelta(0), 2600);
    return () => clearTimeout(timer);
  }, [total]);
  useLayoutEffect(() => {
    if (!delta || reduced) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const root = host.current!;
      gsap
        .timeline()
        .from(root.querySelector('b'), {
          rotationX: -85,
          y: 4,
          opacity: 0.2,
          duration: 0.55,
          transformPerspective: 160,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        })
        .fromTo(
          root.querySelector('small'),
          { opacity: 0, x: -4 },
          { opacity: 1, x: 0, duration: 0.35, ease: 'power2.out' },
          0.08,
        )
        .to(root.querySelector('small'), { opacity: 0, y: -6, duration: 0.32 }, 2.1);
    });
    return () => mm.revert();
  }, [delta, total, reduced]);
  return (
    <span ref={host} aria-live="polite" aria-atomic="true" className="count-roll">
      <b>{total.toLocaleString()}</b> {total === 1 ? 'member' : 'members'}
      {delta > 0 && <small key={total}>+{delta.toLocaleString()} joined</small>}
    </span>
  );
}
function Arrival({ joinedAt, reduced }: { joinedAt?: number; reduced: boolean }) {
  const burst = useRef<HTMLSpanElement>(null);
  const [fresh] = useState(
    () =>
      joinedAt &&
      Math.abs(Date.now() - joinedAt) < 120000 &&
      localStorage.getItem('runly-arrival') !== String(joinedAt),
  );
  useLayoutEffect(() => {
    if (!fresh) return;
    localStorage.setItem('runly-arrival', String(joinedAt));
    if (reduced) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const el = burst.current!;
      const timeline = gsap.timeline({ delay: 0.82 });
      timeline
        .from(
          el.parentElement!.querySelector('.night-rank'),
          {
            rotationX: 85,
            transformPerspective: 350,
            scale: 0.64,
            duration: 0.66,
            ease: 'back.out(1.45)',
            clearProps: 'transform',
          },
          0,
        )
        .fromTo(
          el.children,
          {
            opacity: 1,
            scale: 0.4,
            backgroundColor: (i) =>
              ['#ee4c56', '#f7a544', '#ffd347', '#41c888', '#4c96f5', '#a081f3', '#fd82b2'][i % 7],
          },
          {
            x: (i) => Math.cos((i * Math.PI) / 10) * (40 + (i % 4) * 14),
            y: (i) => Math.sin((i * Math.PI) / 10) * (36 + (i % 4) * 12),
            scale: 1,
            rotation: (i) => (i % 2 ? 225 : -140),
            duration: 1.03,
            ease: 'power3.out',
          },
          0.1,
        )
        .to(el.children, { opacity: 0, scale: 0, duration: 0.42, stagger: 0.016 }, 0.61);
    });
    return () => mm.revert();
  }, [fresh, reduced, joinedAt]);
  return fresh ? (
    <>
      <span className="arrival" ref={burst} aria-hidden>
        {Array.from({ length: 20 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className="sr-only" role="status">
        You’re on the waitlist.
      </span>
    </>
  ) : null;
}
