import { ArrowRight, Check, Link2, LoaderCircle, RotateCcw, Users } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePlans } from './catalog';
import { recall, remember } from './consent';
import { useConfirm } from './controls';
import { CreditJar } from './credit-jar';
import { PolicyLinks, sitePolicyVersion } from './policies';
import { Clouds, Sky, useReveal } from './sky';
import { ThemeToggle, useNight } from './theme';
import { ErrorState, number, Wordmark, Words } from './ui';
import type { Coaster } from './coaster';
import type { WaitlistEntry } from './waitlist-api';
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
function useCoaster(firstRide: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const coaster = useRef<Coaster | null>(null);
  const night = useNight();
  const first = useRef(firstRide);
  const [riding, setRiding] = useState(false);
  const [ready, setReady] = useState(false);
  const ride = useCallback(async (from: 'summit' | 'station') => {
    if (!coaster.current) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    setRiding(true);
    await coaster.current.ride(from);
    setRiding(false);
  }, []);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let gone = false;
    void import('./coaster')
      .then(({ createCoaster }) => {
        if (gone || !canvas.current) return;
        coaster.current = createCoaster(
          canvas.current,
          document.documentElement.dataset.theme === 'dark',
        );
        setReady(true);
        if (!first.current) return;
        first.current = false;
        remember('runly-ride', 'yes');
        void ride('summit');
      })
      .catch(() => {
        /* No WebGL. The page works the same without the ride. */
      });
    return () => {
      gone = true;
      coaster.current?.dispose();
      coaster.current = null;
    };
  }, [ride]);
  useEffect(() => coaster.current?.setNight(night), [night]);
  return {
    canvas,
    ready,
    riding,
    ride,
    skip: () => coaster.current?.skip(),
    celebrate: () => coaster.current?.celebrate(),
  };
}

/** A number that rolls when it changes, for the live count. */
function LiveCount() {
  const { state, live } = useWaitlist();
  if (!state) return null;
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
function JoinCard({ entering, onJoined }: { entering: boolean; onJoined: () => void }) {
  const { client, me, setMe, reload } = useWaitlist();
  const navigate = useNavigate();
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
  const [wait, setWait] = useState(0);
  const codeField = useRef<HTMLInputElement>(null);
  const joining = !entering || confirmed;

  useEffect(() => {
    if (!client || !me || me.entry || me.admin) return;
    setConfirmed(true);
    void client.pendingName().then((value) => setName((now) => now || value));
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
    await client!.sendCode(email.trim(), joining ? name.trim() : undefined);
    setWait(60);
  };
  async function join() {
    const next = await client!.join(name.trim(), sitePolicyVersion);
    setMe(next);
    onJoined();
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
        <p>Your email is confirmed. Pick a name and you’re in line.</p>
      ) : step === 'code' ? (
        <p>
          {entering ? 'If ' : 'We sent a code to '}
          <b>{email.trim()}</b>
          {entering ? ' is on the list, a code is on its way.' : '.'}
        </p>
      ) : (
        <p>
          {entering
            ? 'Use the email you joined with. We’ll send you a code.'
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
            <button type="button" onClick={() => navigate(entering ? '/' : '/enter')}>
              {entering ? 'Join the waitlist instead' : 'Already joined? Enter here'}
            </button>
          </div>
        )
      )}
    </form>
  );
}

/** Your place in line, as something worth keeping. It leans toward the pointer. */
function Ticket({
  entry,
  admin,
  children,
}: {
  entry: WaitlistEntry | null;
  admin: boolean;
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
      <div className="ticket-top">
        <img src="/brand/runly-tab.svg" width="34" height="34" alt="" />
        <span>{admin && !entry ? 'Admin pass' : 'Runly waitlist'}</span>
      </div>
      {entry ? (
        <>
          <h2>
            <span className="sr-only">You are </span>
            <small>No.</small> {number(entry.number)}
          </h2>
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
              <dt>{entry.approved ? 'Status' : 'Ahead of you'}</dt>
              <dd className="rolling" key={entry.approved ? 'in' : entry.ahead}>
                {entry.approved ? 'You’re in' : number(entry.ahead)}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <h2 className="ticket-name">{admin ? 'All access' : 'Doors open'}</h2>
      )}
      <div className="ticket-tear">{children}</div>
    </article>
  );
}

function Share() {
  const [copied, setCopied] = useState(false);
  async function share() {
    const link = location.origin + '/';
    try {
      if (navigator.share) await navigator.share({ title: 'Runly', url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      /* Closed without sharing. */
    }
  }
  return (
    <button type="button" className="btn btn-secondary" onClick={() => void share()}>
      {copied ? <Check size={17} aria-hidden /> : <Link2 size={17} aria-hidden />}
      {copied ? 'Link copied' : 'Share'}
    </button>
  );
}

const apps = [
  ['runtime', 'Runtime', 'Code'],
  ['afterburn', 'Afterburn', 'Video'],
  ['prism', 'Prism', 'Image'],
];

export function WaitlistPage() {
  const { client, me, setMe, state, arrived, enter } = useWaitlist();
  const entering = useLocation().pathname === '/enter';
  const navigate = useNavigate();
  const content = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const { catalog } = usePlans();
  const [ask, confirming] = useConfirm();
  const [problem, setProblem] = useState<string | null>(null);
  const entry = me?.entry ?? null;
  const holds = entry !== null || arrived;
  const { canvas, ready, riding, ride, skip, celebrate } = useCoaster(
    !holds && !entering && recall('runly-ride') === null,
  );
  useReveal(content, 'waitlist');

  // Doors open while someone is watching the page.
  const greeted = useRef(false);
  useEffect(() => {
    if (arrived && !greeted.current && ready) celebrate();
    greeted.current = arrived;
  }, [arrived, ready, celebrate]);

  async function joined() {
    await ride('station');
    celebrate();
  }
  async function leave() {
    const sure = await ask({
      title: 'Leave the waitlist?',
      text: 'We’ll delete your name, email and number. Joining again puts you at the back.',
      action: 'Leave',
    });
    if (!sure || !client) return;
    try {
      await client.leave();
      await client.signOut();
      setMe(null);
      setProblem(null);
    } catch (cause) {
      setProblem(waitlistMessage(cause));
    }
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
      {confirming}
      <section className="waitlist-stage" ref={stage}>
        <div className="waitlist-sky" aria-hidden>
          <Clouds />
        </div>
        <canvas ref={canvas} aria-hidden />
        <header className="waitlist-bar page-shell">
          <Wordmark />
          <ThemeToggle />
        </header>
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
              <Ticket entry={entry} admin={me?.admin ?? false}>
                {arrived ? (
                  <>
                    <button type="button" className="btn btn-primary" onClick={open}>
                      Enter Runly <ArrowRight size={18} aria-hidden />
                    </button>
                    {me?.admin && (
                      <Link className="btn btn-secondary" to="/waitlist/admin">
                        Manage waitlist
                      </Link>
                    )}
                  </>
                ) : (
                  <>
                    <Share />
                    {ready && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void joined()}
                      >
                        <RotateCcw size={17} aria-hidden /> Ride again
                      </button>
                    )}
                  </>
                )}
              </Ticket>
              {entry && !arrived && (
                <p>
                  Keep this page open and it changes the moment you’re in. We’ll email you too.{' '}
                  <button type="button" onClick={() => void leave()}>
                    Leave the waitlist
                  </button>
                </p>
              )}
              {problem && <ErrorState message={problem} />}
            </div>
          ) : (
            <JoinCard key={String(entering)} entering={entering} onJoined={() => void joined()} />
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
