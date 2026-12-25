import { ArrowRight, DoorOpen, Download, LoaderCircle, Mail, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { download, initials, normalizeDate } from './account-parts';
import { Choice, useConfirm } from './controls';
import { Sky } from './sky';
import { WaitlistBar } from './waitlist-frame';
import { ErrorState, number, Spinner } from './ui';
import { BarChart } from './usage-chart';
import type { Waitlist, WaitlistOverview, WaitlistPerson, WaitlistShow } from './waitlist-api';
import { useWaitlist, waitlistMessage } from './waitlist-state';

const pageSize = 50;
const day = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(value));

/** The desk on its own page, for running the waitlist without a Runly account. */
export function WaitlistDeskPage() {
  const { me, arrived, enter } = useWaitlist();
  // Admins may come and go. Leaving the desk should not greet them again.
  useEffect(() => {
    if (me?.admin && arrived) enter();
  }, [me, arrived, enter]);
  return (
    <div className="account-layout desk-page">
      <Sky />
      <WaitlistBar />
      <main className="account-main">
        <div className="account-content">
          <div className="dash-heading">
            <h1>Waitlist</h1>
            <Link className="btn btn-secondary" to="/">
              Open Runly
            </Link>
          </div>
          <WaitlistDesk />
        </div>
      </main>
    </div>
  );
}

export function WaitlistDesk() {
  const { status, client, me } = useWaitlist();
  if (status === 'off')
    return (
      <section className="panel">
        <div className="empty-state compact">
          <DoorOpen size={26} aria-hidden />
          <h3>The waitlist isn’t connected yet</h3>
          <p>Everyone can open the site until this build is connected to Supabase.</p>
        </div>
      </section>
    );
  if (!client) return <Spinner />;
  return me?.admin ? <Desk client={client} /> : <DeskSignIn client={client} />;
}

/** Runly accounts and the waitlist have separate sign-ins, so an admin confirms their email here. */
function DeskSignIn({ client }: { client: Waitlist }) {
  const { me, reload } = useWaitlist();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (!sent) {
        await client.sendCode(email.trim());
        setSent(true);
      } else {
        await client.checkCode(email.trim(), code.replace(/\D/g, ''));
        await reload();
      }
    } catch (cause) {
      setError(waitlistMessage(cause));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="panel settings-panel">
      <form className="field-stack" onSubmit={submit}>
        <h2>Confirm it’s you</h2>
        {me && !me.admin && (
          <p>This email isn’t a waitlist admin. Use the one that was set up in Supabase.</p>
        )}
        <label>
          Admin email
          <input
            type="email"
            value={email}
            readOnly={sent}
            autoComplete="email"
            required
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {sent && (
          <label>
            Code from your email
            <input
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
        )}
        {error && <ErrorState message={error} />}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={pending}>
            {pending && <LoaderCircle size={16} className="spinner" aria-hidden />}
            {sent ? 'Open the desk' : 'Send code'}
          </button>
        </div>
      </form>
    </section>
  );
}

function Desk({ client }: { client: Waitlist }) {
  const { state } = useWaitlist();
  const [overview, setOverview] = useState<WaitlistOverview | null>(null);
  const [list, setList] = useState<{ total: number; people: WaitlistPerson[] } | null>(null);
  const [find, setFind] = useState('');
  const [show, setShow] = useState<WaitlistShow>('waiting');
  const [skip, setSkip] = useState(0);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [amount, setAmount] = useState('10');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [ask, confirming] = useConfirm();
  const [stopping, setStopping] = useState(false);

  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    const [summary, people] = await Promise.all([
      client.overview(),
      client.people(find, show, skip),
    ]);
    // A slower, older answer must not replace a newer one.
    if (turn !== latest.current) return;
    setOverview(summary);
    setList(people);
  }, [client, find, show, skip]);
  const joined = state?.joined;
  const revision = state?.revision;
  // Runs again for every person who joins, gathered into one request.
  useEffect(() => {
    const timer = setTimeout(
      () => void load().catch((cause) => setError(waitlistMessage(cause))),
      250,
    );
    return () => clearTimeout(timer);
  }, [load, joined, revision]);

  async function act(id: string, action: () => Promise<string>) {
    if (pending) return;
    setPending(id);
    setError(null);
    setNotice('');
    try {
      setNotice(await action());
      setChosen(new Set());
    } catch (cause) {
      setError(waitlistMessage(cause));
    } finally {
      await load().catch(() => {});
      setPending(null);
    }
  }
  /** The change is already saved. Email trouble is reported without undoing it. */
  async function deliver(done: string) {
    let sent = 0;
    try {
      for (let more = true; more;) {
        const result = await client.deliver();
        sent += result.sent;
        more = result.more;
        await load();
      }
    } catch (cause) {
      setError(waitlistMessage(cause));
    }
    return done + (sent ? ` ${number(sent)} ${sent === 1 ? 'email' : 'emails'} sent.` : '');
  }
  const people = (count: number) => number(count) + (count === 1 ? ' person' : ' people');
  const letIn = (numbers: number[]) =>
    act('in', async () =>
      deliver(people(await client.setAccess(numbers, true)) + ' can now enter.'),
    );
  async function remove(person: WaitlistPerson) {
    const sure = await ask({
      title: `Remove access for ${person.name}?`,
      text: 'They go back to the waitlist page and keep their number.',
      action: 'Remove access',
    });
    if (sure)
      await act('out', async () => {
        await client.setAccess([person.number], false);
        return `${person.name} is back in line.`;
      });
  }
  async function start() {
    const sure = await ask({
      title: 'Start the waitlist?',
      text: 'Only people you let in can open the site. Everyone else sees the waitlist page.',
      action: 'Start waitlist',
    });
    if (sure)
      await act('switch', async () => {
        await client.setActive(true, false);
        return 'The waitlist is on.';
      });
  }

  if (!overview || !list)
    return error ? <ErrorState message={error} retry={() => void load()} /> : <Spinner />;
  const waiting = overview.joined - overview.approved;
  const { mail } = overview;
  const waitingHere = list.people.filter((person) => !person.approved_at);
  const days = overview.days;
  return (
    <>
      {confirming}
      {stopping && (
        <StopSheet
          waiting={waiting}
          onCancel={() => setStopping(false)}
          onStop={(sendLaunch) => {
            setStopping(false);
            void act('switch', async () => {
              await client.setActive(false, sendLaunch);
              return deliver('The site is open to everyone.');
            });
          }}
        />
      )}
      <section className="panel ai-status" data-paused={!overview.active}>
        <i aria-hidden>
          <DoorOpen size={23} />
        </i>
        <div>
          <h2>{overview.active ? 'The waitlist is on' : 'The site is open to everyone'}</h2>
          <p>
            {overview.active
              ? 'Only people you let in can open the site.'
              : 'Visitors go straight to the site.'}
          </p>
        </div>
        <button
          className={'btn ' + (overview.active ? 'btn-secondary' : 'btn-primary')}
          disabled={!!pending}
          onClick={() => (overview.active ? setStopping(true) : void start())}
        >
          {overview.active ? 'Stop waitlist' : 'Start waitlist'}
        </button>
      </section>
      <p className={notice ? 'account-notice' : 'sr-only'} role="status">
        {notice}
      </p>
      {error && <ErrorState message={error} />}
      <section className="panel">
        <BarChart
          title="Joined in the last 14 days"
          unit={days.reduce((sum, item) => sum + item.joined, 0) === 1 ? 'person' : 'people'}
          first={day(days[0].day, { month: 'short', day: 'numeric' })}
          last="Today"
          empty="Nobody joined in the last 14 days."
          data={days.map((item) => ({
            key: item.day,
            label: day(item.day, { weekday: 'long', month: 'short', day: 'numeric' }),
            value: item.joined,
          }))}
        />
        <dl className="readings">
          <div>
            <dt>Joined</dt>
            <dd>{number(overview.joined)}</dd>
          </div>
          <div>
            <dt>Waiting</dt>
            <dd>{number(waiting)}</dd>
          </div>
          <div>
            <dt>Have access</dt>
            <dd>{number(overview.approved)}</dd>
          </div>
          <div>
            <dt>Emails sent</dt>
            <dd>{number(mail.sent)}</dd>
          </div>
        </dl>
      </section>
      {mail.waiting + mail.failed > 0 && !pending && (
        <section className="panel ai-status" data-paused="true">
          <i aria-hidden>
            <Mail size={22} />
          </i>
          <div>
            <h2>{number(mail.waiting + mail.failed)} emails not sent</h2>
            <p>These people already have access. Only the email is missing.</p>
          </div>
          <button
            className="btn btn-primary"
            onClick={() =>
              void act('mail', async () => {
                await client.retryMail();
                return deliver('Done.');
              })
            }
          >
            Send now
          </button>
        </section>
      )}
      {waiting > 0 && (
        <section className="panel next-up">
          <div>
            <h2>Let the next people in</h2>
            <p>
              People with the most friends go first, then whoever joined first. They each get an
              email.
            </p>
          </div>
          <Choice
            label="How many people"
            value={amount}
            onChange={setAmount}
            options={['1', '10', '25', '100', '500'].map((value) => ({
              value,
              label: value === '1' ? '1 person' : value + ' people',
            }))}
          />
          <button
            className="btn btn-primary"
            disabled={!!pending}
            onClick={() =>
              void act('in', async () =>
                deliver(people(await client.letInNext(Number(amount))) + ' can now enter.'),
              )
            }
          >
            {pending === 'in' && <LoaderCircle size={16} className="spinner" aria-hidden />}
            Let in <ArrowRight size={16} aria-hidden />
          </button>
        </section>
      )}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>People</h2>
            <p aria-live="polite">{people(list.total)}</p>
          </div>
          <button
            className="text-button"
            disabled={!list.total || !!pending}
            onClick={() =>
              void act('export', async () => {
                const all: WaitlistPerson[] = [];
                for (let from = 0; from < list.total; from += pageSize)
                  all.push(...(await client.people(find, show, from)).people);
                download('runly-waitlist.csv', [
                  ['Number', 'Name', 'Email', 'Friends', 'Joined', 'Access since', 'Emailed'],
                  ...all.map((person) => [
                    person.number,
                    person.name,
                    person.email,
                    person.invites,
                    person.joined_at,
                    person.approved_at ?? '',
                    person.mailed_at ?? '',
                  ]),
                ]);
                return people(all.length) + ' exported.';
              })
            }
          >
            <Download size={16} aria-hidden /> Export
          </button>
        </div>
        <div className="table-filters">
          <input
            type="search"
            aria-label="Search people"
            placeholder="Search by name or email"
            value={find}
            onChange={(event) => {
              setFind(event.target.value);
              setSkip(0);
              setChosen(new Set());
            }}
          />
          <Choice
            label="Show"
            value={show}
            onChange={(value) => {
              setShow(value as WaitlistShow);
              setSkip(0);
              setChosen(new Set());
            }}
            options={[
              { value: 'waiting', label: 'Waiting' },
              { value: 'approved', label: 'Have access' },
              { value: 'all', label: 'Everyone' },
            ]}
          />
        </div>
        {waitingHere.length > 0 && (
          <div className="choose-people">
            <label>
              <input
                type="checkbox"
                checked={chosen.size === waitingHere.length}
                onChange={(event) =>
                  setChosen(
                    new Set(event.target.checked ? waitingHere.map(({ number }) => number) : []),
                  )
                }
              />
              {chosen.size ? number(chosen.size) + ' chosen' : 'Choose all on this page'}
            </label>
            {chosen.size > 0 && (
              <button
                className="btn btn-primary"
                disabled={!!pending}
                onClick={() => void letIn([...chosen])}
              >
                Let in {number(chosen.size)}
              </button>
            )}
          </div>
        )}
        {list.people.length ? (
          <ul className="rows people-rows">
            {list.people.map((person) => (
              <li key={person.number}>
                {person.approved_at ? (
                  <span className="avatar" aria-hidden>
                    {initials(person.name)}
                  </span>
                ) : (
                  <input
                    type="checkbox"
                    aria-label={'Choose ' + person.name}
                    checked={chosen.has(person.number)}
                    onChange={(event) => {
                      const next = new Set(chosen);
                      if (event.target.checked) next.add(person.number);
                      else next.delete(person.number);
                      setChosen(next);
                    }}
                  />
                )}
                <div>
                  <strong>{person.name}</strong>
                  <span>{person.email}</span>
                  <span>
                    No. {number(person.number)}, joined {normalizeDate(person.joined_at)}
                    {person.invites > 0 &&
                      `, ${person.invites} ${person.invites === 1 ? 'friend' : 'friends'}`}
                  </span>
                </div>
                {person.approved_at ? (
                  <button
                    className="text-button"
                    disabled={!!pending}
                    onClick={() => void remove(person)}
                  >
                    Remove access<span className="sr-only"> for {person.name}</span>
                  </button>
                ) : (
                  <button
                    className="btn btn-secondary"
                    disabled={!!pending}
                    onClick={() => void letIn([person.number])}
                  >
                    Let in<span className="sr-only"> {person.name}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-state compact">
            <Search size={24} aria-hidden />
            <p>Nobody here.</p>
          </div>
        )}
        {list.total > pageSize && (
          <div className="pages">
            <button
              className="btn btn-secondary"
              disabled={!skip}
              onClick={() => {
                setSkip(Math.max(0, skip - pageSize));
                setChosen(new Set());
              }}
            >
              Previous
            </button>
            <span>
              {number(skip + 1)} to {number(Math.min(list.total, skip + pageSize))}
            </span>
            <button
              className="btn btn-secondary"
              disabled={skip + pageSize >= list.total}
              onClick={() => {
                setSkip(skip + pageSize);
                setChosen(new Set());
              }}
            >
              Next
            </button>
          </div>
        )}
      </section>
      {overview.log.length > 0 && (
        <section className="panel">
          <h2>What admins did</h2>
          <ul className="rows">
            {overview.log.map((item) => (
              <li key={item.id}>
                <span className="row-icon" aria-hidden>
                  <DoorOpen size={18} />
                </span>
                <div>
                  <strong>{item.action}</strong>
                  <span className="wrap">{item.detail}</span>
                </div>
                <div className="row-end">
                  <span>{item.actor}</span>
                  <time dateTime={item.created_at}>{normalizeDate(item.created_at)}</time>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Opening the site can email a lot of people, so this says how many. */
function StopSheet({
  waiting,
  onCancel,
  onStop,
}: {
  waiting: number;
  onCancel: () => void;
  onStop: (sendLaunch: boolean) => void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState(waiting > 0);
  useEffect(() => {
    const dialog = sheet.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      className="account-sheet"
      ref={sheet}
      aria-labelledby="stop-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="stop-title">Stop the waitlist?</h2>
      <p>The site opens to everyone straight away. You can start the waitlist again later.</p>
      {waiting > 0 && (
        <label className="stop-email">
          <input
            type="checkbox"
            checked={email}
            onChange={(event) => setEmail(event.target.checked)}
          />
          <span>
            Email the {waiting === 1 ? '1 person' : number(waiting) + ' people'} still waiting that
            Runly is open. This can’t be undone.
          </span>
        </label>
      )}
      <div className="form-actions">
        <button className="btn btn-primary" onClick={() => onStop(email)}>
          {email ? 'Stop and send emails' : 'Stop waitlist'}
        </button>
        <button className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
