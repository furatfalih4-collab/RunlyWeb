import { ArrowRight, ArrowUp, Check, Link2, LoaderCircle, RotateCcw, Users } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePlans } from './catalog';
import { CreditJar } from './credit-jar';
import { sitePolicyVersion } from './policy-text';
import { Clouds, Sky, useReveal } from './sky';
import { useNight } from './theme';
import { ErrorState, number, Wordmark, Words } from './ui';
import type { Coaster } from './coaster';
import { arrivedWith, siteOrigin, type WaitlistEntry, type WaitlistMe } from './waitlist-api';
import { PolicyLinks, WaitlistBar } from './waitlist-frame';
import { useWaitlist, waitlistMessage } from './waitlist-state';

/** Shown for a moment while we find out who is visiting. */
export function WaitlistSplash() {
  const { error, reload } = useWaitlist();
  return (
    <main className="public-wrap waitlist-splash">
      <Sky />
      <Wordmark />
      {error ? (
        <ErrorState message={error} retry={() => void reload()} />
      ) : (
        <p className="sr-only" role="status">
          Loading
        </p>
      )}
    </main>
  );
}

/** The ride behind the page. Without 3D graphics, or with less motion, the sky stays instead. */
function useCoaster() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const coaster = useRef<Coaster | null>(null);
  const night = useNight();
  const [riding, setRiding] = useState(false);
  const [ready, setReady] = useState(false);
  /** `arrive` runs inside the last cloud, so what it changes is never seen changing. */
  const ride = useCallback(async (arrive: () => void) => {
    if (!coaster.current) return arrive();
    window.scrollTo({ top: 0, behavior: 'instant' });
    setRiding(true);
    await coaster.current.ride();
    arrive();
    setRiding(false);
  }, []);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let gone = false;
    void import('./coaster')
      .then(({ createCoaster }) => {
        if (gone || !canvas.current) return;
        coaster.current = createCoaster(canvas.current, {
          night: document.documentElement.dataset.theme === 'dark',
          onVeil: (amount) => veil.current?.style.setProperty('opacity', String(amount)),
        });
        setReady(true);
      })
      .catch(() => {
        /* No WebGL. The page works the same without the ride. */
      });
    return () => {
      gone = true;
      coaster.current?.dispose();
      coaster.current = null;
    };
  }, []);
  useEffect(() => coaster.current?.setNight(night), [night]);
  return {
    canvas,
    veil,
    ready,
    riding,
    ride,
    skip: () => coaster.current?.skip(),
    celebrate: () => coaster.current?.celebrate(),
    firework: (across: number, down: number) => coaster.current?.firework(across, down),
  };
}

/** A number that rolls when it changes, for the live count. */
function LiveCount() {
  const { state, live } = useWaitlist();
  if (!state) return null;
  if (!state.joined)
    return (
      <p className="line-count" data-live={live}>
        <Users size={18} aria-hidden />
        Be the first in line
      </p>
    );
  return (
    <p className="line-count" data-live={live}>
      <Users size={18} aria-hidden />
      <b className="rolling" key={state.joined}>
        {number(state.joined)}
      </b>{' '}
      {state.joined === 1 ? 'person in line' : 'people in line'}
      {live && <span>Live</span>}
    </p>
  );
}

/** Focus without the browser scrolling to it. */
const focusQuietly = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true });

type Step = 'details' | 'code';
function JoinCard({
  entering,
  invite,
  onJoined,
}: {
  entering: boolean;
  invite: string;
  onJoined: (me: WaitlistMe) => void;
}) {
  const { client, me, reload } = useWaitlist();
  const navigate = useNavigate();
  const { search } = useLocation();
  // Someone who opened the emailed link is signed in but has not joined yet.
  const [confirmed, setConfirmed] = useState(false);
  const [step, setStep] = useState<Step>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [invited, setInvited] = useState(invite);
  const [wait, setWait] = useState(0);
  const codeField = useRef<HTMLInputElement>(null);
  const joining = !entering || confirmed;

  useEffect(() => {
    if (!client || !me || me.entry || me.admin) return;
    setConfirmed(true);
    void client.pending().then((given) => {
      setName((now) => now || given.name);
      setInvited((now) => now || given.invite);
    });
  }, [client, me]);
  useEffect(() => {
    if (step === 'code') codeField.current?.focus();
  }, [step]);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function attempt(action: () => Promise<void>) {
    if (!client || pending) return;
    setPending(true);
    setError(null);
    setNotice('');
    try {
      await action();
    } catch (cause) {
      setError(waitlistMessage(cause));
    } finally {
      setPending(false);
    }
  }
  const send = async () => {
    await client!.sendCode(email.trim(), joining ? name.trim() : undefined, invited);
    setWait(60);
  };
  async function join() {
    onJoined(await client!.join(name.trim(), sitePolicyVersion, invited));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void attempt(async () => {
      if (confirmed) return join();
      if (step === 'details') {
        await send();
        setStep('code');
        return;
      }
      await client!.checkCode(email.trim(), code.replace(/\D/g, ''));
      if (joining) return join();
      const who = await reload();
      if (who && !who.entry && !who.admin) setConfirmed(true);
    });
  }
  const title = confirmed
    ? 'One last thing.'
    : step === 'code'
      ? 'Check your email.'
      : entering
        ? 'Welcome back.'
        : 'Save your seat.';
  return (
    <form className="join-card" onSubmit={submit} key={step + confirmed}>
      <h2>{title}</h2>
      {confirmed ? (
        <p>Your email is confirmed, but you’re not in line yet. Pick a name to join.</p>
      ) : step === 'code' ? (
        <p>
          We sent a code to <b>{email.trim()}</b>.
        </p>
      ) : (
        <p>
          {entering
            ? 'Use the email you joined with. We’ll send you a code.'
            : invited
              ? 'A friend invited you. We’ll email you when it’s your turn.'
              : 'We’ll email you when it’s your turn.'}
        </p>
      )}
      {step === 'details' || confirmed ? (
        <>
          {joining && (
            <label>
              Name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                maxLength={60}
                required
              />
            </label>
          )}
          {!confirmed && (
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                maxLength={254}
                required
              />
            </label>
          )}
          {joining && (
            <label className="agree">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                required
              />
              <span>
                I agree to the{' '}
                <a href="/terms" target="_blank">
                  Terms
                </a>{' '}
                and have read the{' '}
                <a href="/privacy" target="_blank">
                  Privacy Policy
                </a>
                .
              </span>
            </label>
          )}
        </>
      ) : (
        <label>
          Code
          <input
            ref={codeField}
            className="code-field"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,12}"
            title="The numbers from the email"
            maxLength={12}
            required
          />
        </label>
      )}
      {error && <ErrorState message={error} />}
      <button className="btn btn-primary" disabled={pending || !client}>
        {pending && <LoaderCircle size={18} className="spinner" aria-hidden />}
        {confirmed
          ? 'Join the waitlist'
          : step === 'code'
            ? joining
              ? 'Confirm and join'
              : 'Enter'
            : joining
              ? 'Join the waitlist'
              : 'Send code'}
        {!pending && <ArrowRight size={18} aria-hidden />}
      </button>
      <p role="status" className={notice ? undefined : 'sr-only'}>
        {notice}
      </p>
      {step === 'code' && !confirmed ? (
        <div className="join-more">
          <button
            type="button"
            disabled={pending || wait > 0}
            onClick={() =>
              void attempt(async () => {
                await send();
                setNotice('A new code is on its way.');
              })
            }
          >
            {wait ? `Send again in ${wait}` : 'Send a new code'}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('details');
              setCode('');
              setError(null);
            }}
          >
            Change email
          </button>
        </div>
      ) : (
        !confirmed && (
          <div className="join-more">
            <button type="button" onClick={() => navigate((entering ? '/' : '/enter') + search)}>
              {entering ? 'Join the waitlist instead' : 'Already joined? Enter here'}
            </button>
          </div>
        )
      )}
    </form>
  );
}

/** Your place in line on top, and a stub below the tear for what to do next. */
function Ticket({
  entry,
  admin,
  onRide,
  children,
}: {
  entry: WaitlistEntry | null;
  admin: boolean;
  /** Set when there is a ride to take again. */
  onRide?: () => void;
  children: ReactNode;
}) {
  function lean(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--x', String((event.clientX - box.left) / box.width));
    event.currentTarget.style.setProperty('--y', String((event.clientY - box.top) / box.height));
  }
  function rest(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty('--x');
    event.currentTarget.style.removeProperty('--y');
  }
  return (
    <article className="ticket" onPointerMove={lean} onPointerLeave={rest}>
      <div className="ticket-main">
        <div className="ticket-top">
          <img src="/brand/runly-tab.svg" width="40" height="40" alt="" />
          {onRide && (
            <button type="button" onClick={onRide}>
              <RotateCcw size={16} aria-hidden /> Ride again
            </button>
          )}
        </div>
        {!entry ? (
          <h2 className="ticket-name">{admin ? 'All access' : 'Doors open'}</h2>
        ) : entry.approved ? (
          <h2 className="ticket-name">You’re in, {entry.name.split(' ')[0]}</h2>
        ) : (
          <>
            <h2>
              Your place in line{' '}
              <b className="rolling" key={entry.ahead}>
                {number(entry.ahead + 1)}
              </b>
            </h2>
            <p>
              {entry.ahead
                ? `${number(entry.ahead)} ${entry.ahead === 1 ? 'person goes' : 'people go'} before you`
                : 'You’re at the front'}
            </p>
          </>
        )}
        {entry && (
          <dl>
            <div>
              <dt>Name</dt>
              <dd>{entry.name}</dd>
            </div>
            <div>
              <dt>Joined</dt>
              <dd>
                {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
                  new Date(entry.joined_at),
                )}
              </dd>
            </div>
            <div>
              <dt>Friends</dt>
              <dd className="rolling" key={entry.invites}>
                {number(entry.invites)}
              </dd>
            </div>
          </dl>
        )}
      </div>
      <div className="ticket-stub">{children}</div>
    </article>
  );
}

/** Every friend who joins through this link moves its owner ahead. */
function Invite({ entry }: { entry: WaitlistEntry }) {
  const [copied, setCopied] = useState(false);
  const link = siteOrigin() + '/?invite=' + entry.invite_code;
  const field = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      field.current?.select();
    }
  }
  return (
    <section className="invite" aria-labelledby="invite-heading">
      <h3 id="invite-heading">Skip ahead</h3>
      <p>
        {entry.invites
          ? `${number(entry.invites)} ${entry.invites === 1 ? 'friend' : 'friends'} joined with your link. Each one moves you ahead.`
          : 'Give a friend this link. When they join, you pass everyone who hasn’t brought one.'}
      </p>
      <div>
        <input
          ref={field}
          readOnly
          value={link.replace(/^https?:\/\//, '')}
          aria-label="Your invite link"
        />
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          {copied ? <Check size={17} aria-hidden /> : <Link2 size={17} aria-hidden />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </section>
  );
}

type Move = { from: number; to: number; friend: boolean };
const climbTime = 3600;
/** Your ticket climbs past the people you just overtook, while the number runs down. */
function Climb({ move, name, onDone }: { move: Move; name: string; onDone: () => void }) {
  const passed = move.from - move.to;
  const [place, setPlace] = useState(move.from + 1);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = still ? 1 : Math.min(1, Math.max(0, now - began - 350) / 1900);
      setPlace(Math.round(move.from + 1 - passed * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    const timer = setTimeout(() => done.current(), climbTime);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [move, passed]);
  return (
    <div className="climb" role="status">
      <div className="climb-line" aria-hidden>
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div className="climb-you" aria-hidden>
        <b>{number(place)}</b>
        <span>{name}</span>
        <ArrowUp size={22} strokeWidth={2.6} />
      </div>
      <strong>
        {move.friend ? 'A friend joined. ' : ''}
        You passed {number(passed)} {passed === 1 ? 'person' : 'people'}!
      </strong>
    </div>
  );
}

const apps = [
  ['runtime', 'Runtime', 'Code'],
  ['afterburn', 'Afterburn', 'Video'],
  ['prism', 'Prism', 'Image'],
];

export function WaitlistPage() {
  const { me, setMe, state, arrived, enter } = useWaitlist();
  const { pathname, search } = useLocation();
  const entering = pathname === '/enter';
  const invite = new URLSearchParams(search).get('invite')?.slice(0, 40) || arrivedWith;
  const navigate = useNavigate();
  const content = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const { catalog } = usePlans();
  const entry = me?.entry ?? null;
  const holds = entry !== null || arrived;
  const { canvas, veil, ready, riding, ride, skip, celebrate, firework } = useCoaster();
  useReveal(content, 'waitlist');

  // Doors open while someone is watching the page.
  const greeted = useRef(false);
  useEffect(() => {
    if (arrived && !greeted.current && ready) celebrate();
    greeted.current = arrived;
  }, [arrived, ready, celebrate]);

  /** The ticket appears once the ride is over, so nothing jumps while you are on it. */
  async function joined(next?: WaitlistMe) {
    await ride(() => next && setMe(next));
    celebrate();
  }

  // Celebrate moving up, also when it happened while the page was closed or on the ride.
  const [move, setMove] = useState<Move | null>(null);
  const last = useRef<WaitlistEntry | null>(null);
  useEffect(() => {
    if (riding) return;
    const before = last.current;
    last.current = entry;
    if (!before || !entry || entry.approved || entry.ahead >= before.ahead) return;
    setMove({ from: before.ahead, to: entry.ahead, friend: entry.invites > before.invites });
    celebrate();
  }, [entry, riding, celebrate]);

  /** Once you are in line, the sky is yours to light up. Cards and controls stay themselves. */
  function lightUp(event: MouseEvent) {
    if (!holds || riding || !canvas.current) return;
    if ((event.target as Element).closest('a, button, input, article, .climb')) return;
    const box = canvas.current.getBoundingClientRect();
    firework((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  }
  function open() {
    navigate('/', { replace: true });
    enter();
  }
  const [line, quiet] = arrived
    ? ['Doors are', 'open.']
    : entry
      ? ['You’re', 'in line.']
      : ['Get in line.', 'Hold on tight.'];
  return (
    <div className="public-wrap waitlist-page" data-riding={riding} data-ready={ready}>
      <section className="waitlist-stage" ref={stage} data-sky={holds && ready} onClick={lightUp}>
        <div className="waitlist-sky" aria-hidden>
          <Clouds />
        </div>
        <canvas ref={canvas} aria-hidden />
        <div className="ride-veil" ref={veil} aria-hidden />
        <WaitlistBar />
        {riding && (
          <button type="button" className="btn skip-ride" onClick={skip} ref={focusQuietly}>
            Skip the ride
          </button>
        )}
        <main className="page-shell" id="main-content" inert={riding}>
          <div className="waitlist-copy">
            <h1 key={line}>
              <Words text={line} quiet={quiet} />
            </h1>
            <p>
              {arrived
                ? state?.active
                  ? 'Your spot came up. Come on in.'
                  : 'The waitlist is over. Come on in.'
                : 'Chat, code, video and images in one desktop studio. We’re letting people in as seats open up.'}
            </p>
            {!arrived && <LiveCount />}
          </div>
          {holds ? (
            <div className="ticket-side">
              <Ticket
                entry={entry}
                admin={me?.admin ?? false}
                onRide={ready && !arrived ? () => void joined() : undefined}
              >
                {arrived ? (
                  <div className="ticket-actions">
                    <button type="button" className="btn btn-primary" onClick={open}>
                      Enter Runly <ArrowRight size={18} aria-hidden />
                    </button>
                    {me?.admin && (
                      <Link className="btn btn-secondary" to="/waitlist/admin">
                        Manage waitlist
                      </Link>
                    )}
                  </div>
                ) : (
                  entry && <Invite entry={entry} />
                )}
              </Ticket>
              {move && entry && !arrived && (
                <Climb
                  key={move.to + '-' + move.from}
                  move={move}
                  name={entry.name}
                  onDone={() => setMove(null)}
                />
              )}
              {entry && !arrived && (
                <p>
                  Leave this open and it changes the moment you’re in. We’ll email you too.
                  {ready && ' Tap the sky while you wait.'}{' '}
                  <Link to="/blog/how-the-line-works">How the line works</Link>
                </p>
              )}
            </div>
          ) : (
            <JoinCard
              key={String(entering)}
              entering={entering}
              invite={invite}
              onJoined={(next) => void joined(next)}
            />
          )}
        </main>
      </section>
      <div ref={content} className="page-shell waitlist-more">
        <section aria-labelledby="inside-heading">
          <h2 id="inside-heading" data-reveal>
            What’s at the <em>end of the line.</em>
          </h2>
          <ul className="line-apps">
            {apps.map(([id, name, kind]) => (
              <li key={id} data-reveal>
                <img
                  className={'app-icon icon-' + id}
                  src={`/studios/${id}.svg`}
                  width="84"
                  height="84"
                  alt=""
                />
                <strong>{name}</strong>
                <span>{kind}</span>
              </li>
            ))}
          </ul>
        </section>
        <CreditJar
          catalog={catalog}
          action={() =>
            holds ? null : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => stage.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                Save your seat
              </button>
            )
          }
        />
      </div>
      <footer className="waitlist-foot page-shell">
        <PolicyLinks />
      </footer>
    </div>
  );
}
