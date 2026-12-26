import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  KeyRound,
  Laptop2,
  Monitor,
  Plus,
  Search,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Link, Outlet, useLocation, useMatch } from 'react-router-dom';
import { Editors, Freely, Hero, Models } from './showcase';
import { DownloadOptions, usePlans } from './catalog';
import { api, type Plan } from './api';
import { CreditJar } from './credit-jar';
import { Shot } from './shots';
import { aDay, forOneDollar } from './plan-pitch';
import { familyOf, useFamilies, type Family } from './plan-sizes';
import { useSession } from './session';
import { SiteFooter, SiteHeader } from './header';
import { usePointerDepth } from './motion';
import { Sky, useReveal } from './sky';
import { Finale, Statement, Toolkit, Workflow } from './story';
import { PlanCard, price, Words } from './ui';

export function PublicLayout() {
  const home = Boolean(useMatch('/'));
  const { credential } = useSession();
  const content = useRef<HTMLElement>(null);
  useReveal(content, useLocation().pathname);
  usePointerDepth();
  return (
    <div className={home ? 'public-wrap landing' : 'public-wrap'}>
      <Sky />
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteHeader signedIn={Boolean(credential)} />
      <main id="main-content" ref={content}>
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
export function Home() {
  return (
    <>
      <Hero />
      <Statement />
      <Workflow />
      <Editors />
      <Models />
      <Toolkit />
      <Freely />
      <Finale />
    </>
  );
}
export function Announcement() {
  return (
    <article className="release-article page-shell">
      <header className="panorama">
        <h1>
          <Words text="Introducing" quiet="Runly for Windows" />
        </h1>
        <div className="release-buttons">
          <Link className="release-button" to="/download">
            Get Runly
          </Link>
          <Link className="release-button secondary" to="/pricing">
            Compare plans
          </Link>
        </div>
      </header>
      <div className="release-preview" data-reveal>
        <Shot
          name="runtime-chat-window"
          eager
          alt="Runly for Windows with a live project preview beside the chat"
        />
      </div>
      <section data-reveal>
        <h2>A workspace on your PC</h2>
        <p>
          Open a local project and edit offline.{' '}
          <Link to="/account/devices">Link your desktop</Link> to use AI.
        </p>
        <h2>Live preview</h2>
        <p>
          See changes beside the conversation. Open the editor in a separate window for finer
          control.
        </p>
      </section>
    </article>
  );
}
const planQuestions = [
  [
    'How do credits work?',
    'Every message to an AI model uses credits. Longer work and larger models use more. Credits work with all models. Chips work with basic models.',
  ],
  [
    'How do I change or cancel my plan?',
    'Go to Plans & billing in your account. Choose a new plan or open the billing portal to cancel.',
  ],
  [
    'What does x2 mean?',
    'It’s a bigger size of the same plan. Pro x2 has everything in Pro with twice the monthly credits, for twice the price.',
  ],
  [
    'Do unused credits carry over?',
    'No. Your plan’s credits start fresh each month, and what’s left from the month before expires. Chips don’t expire this way.',
  ],
  ['Do I need an account for local editing?', 'No. You only need an account for online features.'],
];
function Question({ question, answer }: { question: string; answer: string }) {
  return (
    <details className="question">
      <summary>
        {question}
        <Plus size={19} aria-hidden />
      </summary>
      <p>{answer}</p>
    </details>
  );
}
const yes = (
  <span className="included">
    <Check size={15} strokeWidth={3} aria-label="Included" />
  </span>
);
const no = (
  <span className="none">
    <span className="sr-only">Not included</span>
  </span>
);
const paid = (plan: Plan) => (plan.monthly_credits ? yes : no);
const always = () => yes;
function figure(plan: Plan, value: (plan: Plan) => string) {
  if (!plan.monthly_credits) return no;
  const [amount, unit] = value(plan).split(' ');
  return (
    <span className="figure">
      <b>{amount}</b> <small>{unit}</small>
    </span>
  );
}
const comparison: Array<[string, Array<[string, (plan: Plan) => ReactNode]>]> = [
  [
    'Value',
    [
      ['Credits a day, about', (plan) => figure(plan, aDay)],
      ['Credits for each $1', (plan) => figure(plan, forOneDollar)],
    ],
  ],
  [
    'AI',
    [
      ['Basic models with Chips', always],
      ['Claude models', paid],
      ['ChatGPT models', paid],
      ['Switch models in one chat', paid],
      ['Effort control', paid],
      ['Agents', paid],
      ['Skills', paid],
    ],
  ],
  [
    'Editors',
    [
      ['Runtime for code', always],
      ['Afterburn for video', always],
      ['Prism for images', always],
    ],
  ],
  [
    'App',
    [
      ['Live preview', always],
      ['Projects', always],
      ['Offline editing', always],
    ],
  ],
];

/** Plans as columns: a credit chart first, then what each plan can do. Roles are explicit because the rows use grid. */
/** Compares the sizes chosen on the cards above, and changes with them. */
function Compare({ families, most }: { families: Family[]; most: number }) {
  const catalog = families.map(({ plan }) => plan);
  return (
    <section className="compare" aria-labelledby="compare-heading">
      <h2 id="compare-heading" data-reveal>
        Side by side.
      </h2>
      <table
        role="table"
        aria-labelledby="compare-heading"
        style={{ '--plans': catalog.length } as CSSProperties}
        data-reveal
      >
        <thead role="rowgroup">
          <tr role="row">
            <td role="cell" />
            {catalog.map((plan) => (
              <th role="columnheader" scope="col" key={plan.id}>
                {plan.name}
                <small>{price(plan)}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" className="compare-chart">
            <th role="rowheader" scope="row">
              Credits
              <small>Every month</small>
            </th>
            {catalog.map((plan) => (
              <td role="cell" key={plan.id}>
                <span
                  className="credit-bar"
                  style={{ '--share': plan.monthly_credits / most } as CSSProperties}
                >
                  <b>
                    {plan.monthly_credits ? (
                      <>
                        {Math.round(plan.monthly_credits / 1_000_000)} <small>million</small>
                      </>
                    ) : (
                      <small>Chips only</small>
                    )}
                  </b>
                  <i />
                </span>
              </td>
            ))}
          </tr>
        </tbody>
        {comparison.map(([group, rows]) => (
          <tbody role="rowgroup" key={group}>
            <tr role="row" className="compare-group">
              <th role="rowheader" scope="rowgroup">
                {group}
              </th>
            </tr>
            {rows.map(([label, value]) => (
              <tr role="row" key={label}>
                <th role="rowheader" scope="row">
                  {label}
                </th>
                {catalog.map((plan) => (
                  <td role="cell" key={plan.id}>
                    {value(plan)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </section>
  );
}

/** The live catalog, asked for again now and then so an open page keeps up with changes. */
function useLivePlans() {
  const { catalog, verified } = usePlans();
  const [fresh, setFresh] = useState<Plan[] | null>(null);
  useEffect(() => {
    if (!verified) return;
    const abort = new AbortController();
    const timer = setInterval(() => {
      if (document.hidden) return;
      api
        .plans(abort.signal)
        .then(({ plans }) => Array.isArray(plans) && plans.length && setFresh(plans))
        .catch(() => {
          /* The prices already on the page stay. */
        });
    }, 30_000);
    return () => {
      clearInterval(timer);
      abort.abort();
    };
  }, [verified]);
  return { catalog: fresh ?? catalog, verified };
}

/** The case for the biggest plan, in three real figures from the catalog. */
function GoBigger({ catalog }: { catalog: Plan[] }) {
  const paid = catalog
    .filter((plan) => plan.monthly_credits > 0 && familyOf(plan.id) === plan.id)
    .sort((a, b) => a.monthly_credits - b.monthly_credits);
  const small = paid[0];
  const big = paid[paid.length - 1];
  if (!small || small === big) return null;
  const times = Math.floor(big.monthly_credits / small.monthly_credits);
  const [daily, unit] = aDay(big).split(' ');
  return (
    <section className="go-bigger" aria-labelledby="bigger-heading">
      <h2 id="bigger-heading" data-reveal>
        Big ideas need <em>big fuel.</em>
      </h2>
      <div>
        <article data-reveal>
          <strong>{times}x</strong>
          <h3>the credits of {small.name}</h3>
          <p>Say yes to the second version. And the third. {big.name} gives you the room.</p>
        </article>
        <article data-reveal>
          <strong>
            {daily} <small>{unit}</small>
          </strong>
          <h3>credits a day on {big.name}</h3>
          <p>Hand off the big job in the morning. Chase the wild idea after lunch.</p>
        </article>
        <article data-reveal>
          <strong>Zero</strong>
          <h3>commitment</h3>
          <p>Go all in for one big month. Cancel before the next, and keep everything you made.</p>
        </article>
      </div>
    </section>
  );
}

/** A soft light on the card under the pointer. */
function shine(event: PointerEvent) {
  const card = (event.target as Element).closest<HTMLElement>('.plan-card');
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--x', event.clientX - box.left + 'px');
  card.style.setProperty('--y', event.clientY - box.top + 'px');
}

export function Pricing() {
  const { catalog, verified } = useLivePlans();
  const { account } = useSession();
  const most = Math.max(1, ...catalog.map((plan) => plan.monthly_credits));
  const first = catalog
    .filter((plan) => plan.monthly_credits)
    .sort((a, b) => a.monthly_credits - b.monthly_credits)[0];
  const families = useFamilies(catalog, account?.plan_id);
  return (
    <section className="price-page">
      <header className="panorama">
        <div className="page-shell">
          <h1>
            <Words text="Make room for" quiet="your ideas." />
          </h1>
          <p>The studio is free. Add AI, and watch how far an idea can go.</p>
          {verified && <span className="live-mark">Live prices</span>}
        </div>
      </header>
      <div className="page-shell">
        <div className="plans-grid" onPointerMove={shine}>
          {families.map(({ id, plan, sizes, choose }) => (
            <PlanCard
              key={id}
              plan={plan}
              sizes={sizes}
              onSize={choose}
              catalog={catalog}
              current={plan.id === account?.plan_id}
              compareTo={first}
              share={plan.monthly_credits / most}
            />
          ))}
        </div>
        <GoBigger catalog={catalog} />
        <CreditJar
          catalog={catalog}
          action={(plan) => (
            <Link
              className="btn btn-primary"
              to={plan.monthly_credits ? '/account/billing?plan=' + plan.id : '/download'}
            >
              {plan.monthly_credits ? 'Continue with ' + plan.name : 'Get the app'}
              <ArrowRight size={17} aria-hidden />
            </Link>
          )}
        />
        <Compare families={families} most={most} />
        <div className="faq" data-reveal>
          <div>
            <h2>Plan questions</h2>
            <Link className="inline-link" to="/support">
              Visit support <ArrowRight size={16} />
            </Link>
          </div>
          <div>
            {planQuestions.map(([q, a]) => (
              <Question key={q} question={q} answer={a} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
export function Download() {
  return (
    <section className="download-intro page-shell">
      <header className="download-copy">
        <h1>
          <Words text="Download" quiet="Runly" />
        </h1>
        <p>The app and every editor are free. Add AI when you need it.</p>
      </header>
      <DownloadOptions />
      <div className="rising-window" data-reveal>
        <Shot
          name="runtime-window"
          sizes="(max-width: 920px) 94vw, 1100px"
          alt="Runly Runtime with the Fieldwork gallery open."
        />
      </div>
      <section className="setup" aria-labelledby="setup-heading">
        <h2 id="setup-heading" data-reveal>
          Ready in <em>three steps.</em>
        </h2>
        <ol>
          <li data-reveal data-tilt>
            <div className="setup-install" aria-hidden>
              <img src="/brand/runly-tab.svg" width="60" height="60" alt="" />
              <i />
            </div>
            <h3>Install the app</h3>
            <p>Choose the installer for your computer and open it.</p>
          </li>
          <li data-reveal data-tilt>
            <div className="setup-open" aria-hidden>
              {['runtime', 'prism', 'afterburn'].map((name) => (
                <Shot key={name} name={name} sizes="200px" />
              ))}
            </div>
            <h3>Open a project</h3>
            <p>Start something new or bring in a folder. Editing works offline.</p>
          </li>
          <li data-reveal data-tilt>
            <div className="setup-link" aria-hidden>
              {Array.from({ length: 6 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
            <h3>Link your account</h3>
            <p>
              Enter a one-time code from <Link to="/account/devices">Devices</Link> to use AI.
            </p>
          </li>
        </ol>
      </section>
    </section>
  );
}

type Topic = {
  icon: LucideIcon;
  title: string;
  link: string;
  action: string;
  questions: string[][];
};
const topics: Topic[] = [
  {
    icon: Monitor,
    title: 'Desktop & installation',
    link: '/download',
    action: 'See releases',
    questions: [
      [
        'Where do I get the installer?',
        'On Download, choose the installer for your operating system and processor. Check the file against the listed SHA-256 checksum.',
      ],
      ['How do I open an editor?', 'Open a project chat and choose Editor in the top bar.'],
      [
        'How do I preview a project?',
        'Choose Preview. For local apps, review the start command and dependencies before you approve them. Only run projects you trust.',
      ],
    ],
  },
  {
    icon: KeyRound,
    title: 'Account & sign-in',
    link: '/account/settings',
    action: 'Account settings',
    questions: [
      [
        'How do I change my password?',
        'In Settings, open Change password. Enter your current password, then enter your new password twice. Sign in again after the change.',
      ],
      [
        'How do I update my display name?',
        'Go to Settings, edit your display name under Personal information and choose Save changes.',
      ],
    ],
  },
  {
    icon: Wallet,
    title: 'Plans & credits',
    link: '/account/billing',
    action: 'Manage billing',
    questions: planQuestions,
  },
  {
    icon: Laptop2,
    title: 'Linked devices',
    link: '/account/devices',
    action: 'Manage devices',
    questions: [
      [
        'How do I link a computer?',
        'In Devices, choose Generate code. Open Link account in the desktop app and enter the code before it expires. Keep the code private.',
      ],
      [
        'How do I disconnect a device?',
        'Open Devices and find the computer you want to disconnect. Choose Revoke and confirm. You can generate a new code to link it again.',
      ],
    ],
  },
];
export function Support() {
  const [query, setQuery] = useState('');
  const term = query.toLowerCase().trim();
  const results = topics
    .map((topic) => ({
      ...topic,
      questions: topic.questions.filter((pair) =>
        [topic.title, ...pair].join(' ').toLowerCase().includes(term),
      ),
    }))
    .filter((t) => t.questions.length);
  return (
    <section className="help-page">
      <header className="panorama">
        <div className="page-shell">
          <h1>
            <Words text="How can we" quiet="help?" />
          </h1>
          <div role="search" className="help-search">
            <Search size={21} />
            <input
              aria-label="Search help"
              placeholder="Search help"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={19} />
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="page-shell help-list">
        <p className="sr-only" role="status">
          {results.reduce((sum, t) => sum + t.questions.length, 0)} matching questions
        </p>
        {results.length === 0 && (
          <div className="empty-state">
            <CircleHelp />
            <h2>No matching questions</h2>
            <p>Try “billing”, “devices” or “editor”.</p>
            <button className="text-button" onClick={() => setQuery('')}>
              Show all topics
            </button>
          </div>
        )}
        {results.map(({ icon: Icon, title, questions, link, action }) => (
          <section
            className="faq"
            data-reveal
            key={title}
            id={link === '/account/billing' ? 'plans' : undefined}
          >
            <div>
              <Icon size={24} />
              <h2>{title}</h2>
              <Link className="inline-link" to={link}>
                {action} <ArrowUpRight size={16} />
              </Link>
            </div>
            <div>
              {questions.map(([q, a]) => (
                <Question key={q} question={q} answer={a} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
