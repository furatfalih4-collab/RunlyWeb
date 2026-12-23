import {
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  KeyRound,
  Laptop2,
  Monitor,
  Menu,
  Plus,
  Search,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import { Editors, Freely, Hero, Models } from './showcase';
import { DownloadOptions, usePlans } from './catalog';
import { useSession } from './session';
import { Sky, useReveal } from './sky';
import { PlanCard, Wordmark, Words } from './ui';

function LandingHeader({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(scrollY > 16);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return (
    <header
      className="landing-header"
      data-scrolled={scrolled || open}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="nav-shell">
        <Wordmark />
        <button
          type="button"
          className="icon-btn menu-toggle"
          ref={toggle}
          aria-controls="product-nav"
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav
          id="product-nav"
          className={open ? 'public-nav menu-open' : 'public-nav'}
          aria-label="Main navigation"
          onClick={() => setOpen(false)}
        >
          <NavLink to="/product">Product</NavLink>
          <NavLink to="/software">Software</NavLink>
          <NavLink to="/pricing">Pricing</NavLink>
          <NavLink to="/download">Download</NavLink>
          <NavLink to="/support">Support</NavLink>
        </nav>
        <div className="nav-actions">
          <Link className="login-link" to={signedIn ? '/account' : '/login'}>
            {signedIn ? 'Account' : 'Sign in'}
          </Link>
          <Link className="btn btn-primary" to={signedIn ? '/account/billing' : '/register'}>
            {signedIn ? 'Manage plan' : 'Create account'} <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </header>
  );
}
export function PublicLayout() {
  const home = Boolean(useMatch('/'));
  const { credential } = useSession();
  const content = useRef<HTMLElement>(null);
  useReveal(content, useLocation().pathname);
  return (
    <div className={home ? 'public-wrap landing' : 'public-wrap'}>
      <Sky />
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <LandingHeader signedIn={Boolean(credential)} />
      <main id="main-content" ref={content}>
        <Outlet />
      </main>
      <footer className="public-footer">
        <nav aria-label="Resources">
          <Link to="/announcement">Announcement</Link>
          <Link to="/#freely">Freely</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/account/billing">Manage billing</Link>
          <Link to="/support">Help center</Link>
        </nav>
        <small>© Runly</small>
      </footer>
    </div>
  );
}
export function Home() {
  return (
    <>
      <Hero />
      <Models />
      <Editors />
      <Freely />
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
      <img
        data-reveal
        className="release-preview"
        src="/studios/runtime-chat-window.webp"
        width="1600"
        height="1000"
        alt="Runly for Windows with a live project preview beside the chat"
      />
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
    'Each $1 of AI usage equals 1,000,000 credits. Credits work with all models. Chips work with basic models.',
  ],
  [
    'How do I change or cancel my plan?',
    'Go to Plans & billing in your account. Choose a new plan or open the billing portal to cancel.',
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
export function Pricing() {
  const { catalog } = usePlans();
  const { account } = useSession();
  return (
    <section className="price-page">
      <header className="panorama">
        <div className="page-shell">
          <h1>
            <Words text="Make room for" quiet="your ideas." />
          </h1>
        </div>
      </header>
      <div className="page-shell">
        <div className="plans-grid">
          {catalog.map((plan) => (
            <PlanCard key={plan.id} plan={plan} current={plan.id === account?.plan_id} />
          ))}
        </div>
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
      </header>
      <DownloadOptions />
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
