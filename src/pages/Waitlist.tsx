import {
  guidePaths,
  knownPage,
  guides,
  features,
  featurePath,
  pageTitles,
  type GuideName,
} from './guideRoutes';
import { GuideArt } from './GuideArt';
import { FeatureGuide, Directory } from './FeatureGuide';
import { gsap } from 'gsap';
import { HolidayBar, HolidayGift, ChristmasSnow } from './Holiday';
import { Blog, Tour, Security } from './WaitlistGuide';
import { Sky, SkyMenu, CookieNotice, CookieChoice } from './WaitlistSky';

import { useLayoutEffect, useRef, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LockKeyhole, ChartNoAxesCombined } from 'lucide-react';
import { ErrorNotice, Mark, Modal } from '../components';
import { post } from '../api';
import { clearTelemetryIdentity } from '../telemetry';
import type { User } from '../../shared/types';
import { Preferences, useOption } from './WaitlistSettings';
import type { Queue } from './WaitlistRoster';
import { Activity, Roster, useQueue } from './WaitlistRoster';
import { PhoneMenu, usePhoneMenu } from './PhoneMenu';
import { SocialLinks, Help, Policies, PolicyLayout, policyTitles } from './Policies';
import './waitlist.css';
import './waitlist-guide.css';
import './reading.css';
import { Pricing } from './Pricing';
import { clearIntent } from '../intake';
import { Landing, Documentation, type Launch } from './Landing';

type Overlay = 'Waitlist activity' | 'A holiday avatar for your spot';
export default function Waitlist({
  user,
  initial,
  access = false,
  launch,
  gated = false,
  children,
  onEnter,
}: {
  user?: User;
  initial?: Queue;
  access?: boolean;
  launch: Launch;
  gated?: boolean;
  children: ReactNode;
  onEnter: () => Promise<void>;
}) {
  const phone = usePhoneMenu();
  const [day, setDay] = useState(() => localStorage.getItem('runly-sky') !== 'night');
  useEffect(() => {
    document.documentElement.dataset.theme = day ? 'light' : 'dark';
  }, [day]);
  const motion = useOption('runly-sky-motion', true);
  const snow = useOption('runly-snow', true);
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
    localStorage.setItem('runly-theme', next ? 'light' : 'dark');
  }
  const frame = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Overlay | null>(null);
  const [pendingShare, setPendingShare] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const queue = useQueue(!!user && !access, initial);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const guide = guides.get(pathname);
  const feature = features.find(([title]) => featurePath(title) === pathname);
  function show(key: GuideName) {
    setPanel(null);
    navigate(guidePaths[key]);
  }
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
          clearIntent(sessionStorage);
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
  const scene = !knownPage(pathname)
    ? 'missing'
    : pathname === '/pricing'
      ? 'pricing'
      : pageTitles.has(pathname)
        ? 'guide'
        : children
          ? 'auth'
          : user
            ? 'member'
            : 'home';
  const discover = scene === 'home';
  useLayoutEffect(() => {
    const bar = frame.current?.querySelector<HTMLElement>('.night-bar');
    if (!bar) return;
    let active = false;
    const update = () => {
      const next = window.scrollY > (active ? 8 : 26);
      if (active === next) return;
      active = next;
      bar.toggleAttribute('data-scrolled', next);
    };
    bar.removeAttribute('data-scrolled');
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [pathname]);
  useLayoutEffect(() => {
    if (limitMotion) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const elements = frame.current?.querySelectorAll(
        '.invite-copy>*:not(.sky-signature),.night-auth>form,.member-card>*,.support-page>h1,.feature-steps>*,.feature-guide>form,.support-page>.policy-copy>*,.post-grid>button,.guide-directory>a,.lost-route>*,.sky-settings>section,.policy-reader>section',
      );
      if (elements?.length)
        gsap.from(elements, {
          y: 10,
          opacity: 0.78,
          duration: 0.32,
          ease: 'power3.out',
          stagger: { amount: 0.12 },
          clearProps: 'transform,opacity',
        });
    });
    return () => mm.revert();
  }, [pathname, scene, limitMotion]);
  return (
    <div
      ref={frame}
      data-reduce={limitMotion}
      data-still={!motion[0] || limitMotion}
      data-plain={plain[0]}
      data-compact={compact[0]}
      className={'night scene-' + scene + (discover ? ' discovery' : '')}
      data-theme={day ? 'light' : 'dark'}
    >
      {scene === 'pricing' || scene === 'guide' ? null : plain[0] ? (
        <div className="sky" aria-hidden />
      ) : (
        <>
          <Sky day={day} paused={!motion[0] || limitMotion} />
          {snow[0] && motion[0] && !limitMotion && <ChristmasSnow />}
        </>
      )}
      {(scene === 'home' || scene === 'member') && (
        <HolidayBar open={() => setPanel('A holiday avatar for your spot')} />
      )}
      <header className="night-bar">
        <Link
          className="night-logo"
          to={access ? '/workspace' : '/'}
          aria-label={access ? 'Back to chats' : 'Runly home'}
        >
          <Mark />
          Runly
        </Link>
        {phone ? (
          <PhoneMenu
            avatar={user?.avatar}
            access={access}
            key={pathname}
            show={show}
            signedIn={!!user}
            busy={busy}
            reduced={limitMotion}
            logout={() => void action('/auth/logout')}
          />
        ) : (
          <nav aria-label="Waitlist navigation">
            <SkyMenu show={show} key={pathname} />
            {access ? null : user ? (
              <button
                className="night-pill"
                disabled={busy}
                onClick={() => void action('/auth/logout')}
              >
                Sign out
              </button>
            ) : pathname === '/login' ? (
              <Link className="night-pill" to="/signup">
                {gated ? 'Join waitlist' : 'Sign up'}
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
        {scene === 'missing' ? (
          <section className="lost-route">
            <div aria-hidden className="lost-art">
              4
              <svg viewBox="0 0 120 120" fill="none" stroke="currentColor">
                <circle cx="60" cy="60" r="49" strokeWidth="9" />
                <circle cx="60" cy="60" r="40" strokeDasharray="1 6.854" strokeWidth="5" />
                <g className="north">
                  <path d="M60 25 71 60H49Z" fill="currentColor" />
                  <path d="M60 95 71 60H49Z" fill="currentColor" opacity=".32" />
                </g>
              </svg>
              4
            </div>
            <h1>
              <span className="sr-only">404 </span>Page not found
            </h1>
            <p>The link may be out of date. Check the address or head back to Runly.</p>
            <Link className="night-pill" to={access ? '/workspace' : '/'}>
              {access ? 'Open workspace' : 'Back home'}
            </Link>
          </section>
        ) : scene === 'guide' ? (
          <article key={pathname} className="support-page" data-guide={guide}>
            <h1>
              {guide && guide in policyTitles
                ? policyTitles[guide as keyof typeof policyTitles]
                : guide === 'Cookies'
                  ? 'Cookie Policy'
                  : pageTitles.get(pathname)}
            </h1>
            {feature ? (
              <FeatureGuide feature={feature} launch={launch} waiting={!!user && !access} />
            ) : !guide ? (
              <Directory section={pathname} />
            ) : guide === 'Help' ? (
              <Help signedIn={!!user} />
            ) : guide === 'Documentation' ? (
              <Documentation />
            ) : guide === 'Community' ? (
              <div className="policy-copy company-page">
                <GuideArt name="Community" />
                <h2>Show us what you’re building.</h2>
                <p>Share a preview on Discord, ask for feedback, or follow Runly for updates.</p>
                <div className="help-links">
                  <SocialLinks />
                </div>
              </div>
            ) : guide === 'What’s new' ? (
              <div className="policy-copy release-notes">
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
            ) : guide === 'About' ? (
              <div className="policy-copy company-page">
                <GuideArt name="About" />
                <h2>Keep the idea and the work together.</h2>
                <p>
                  Runly is a workspace for turning a conversation into a working site or app. A
                  project holds the brief and shared files. Each chat keeps its own drafts, so you
                  can try a different direction without replacing the original.
                </p>
                <div className="help-links">
                  <Link to="/product">Explore the tools</Link>
                  <Link to="/docs">Read the guide</Link>
                  <Link to="/community">Join the community</Link>
                </div>
              </div>
            ) : guide === 'Careers' ? (
              <div className="policy-copy company-page">
                <GuideArt name="Careers" />
                <h2>Working at Runly</h2>
                <p>There are no open roles right now. Follow Runly for hiring updates.</p>
                <div className="help-links">
                  <SocialLinks />
                </div>
              </div>
            ) : guide === 'Blog' ? (
              <Blog />
            ) : guide === 'Security' ? (
              <Security help={() => show('Help')} />
            ) : guide === 'How it works' ? (
              <Tour />
            ) : guide === 'Cookies' ? (
              <PolicyLayout section="Cookies">
                <CookieChoice settings={() => show('Settings')} />
              </PolicyLayout>
            ) : guide === 'Settings' ? (
              <>
                <p className="device-note">
                  Display and privacy choices are saved in this browser.
                </p>
                <Preferences
                  adminAccess={initial?.adminAccess}
                  avatar={data?.avatar}
                  day={[day, setTheme]}
                  plain={plain}
                  snow={snow}
                  motion={motion}
                  compact={compact}
                  dates={dates}
                  reduced={reduced}
                  name={access ? undefined : name}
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
              <Policies section={guide} />
            )}
          </article>
        ) : discover ? (
          <Landing launch={launch} gated={gated} show={show} paused={limitMotion || !!panel} />
        ) : scene === 'pricing' ? (
          <Pricing waiting={!!user && !access} />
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
                            <h1>{data.open ? 'You’re approved' : 'Beta waitlist'}</h1>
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
                            : 'Your spot is saved. You can enter Runly once your account is approved.'}
                        </p>
                        <button
                          disabled={!data.open || busy}
                          className="night-primary"
                          onClick={() => void action('/waitlist/enter')}
                        >
                          {!data.open && <LockKeyhole />}
                          {data.open ? 'Try Runly' : 'Waiting for approval'}
                        </button>
                      </>
                    )}
                  </>
                ) : null}
              </>
            )}
            {(queue.error || error) && !panel && <ErrorNotice message={queue.error || error} />}
            {queue.error && !panel && <button onClick={queue.reload}>Retry</button>}
          </section>
        )}
      </main>
      <footer>
        <CookieNotice policy={() => show('Cookies')} />
        <div className="sky-links">
          <button onClick={() => show('Cookies')}>Cookies</button>
          {(Object.keys(policyTitles) as (keyof typeof policyTitles)[]).map((key) => (
            <button key={key} onClick={() => show(key)}>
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
          title={panel}
          close={() => {
            setPanel(null);
            setError('');
          }}
        >
          {panel === 'A holiday avatar for your spot' ? (
            <HolidayGift
              member={!!user}
              settings={() => (access ? navigate('/settings') : show('Settings'))}
            />
          ) : (
            <Activity reduced={limitMotion} />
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
          y: 4,
          opacity: 0.2,
          duration: 0.55,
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
            y: 4,
            duration: 0.66,
            ease: 'power2.out',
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
