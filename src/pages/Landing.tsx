import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { gsap } from 'gsap';
import { ArrowUp, Globe2, LayoutTemplate, Moon, Sun, Workflow } from 'lucide-react';
import { Prompt } from '../Composer';
import { Mark, ErrorNotice } from '../components';
import { api } from '../api';
import './landing.css';

type Props = {
  busy: boolean;
  error: string;
  onStart: (prompt?: string, kind?: 'app' | 'automation') => Promise<void>;
  onLogin: () => void;
};
const pages = [
  ['Product', '/product'],
  ['Resources', '/resources'],
  ['Pricing', '/pricing'],
] as const;
const examples = [
  {
    label: 'Build a website',
    placeholder: 'Build a website for my studio…',
    icon: Globe2,
    prompt: 'Build a website for my architecture studio with a portfolio and an inquiry form.',
    kind: 'app',
  },
  {
    label: 'Make an app',
    placeholder: 'Make a client portal for my projects…',
    icon: LayoutTemplate,
    prompt:
      'Build a client portal for my design studio so clients can review milestones, leave feedback, and find shared files.',
    kind: 'app',
  },
  {
    label: 'Automate a task',
    placeholder: 'Turn a weekly CSV into a sales report…',
    icon: Workflow,
    prompt:
      'Write a script that validates my weekly sales CSV and exports a summary of revenue by product.',
    kind: 'automation',
  },
] as const;
const questions = [
  [
    'What happens when I send a prompt?',
    'Runly keeps your prompt while you sign in or create an account. Your prompt opens in a conversation, and the build starts if generation is available and your account has enough credits.',
  ],
  [
    'Can I edit my generated files?',
    'Yes. Open Files in the conversation to edit the source. You can preview HTML and Markdown or export the files as a ZIP.',
  ],
  [
    'Where do build commands run?',
    'When you enable command execution for a build, commands run in an isolated sandbox. You can see their results in the activity timeline.',
  ],
  [
    'Can Runly publish to my social accounts?',
    'Connect shows which accounts are supported. You can prepare drafts, then publish or schedule supported posts with the permissions you grant.',
  ],
];

function PublicLinks({ label, className }: { label: string; className: string }) {
  return (
    <nav aria-label={label} className={className}>
      {pages.map(([name, path]) => (
        <NavLink key={path} to={path}>
          {name}
        </NavLink>
      ))}
    </nav>
  );
}

export function Landing({ busy, error, onStart, onLogin }: Props) {
  const { pathname } = useLocation();
  const root = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('runly-theme') || 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('runly-theme', theme);
  }, [theme]);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    const motion = gsap.matchMedia();
    motion.add(
      '(prefers-reduced-motion:no-preference)',
      () => {
        gsap.from('[data-landing-enter]', {
          y: 8,
          opacity: 0,
          duration: 0.38,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        });
      },
      root,
    );
    return () => motion.revert();
  }, [pathname]);

  return (
    <div className="marketing" ref={root}>
      <a className="skip-link" href={pathname === '/' ? '#start' : '#public-content'}>
        {pathname === '/' ? 'Skip to the prompt' : 'Skip to content'}
      </a>
      <header className="marketing-nav marketing-container">
        <Link className="brand" to="/" aria-label="Runly home">
          <Mark />
          <span>Runly</span>
        </Link>
        <PublicLinks label="Main navigation" className="marketing-links" />
        <div className="marketing-actions">
          <button
            className="icon-button marketing-theme"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>
          <button className="marketing-login" onClick={onLogin}>
            Log in
          </button>
          <button className="button primary" disabled={busy} onClick={() => void onStart()}>
            Get started
          </button>
        </div>
      </header>

      {pathname === '/' ? (
        <LandingHero busy={busy} error={error} onStart={onStart} />
      ) : (
        <InfoPage key={pathname} pathname={pathname} />
      )}

      <footer className="marketing-footer marketing-container">
        <small>© {new Date().getFullYear()} Runly</small>
        <PublicLinks label="Site information" className="marketing-footer-links" />
      </footer>
    </div>
  );
}

function LandingHero({ busy, error, onStart }: Pick<Props, 'busy' | 'error' | 'onStart'>) {
  const [prompt, setPrompt] = useState('');
  const [focused, setFocused] = useState(false);
  const [placeholder, setPlaceholder] = useState(0);
  useEffect(() => {
    if (prompt || focused || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const timer = window.setInterval(() => setPlaceholder((v) => (v + 1) % examples.length), 5000);
    return () => window.clearInterval(timer);
  }, [prompt, focused]);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (prompt.trim() && !busy) void onStart(prompt);
  }
  return (
    <main className="marketing-hero">
      <div className="marketing-hero-content">
        <div className="marketing-hero-copy" data-landing-enter>
          <h1>Build from a conversation</h1>
          <p>Describe a website, app, API, or workflow. Runly helps you build the first version.</p>
        </div>
        <div className="marketing-builder" data-landing-enter>
          <form className="marketing-composer" onSubmit={submit}>
            <Prompt
              id="start"
              aria-label="Describe your idea"
              aria-describedby="start-note"
              placeholder={
                focused ? 'Describe what you want to build…' : examples[placeholder].placeholder
              }
              value={prompt}
              maxLength={4000}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div className="marketing-composer-tools">
              <span>
                <Mark /> Build
              </span>
              <button
                className="composer-send"
                type="submit"
                aria-label="Send your idea"
                disabled={!prompt.trim() || busy}
              >
                {busy ? <span className="loading-stroke" /> : <ArrowUp />}
              </button>
            </div>
          </form>
          {error && <ErrorNotice message={error} />}
          <div className="marketing-suggestions" aria-label="Starter prompts" role="group">
            {examples.map(({ label, prompt, icon: Icon, kind }) => (
              <button key={label} disabled={busy} onClick={() => void onStart(prompt, kind)}>
                <Icon aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <p id="start-note">Your prompt comes with you when you sign in.</p>
        </div>
      </div>
    </main>
  );
}

function InfoPage({ pathname }: { pathname: string }) {
  const title = pages.find(([, path]) => path === pathname)?.[0];
  return (
    <main className="marketing-info" id="public-content">
      <header data-landing-enter>
        <h1>{title}</h1>
        <p>
          {pathname === '/product'
            ? 'Start with a brief and keep the conversation, source files, and subsequent revisions together.'
            : pathname === '/pricing'
              ? 'Runly shows the credit cost before you start a run.'
              : 'What to expect when you start building with Runly.'}
        </p>
      </header>
      <div className="marketing-info-body" data-landing-enter>
        {pathname === '/product' && (
          <ul className="marketing-feature-list">
            <li>
              <strong>Build software</strong>
              <p>Create websites, applications, and APIs with editable source files.</p>
            </li>
            <li>
              <strong>Work through an idea</strong>
              <p>Draft briefs, review documents, and turn spreadsheets into readable summaries.</p>
            </li>
            <li>
              <strong>Organize the work</strong>
              <p>Keep related chats, instructions, and reference files together in a project.</p>
            </li>
            <li>
              <strong>Prepare content</strong>
              <p>
                Generate and save images and short videos where available, or prepare drafts for
                connected accounts.
              </p>
            </li>
          </ul>
        )}
        {pathname === '/resources' && (
          <div className="marketing-faq">
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        )}
        {pathname === '/pricing' && <CreditRates />}
        <Link className="button primary" to="/">
          Try Runly
        </Link>
      </div>
    </main>
  );
}

function CreditRates() {
  const [costs, setCosts] = useState<Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    api('/public/config')
      .then((c) => {
        if (current) setCosts(c.operationCredits);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, []);
  return (
    <>
      {failed ? (
        <ErrorNotice message="Credit rates are unavailable. You can check the cost before sending a prompt in the workspace." />
      ) : costs ? (
        <dl className="marketing-credit-list">
          {[
            ['chat', 'Conversation'],
            ['agent', 'Build'],
            ['image', 'Image'],
            ['video', 'Video'],
          ].map(([id, label]) => (
            <div key={id}>
              <dt>{label}</dt>
              <dd>{costs[id]} credits</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role="status">Loading credit rates…</p>
      )}
      <p>See subscriptions and credit history in Usage &amp; billing after you sign in.</p>
    </>
  );
}
