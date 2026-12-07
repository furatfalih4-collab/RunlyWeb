import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Menu, X, Plus, Send, Code2, FileText, Workflow, Globe2, Sun, Moon } from 'lucide-react';
import { ProductDemo } from './ProductDemo';
import { Mark, ErrorNotice } from '../components';
import { api } from '../api';
import './landing.css';
gsap.registerPlugin(ScrollTrigger);
type Props = {
  signedIn: boolean;
  busy: boolean;
  error: string;
  onStart: (prompt?: string, kind?: 'app' | 'automation') => Promise<void>;
  onLogin: () => void;
};
const examples = [
  {
    label: 'A website',
    prompt:
      'Build a website for my architecture studio. Include our work, a short introduction, and a project inquiry form.',
    detail: 'A place for your work, with source files you can edit and export.',
    kind: 'app',
  },
  {
    label: 'An application',
    prompt:
      'Build a client portal for my design studio. Clients need to review project milestones, leave feedback, and find shared files.',
    detail: 'Start with one useful workflow. Refine the details in the same conversation.',
    kind: 'app',
  },
  {
    label: 'An API',
    prompt:
      'Build a REST API for a small online store. Include product inventory, validated orders, and tests for the main routes.',
    detail: 'Keep the implementation, documentation, and tests together.',
    kind: 'app',
  },
  {
    label: 'An automation',
    prompt:
      'Write a script that reads a weekly sales CSV, checks missing values, and exports revenue by product with a readable summary.',
    detail: 'Turn a recurring task into a script you can inspect and run.',
    kind: 'automation',
  },
] as const;
export function Landing({ busy, error, onStart, onLogin }: Props) {
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const [prompt, setPrompt] = useState(''),
    [menu, setMenu] = useState(false),
    [selected, setSelected] = useState(0),
    [costs, setCosts] = useState<Record<string, number> | null>(null),
    [theme, setTheme] = useState(() => localStorage.getItem('runly-theme') || 'dark'),
    [placeholder, setPlaceholder] = useState(0);
  useEffect(() => {
    api('/public/config')
      .then((c) => setCosts(c.operationCredits))
      .catch(() => {});
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('runly-theme', theme);
  }, [theme]);
  useEffect(() => {
    if (prompt || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const timer = setInterval(() => setPlaceholder((v) => (v + 1) % examples.length), 5000);
    return () => clearInterval(timer);
  }, [prompt]);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      '(prefers-reduced-motion:no-preference)',
      () => {
        const t = gsap.timeline({ defaults: { ease: 'power3.out' } });
        t.from('.marketing-nav', { y: -8, opacity: 0, duration: 0.5 })
          .from('.hero-line span', { yPercent: 105, duration: 0.85, stagger: 0.1 }, '-.2')
          .from(
            '.marketing-hero-description,.marketing-builder',
            { y: 16, opacity: 0, duration: 0.65, stagger: 0.1 },
            '-.5',
          );
        gsap.fromTo(
          '.demo-stage',
          { scale: 0.94, y: 28 },
          {
            scale: 1,
            y: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: '.demo-intro',
              start: 'top 90%',
              end: 'bottom 32%',
              scrub: 0.35,
            },
          },
        );
        gsap.utils.toArray<HTMLElement>('[data-section]').forEach((section) => {
          gsap.from(section.querySelectorAll('[data-reveal]'), {
            y: 24,
            opacity: 0,
            duration: 0.65,
            stagger: 0.08,
            ease: 'power2.out',
            scrollTrigger: { trigger: section, start: 'top 86%', once: true },
          });
        });
      },
      root,
    );
    return () => mm.revert();
  }, []);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (prompt.trim()) void onStart(prompt);
  }
  return (
    <div className="marketing" ref={root}>
      <a className="skip-link" href="#start">
        Skip to the prompt
      </a>
      <header className="marketing-nav marketing-container">
        <Link className="brand" to="/" aria-label="Runly home">
          <Mark />
          <span>Runly</span>
        </Link>
        <nav
          className={menu ? 'marketing-links open' : 'marketing-links'}
          aria-label="Main navigation"
        >
          {[
            ['Product', 'product'],
            ['Solutions', 'solutions'],
            ['Resources', 'resources'],
            ['Pricing', 'pricing'],
          ].map(([label, id]) => (
            <a href={'#' + id} key={id} onClick={() => setMenu(false)}>
              {label}
            </a>
          ))}
          <button
            className="marketing-mobile-login"
            onClick={() => {
              setMenu(false);
              onLogin();
            }}
          >
            Log in
          </button>
        </nav>
        <div>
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
          <button
            className="icon-button marketing-menu"
            aria-label={menu ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <section className="marketing-hero marketing-container">
          <div className="marketing-hero-copy">
            <p className="marketing-caption">The AI workspace for making things.</p>
            <h1>
              <span className="hero-line">
                <span>Room to think.</span>
              </span>
              <span className="hero-line">
                <span>Tools to build.</span>
              </span>
            </h1>
            <p className="marketing-hero-description">
              Turn a conversation into a website, application, or a better way to work. Keep the
              ideas, files, and decisions in one place.
            </p>
            <a className="marketing-quiet-link" href="#product">
              Explore the workspace
            </a>
          </div>
          <div className="marketing-builder" id="start">
            <div className="builder-introduction">
              <Mark />
              <span>Start with what’s on your mind.</span>
            </div>
            <form className="marketing-composer" onSubmit={submit}>
              <textarea
                ref={input}
                aria-label="Describe your idea"
                placeholder={examples[placeholder].prompt}
                value={prompt}
                maxLength={4000}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    if (prompt.trim()) void onStart(prompt);
                  }
                }}
              />
              <div>
                <span>Build with Runly</span>
                <button
                  className="composer-send"
                  aria-label="Send your idea"
                  disabled={!prompt.trim() || busy}
                >
                  {busy ? <span className="loading-stroke" /> : <Send />}
                </button>
              </div>
            </form>
            {error && <ErrorNotice message={error} />}
            <div className="marketing-suggestions">
              {['I have an idea', 'Build a website', 'Surprise me'].map((label, i) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() =>
                    void onStart(
                      i === 0
                        ? 'Help me turn my idea into a clear product brief. Ask me one focused question at a time.'
                        : examples[i === 1 ? 0 : Math.floor(Math.random() * examples.length)]
                            .prompt,
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="marketing-builder-note">
              Sign in to start. Your original idea comes with you.
            </p>
          </div>
        </section>
        <ProductDemo busy={busy} onStart={onStart} />
        <section id="solutions" className="marketing-briefs marketing-container" data-section>
          <header data-reveal>
            <div>
              <p className="marketing-caption">Start somewhere specific.</p>
              <h2>
                A few words can be
                <br />a useful beginning.
              </h2>
            </div>
            <p>Bring your own idea, or use one of these briefs to begin a real project.</p>
          </header>
          <div className="brief-workspace" data-reveal>
            <div className="brief-tabs" role="tablist" aria-label="Project briefs">
              {examples.map((item, i) => (
                <button
                  key={item.label}
                  id={'brief-tab-' + i}
                  role="tab"
                  aria-selected={i === selected}
                  aria-controls="selected-brief"
                  tabIndex={i === selected ? 0 : -1}
                  onClick={() => setSelected(i)}
                  onKeyDown={(e) => {
                    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                      e.preventDefault();
                      const next =
                        e.key === 'Home'
                          ? 0
                          : e.key === 'End'
                            ? examples.length - 1
                            : (selected + (e.key === 'ArrowRight' ? 1 : -1) + examples.length) %
                              examples.length;
                      setSelected(next);
                      document.getElementById('brief-tab-' + next)?.focus();
                    }
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div
              className="selected-brief"
              id="selected-brief"
              role="tabpanel"
              aria-labelledby={'brief-tab-' + selected}
            >
              <p>{examples[selected].prompt}</p>
              <div>
                <span>{examples[selected].detail}</span>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void onStart(examples[selected].prompt, examples[selected].kind)}
                >
                  Use this brief
                </button>
              </div>
            </div>
          </div>
        </section>
        <section className="marketing-capabilities marketing-container" data-section>
          <div data-reveal>
            <h2>
              Less switching.
              <br />
              More making.
            </h2>
            <p>Discuss the idea, build the first version, and prepare what comes next.</p>
          </div>
          <ul data-reveal>
            {[
              [Code2, 'Software and source', 'Websites, applications, APIs, and editable code.'],
              [FileText, 'Writing and analysis', 'Project briefs, documents, and CSV summaries.'],
              [
                Workflow,
                'Tools and workflows',
                'Project search, content drafts, and supported account connections.',
              ],
              [Globe2, 'Creative work', 'Images and short videos, saved with their prompts.'],
            ].map(([Icon, title, body]: any) => (
              <li key={title}>
                <Icon />
                <div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section id="resources" className="marketing-resources marketing-container" data-section>
          <div data-reveal>
            <p className="marketing-caption">Before you begin.</p>
            <h2>Good questions.</h2>
          </div>
          <div className="marketing-faq" data-reveal>
            {[
              {
                q: 'What happens when I send an idea?',
                a: 'Sign in or create an account. Your brief becomes a project, and Runly starts the agent when generation is available and your account has enough credits. Your brief stays saved if the run cannot begin.',
              },
              {
                q: 'Can I work on the files myself?',
                a: 'Yes. You can edit project source files, preview self-contained HTML and Markdown, and export a ZIP of the project. Your conversations and saved files remain available when credits run out.',
              },
              {
                q: 'How does command execution work?',
                a: 'You explicitly allow commands for a build run. They execute in an isolated sandbox, with the actual results shown in the activity timeline. Runly does not run commands on your computer.',
              },
              {
                q: 'Can Runly publish to my social accounts?',
                a: 'Supported account connections use official authorization. You can prepare drafts and explicitly publish or schedule supported posts when the account and permissions allow it. Account availability is shown in Connect.',
              },
            ].map((item) => (
              <details key={item.q}>
                <summary>
                  {item.q}
                  <Plus />
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
        <section id="pricing" className="marketing-pricing marketing-container" data-section>
          <div data-reveal>
            <p className="marketing-caption">Know what a run uses.</p>
            <h2>
              Your workspace.
              <br />A clear cost for each run.
            </h2>
            <p>
              Create projects, keep conversations, and work with your files. Generation uses
              credits, with the cost shown before you send.
            </p>
            <button className="button primary" disabled={busy} onClick={() => void onStart()}>
              Create your workspace
            </button>
          </div>
          <div className="marketing-credit-list" data-reveal>
            {[
              ['chat', 'Conversation', 'One model response'],
              ['agent', 'Build', 'Up to 12 agent steps'],
              ['image', 'Image', 'One generated or edited image'],
              ['video', 'Video', 'One short video'],
            ].map(([id, label, detail]) => (
              <div key={id}>
                <span>
                  {label}
                  <small>{detail}</small>
                </span>
                <strong>
                  {costs ? costs[id] : '—'}
                  <small>credits</small>
                </strong>
              </div>
            ))}
            <p>Subscription options and your credit history are available in the workspace.</p>
          </div>
        </section>
        <section className="marketing-closing marketing-container" data-section>
          <p data-reveal>
            There’s something
            <br />
            you’ve been meaning to make.
          </p>
          <button
            className="button primary"
            data-reveal
            disabled={busy}
            onClick={() => {
              input.current?.focus();
              input.current?.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
                block: 'center',
              });
            }}
          >
            Start with a conversation
          </button>
        </section>
      </main>
      <footer className="marketing-footer marketing-container">
        <Link className="brand" to="/" aria-label="Runly home">
          <Mark />
          <span>Runly</span>
        </Link>
        <p>A place to think. A way to build.</p>
        <nav aria-label="Footer navigation">
          <a href="#product">Product</a>
          <a href="#resources">Resources</a>
          <a href="#pricing">Pricing</a>
          <button onClick={onLogin}>Log in</button>
        </nav>
        <small>© {new Date().getFullYear()} Runly</small>
      </footer>
    </div>
  );
}
