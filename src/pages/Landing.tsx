import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Code2,
  Layers,
  Workflow,
  Globe2,
  Check,
  ChevronDown,
  Menu,
  X,
  Plus,
  Play,
  LoaderCircle,
  FileCode2,
  Image,
  ShieldCheck,
  FolderOpen,
  Terminal,
} from 'lucide-react';
import { Mark } from '../components';
import './landing.css';
import { api } from '../api';
gsap.registerPlugin(ScrollTrigger);
type Props = {
  signedIn: boolean;
  busy: boolean;
  error: string;
  onStart: (prompt?: string, kind?: 'app' | 'automation') => Promise<void>;
  onLogin: () => void;
};
const ideas = [
  'Build a booking website for my architecture studio',
  'Create a client portal for my freelance business',
  'Build an API that tracks orders across my stores',
  'Automate my weekly sales report and write a summary',
];
const examples = [
  {
    id: 'website',
    label: 'Websites',
    icon: Globe2,
    prompt:
      'Build an editorial website for a ceramics studio, with a product collection, a workshop booking form, and an about page.',
  },
  {
    id: 'app',
    label: 'Applications',
    icon: Layers,
    prompt:
      'Build a client portal for a small design studio. Clients can review milestones, leave feedback, and see project files.',
  },
  {
    id: 'api',
    label: 'APIs & backends',
    icon: Code2,
    prompt:
      'Build a REST API for a small online store with products, inventory, order validation, and tests.',
  },
  {
    id: 'automation',
    label: 'Automations',
    icon: Workflow,
    prompt:
      'Create a script that reads a weekly sales CSV, calculates revenue by product, and exports a readable summary with input validation.',
  },
];
export function Landing({ signedIn, busy, error, onStart, onLogin }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [prompt, setPrompt] = useState('');
  const [placeholder, setPlaceholder] = useState(0);
  const [focused, setFocused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [kind, setKind] = useState<'app' | 'automation'>('app');
  const [example, setExample] = useState('website');
  const [saved, setSaved] = useState(false);
  const [costs, setCosts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    api('/public/config')
      .then((config) => setCosts(config.operationCredits))
      .catch(() => {
        /* Usage remains available after sign-in if public configuration cannot load. */
      });
  }, []);
  const selected = examples.find((e) => e.id === example)!;
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      '(prefers-reduced-motion: no-preference)',
      () => {
        const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
        intro
          .from('.landing-nav', { opacity: 0, y: -12, duration: 0.7 })
          .from('.hero-reveal', { opacity: 0, y: 24, duration: 1, stagger: 0.12 }, '-.35')
          .from('.landing-composer', { opacity: 0, y: 28, duration: 1 }, '-.65')
          .from('.hero-suggestions', { opacity: 0, y: 12, duration: 0.7 }, '-.6');
        const drift = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } });
        drift
          .to('.cloud-left', { x: 32, y: -8, duration: 26 }, 0)
          .to('.cloud-right', { x: -24, y: 12, duration: 30 }, 0)
          .to('.sky-light', { xPercent: 6, yPercent: 2, duration: 30 }, 0);
        let heroVisible = true;
        const visibility = () => {
          if (document.hidden || !heroVisible) drift.pause();
          else drift.resume();
        };
        document.addEventListener('visibilitychange', visibility);
        const heroObserver = new IntersectionObserver((entries) => {
          heroVisible = !!entries[0]?.isIntersecting;
          visibility();
        });
        const hero = root.current?.querySelector('.landing-hero');
        if (hero) heroObserver.observe(hero);
        gsap.utils.toArray<HTMLElement>('.landing-section').forEach((section) =>
          gsap.from(section.querySelectorAll('[data-reveal]'), {
            opacity: 0,
            y: 24,
            stagger: 0.1,
            duration: 0.8,
            ease: 'power3.out',
            scrollTrigger: { trigger: section, start: 'top 84%', once: true },
          }),
        );
        const desktop = window.matchMedia('(min-width: 900px)').matches;
        if (desktop)
          gsap.to('.hero-atmosphere', {
            y: 64,
            ease: 'none',
            scrollTrigger: {
              trigger: '.landing-hero',
              start: 'top top',
              end: 'bottom top',
              scrub: 1.5,
            },
          });
        return () => {
          document.removeEventListener('visibilitychange', visibility);
          heroObserver.disconnect();
        };
      },
      root,
    );
    return () => mm.revert();
  }, []);
  useEffect(() => {
    if (focused || prompt || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setPlaceholder((index) => (index + 1) % ideas.length), 5000);
    return () => clearInterval(timer);
  }, [focused, prompt]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  function focusComposer() {
    document.getElementById('build')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
      block: 'center',
    });
    input.current?.focus({ preventScroll: true });
  }
  function composerFocus(active: boolean) {
    setFocused(active);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && composer.current)
      gsap.to(composer.current, {
        y: active ? -3 : 0,
        duration: 0.3,
        ease: 'power3.out',
        overwrite: true,
      });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (prompt.trim() && !busy) void onStart(prompt, kind);
  }
  const links = [
    { label: 'Product', id: 'product' },
    { label: 'Solutions', id: 'solutions' },
    { label: 'Resources', id: 'resources' },
    { label: 'Pricing', id: 'pricing' },
  ];
  return (
    <div className="landing" ref={root}>
      <a className="landing-skip" href="#build">
        Skip to the builder
      </a>
      <section className="landing-hero" aria-labelledby="landing-heading">
        <div className="hero-atmosphere" aria-hidden="true">
          <div className="sky-light" />
          <img
            className="sky-cloud cloud-left"
            src="/landing/cloud-bank.svg"
            alt=""
            width="1400"
            height="680"
            fetchPriority="high"
          />
          <img
            className="sky-cloud cloud-right"
            src="/landing/cloud-bank.svg"
            alt=""
            width="1400"
            height="680"
          />
          <div className="sky-horizon" />
        </div>
        <header className="landing-nav landing-container">
          <Link className="landing-brand" to="/" aria-label="Runly home">
            <Mark />
            <span>Runly</span>
          </Link>
          <nav
            id="landing-navigation"
            aria-label="Main navigation"
            className={menu ? 'landing-links is-open' : 'landing-links'}
          >
            {links.map((link) => (
              <a key={link.id} href={'#' + link.id} onClick={() => setMenu(false)}>
                {link.label}
              </a>
            ))}
            <button
              className="mobile-nav-login"
              onClick={() => {
                setMenu(false);
                if (signedIn) void onStart();
                else onLogin();
              }}
            >
              {signedIn ? 'Open workspace' : 'Log in'}
            </button>
          </nav>
          <div className="landing-nav-actions">
            <button className="landing-login" onClick={signedIn ? () => void onStart() : onLogin}>
              {signedIn ? 'Workspace' : 'Log in'}
            </button>
            <button
              className="landing-button nav-start"
              disabled={busy}
              onClick={() => void onStart(prompt, kind)}
            >
              Get started
            </button>
            <button
              className="landing-menu"
              aria-label={menu ? 'Close menu' : 'Open menu'}
              aria-expanded={menu}
              aria-controls="landing-navigation"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <main className="hero-content landing-container">
          <p className="hero-kicker hero-reveal">A little conversation. A whole new beginning.</p>
          <h1 id="landing-heading">
            <span className="hero-reveal">Build the software.</span>
            <span className="hero-reveal">Start the business.</span>
          </h1>
          <p className="hero-description hero-reveal">
            Your idea, made into websites, apps, APIs, and automations.
            <br className="desktop-break" /> Tell Runly what you have in mind. Build it from there.
          </p>
          <form
            className={'landing-composer' + (focused ? ' is-focused' : '')}
            ref={composer}
            id="build"
            onSubmit={submit}
            aria-label="Build with Runly"
          >
            <label htmlFor="landing-prompt" className="sr-only">
              What would you like to build?
            </label>
            <div className="landing-prompt-wrap">
              <textarea
                id="landing-prompt"
                ref={input}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onFocus={() => composerFocus(true)}
                onBlur={() => composerFocus(false)}
                maxLength={4000}
                placeholder={ideas[placeholder]}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault();
                    if (prompt.trim()) void onStart(prompt, kind);
                  }
                }}
              />
              <div className="prompt-caret" aria-hidden="true" />
            </div>
            <div className="landing-composer-bottom">
              <div className="builder-mode">
                <Code2 />
                <span>Build</span>
                <span className="mode-divider" />
                <label>
                  <span className="sr-only">Project type</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as 'app' | 'automation')}
                  >
                    <option value="app">Software</option>
                    <option value="automation">Automation</option>
                  </select>
                  <ChevronDown aria-hidden="true" />
                </label>
              </div>
              <button className="landing-send" type="submit" disabled={!prompt.trim() || busy}>
                {busy ? <LoaderCircle className="spin" /> : <Play fill="currentColor" />}
                <span>{busy ? 'Opening your project' : 'Build with Runly'}</span>
              </button>
            </div>
          </form>
          {error && (
            <p className="landing-error" role="alert">
              {error} Your brief is still here. Please try again.
            </p>
          )}
          <div className="hero-suggestions">
            <span>A place to start</span>
            <div>
              <button
                disabled={busy}
                onClick={() =>
                  void onStart(
                    'I have a business idea. Help me define the core user problem, choose a useful first version, and create a product brief before writing code.',
                  )
                }
              >
                <Plus />I have an idea
              </button>
              <button disabled={busy} onClick={() => void onStart(examples[0].prompt)}>
                <Globe2 />
                Build me a website
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void onStart(examples[Math.floor(Math.random() * examples.length)].prompt)
                }
              >
                <Layers />
                Surprise me
              </button>
            </div>
          </div>
          <div className="hero-footnote">
            <span>Your words become a working project</span>
            <span>Code you can edit. Files you can keep.</span>
          </div>
        </main>
      </section>
      <section
        id="product"
        className="landing-section product-section landing-container"
        aria-labelledby="product-heading"
      >
        <div className="product-intro" data-reveal>
          <div>
            <p className="landing-eyebrow">From a conversation to a creation</p>
            <h2 id="product-heading">
              More than a reply.
              <br />
              Something you can build on.
            </h2>
          </div>
          <p>
            Go from describing it to working on it. Your conversation, source files, and creative
            assets stay together as the idea grows.
          </p>
        </div>
        <div className="product-window" data-reveal>
          <div className="product-window-bar">
            <div className="window-brand">
              <Mark />
              Runly <span>/</span> {selected.label}
            </div>
            <span className="example-label">Example project</span>
            <Link to="/workspace" className="window-open">
              Open workspace
            </Link>
          </div>
          <div className="product-window-body">
            <aside className="product-context">
              <span className="context-heading">Start with the idea</span>
              <p className="sample-prompt">{selected.prompt}</p>
              <div className="sample-deliverable">
                <FileCode2 />
                <div>
                  <strong>
                    {example === 'api'
                      ? 'routes/orders.ts'
                      : example === 'automation'
                        ? 'sales-summary.mjs'
                        : example === 'app'
                          ? 'src/portal.tsx'
                          : 'index.html'}
                  </strong>
                  <span>Source you can inspect and edit</span>
                </div>
              </div>
              <button
                className="landing-button secondary"
                disabled={busy}
                onClick={() =>
                  void onStart(selected.prompt, example === 'automation' ? 'automation' : 'app')
                }
              >
                Build a project like this
              </button>
            </aside>
            <div className="product-output">
              <div className="product-output-tabs" role="tablist" aria-label="Project examples">
                {examples.map((item) => (
                  <button
                    key={item.id}
                    role="tab"
                    tabIndex={example === item.id ? 0 : -1}
                    aria-selected={example === item.id}
                    aria-controls="example-output"
                    id={'example-tab-' + item.id}
                    onClick={() => {
                      setExample(item.id);
                      setSaved(false);
                    }}
                    onKeyDown={(event) => {
                      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                      event.preventDefault();
                      const current = examples.findIndex((entry) => entry.id === example);
                      const next =
                        event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? examples.length - 1
                            : (current + (event.key === 'ArrowRight' ? 1 : -1) + examples.length) %
                              examples.length;
                      setExample(examples[next].id);
                      setSaved(false);
                      document.getElementById('example-tab-' + examples[next].id)?.focus();
                    }}
                  >
                    <item.icon />
                    {item.label}
                  </button>
                ))}
              </div>
              <div
                id="example-output"
                role="tabpanel"
                aria-labelledby={'example-tab-' + example}
                className={'example-output example-' + example}
              >
                {example === 'website' ? (
                  <div className="ceramics-preview">
                    <div className="ceramics-nav">
                      <strong>sunday.</strong>
                      <span>Objects for everyday rituals</span>
                    </div>
                    <div className="ceramics-content">
                      <div>
                        <span>Made slowly. Kept for years.</span>
                        <h3>
                          A pause
                          <br />
                          you can hold.
                        </h3>
                        <button onClick={() => setSaved(!saved)}>
                          {saved ? (
                            <>
                              <Check />
                              Saved to your collection
                            </>
                          ) : (
                            'Save to your collection'
                          )}
                        </button>
                      </div>
                      <div
                        className="ceramic-scene"
                        aria-label="Illustration of a blue handmade ceramic cup"
                      >
                        <div className="cup-shadow" />
                        <div className="ceramic-handle" />
                        <div className="ceramic-cup">
                          <div className="cup-rim" />
                        </div>
                        <div className="cup-caption">
                          The morning cup
                          <br />
                          <span>Stoneware · Sea blue</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : example === 'api' ? (
                  <div className="code-example">
                    <div>
                      <span className="http-method">POST</span>
                      <code>/api/orders</code>
                    </div>
                    <pre>
                      <code>{`// Validate an order before saving it\nconst order = orderSchema.parse(request.body);\n\nawait database.transaction(async (tx) => {\n  await reserveInventory(tx, order.items);\n  return tx.orders.create(order);\n});`}</code>
                    </pre>
                    <div className="example-note">
                      <ShieldCheck />
                      Validation, persistent data, and tests in your brief
                    </div>
                  </div>
                ) : example === 'automation' ? (
                  <div className="code-example">
                    <div>
                      <Terminal />
                      <code>sales-summary.mjs</code>
                    </div>
                    <pre>
                      <code>{`$ node sales-summary.mjs weekly-sales.csv\n\nReading columns: product, quantity, price\nChecking for missing or invalid values\nGrouping sales by product\n\nOutput files\n  reports/product-sales.csv\n  reports/weekly-summary.md`}</code>
                    </pre>
                    <div className="example-note">
                      <FolderOpen />
                      Editable scripts and readable output
                    </div>
                  </div>
                ) : (
                  <div className="portal-preview">
                    <div>
                      <strong>North Studio</strong>
                      <span>Client workspace</span>
                    </div>
                    <p>Website redesign</p>
                    <h3>Everything in its place.</h3>
                    <div className="portal-row">
                      <span>Discovery & direction</span>
                      <span>
                        <Check />
                        Reviewed
                      </span>
                    </div>
                    <div className="portal-row">
                      <span>First design review</span>
                      <button onClick={() => setSaved(!saved)}>
                        {saved ? 'Review opened' : 'Open review'}
                      </button>
                    </div>
                    {saved && (
                      <p className="portal-feedback" role="status">
                        Example feedback: keep the editorial direction and simplify the navigation.
                      </p>
                    )}
                    <div className="portal-files">
                      <FileCode2 />
                      Project brief <span>Shared document</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="product-benefits" data-reveal>
          <span>
            <FileCode2 />
            Keep the source
          </span>
          <span>
            <Image />
            Create the supporting assets
          </span>
          <span>
            <Workflow />
            Iterate in the same workspace
          </span>
        </div>
      </section>
      <section
        id="solutions"
        className="landing-section solutions-section landing-container"
        aria-labelledby="solutions-heading"
      >
        <div className="solutions-heading" data-reveal>
          <p className="landing-eyebrow">Start where you are</p>
          <h2 id="solutions-heading">
            One idea.
            <br />A lot of possibilities.
          </h2>
          <p>
            The first version doesn’t need every feature.
            <br />
            It needs somewhere to begin.
          </p>
        </div>
        <div className="solution-list" data-reveal>
          {[
            {
              title: 'A business ready for its first customers',
              description: 'A storefront, a booking page, or a home for your work.',
              icon: Globe2,
              prompt: examples[0].prompt,
            },
            {
              title: 'An app built around your workflow',
              description: 'Client portals, project trackers, and the tools your team needs.',
              icon: Layers,
              prompt: examples[1].prompt,
            },
            {
              title: 'The work behind the scenes',
              description: 'APIs, data processing, and scripts for the repetitive parts.',
              icon: Workflow,
              prompt: examples[3].prompt,
            },
          ].map((item, index) => (
            <button
              key={item.title}
              disabled={busy}
              onClick={() => void onStart(item.prompt, index === 2 ? 'automation' : 'app')}
            >
              <item.icon />
              <div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
              <span className="solution-action">Start building</span>
            </button>
          ))}
        </div>
      </section>
      <section
        id="resources"
        className="landing-section resources-section landing-container"
        aria-labelledby="resources-heading"
      >
        <div data-reveal>
          <p className="landing-eyebrow">A few things worth knowing</p>
          <h2 id="resources-heading">
            The idea is yours.
            <br />
            So is the work.
          </h2>
        </div>
        <div className="landing-faq" data-reveal>
          {[
            {
              q: 'What happens after I send my idea?',
              a: 'Sign in or create an account, and your original brief becomes a project. Runly starts the coding agent when a text provider and credits are available. If a connection needs setup, your brief stays saved and the workspace explains the next step.',
            },
            {
              q: 'Can I change the code myself?',
              a: 'Yes. Projects have editable source files, HTML and Markdown previews, and ZIP export. You can ask Runly to revise the work or make changes directly in the file editor.',
            },
            {
              q: 'What can Runly create beyond a website?',
              a: 'You can work on applications, APIs, scripts, automations, and documents. The creative studio also supports image generation, prompt-based image edits, and short videos through configured providers.',
            },
            {
              q: 'Does Runly run commands on my computer?',
              a: 'The coding agent can run commands in an isolated sandbox when you explicitly enable execution for a run. It does not receive your platform API keys. You can also use projects and edit files without enabling command execution.',
            },
          ].map((item) => (
            <details key={item.q}>
              <summary>
                {item.q}
                <Plus aria-hidden="true" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>
      <section
        id="pricing"
        className="landing-section pricing-section landing-container"
        aria-labelledby="pricing-heading"
      >
        <div data-reveal>
          <p className="landing-eyebrow">Begin with a project</p>
          <h2 id="pricing-heading">Make the first move.</h2>
          <p>
            Create your workspace, shape the brief, and keep your files together. Generation uses
            credits, with the cost shown before each run.
          </p>
          <button className="landing-button" disabled={busy} onClick={() => void onStart()}>
            Get started with Runly
          </button>
        </div>
        <div className="landing-credit-note" data-reveal>
          <span>Know before you run</span>
          <dl>
            <div>
              <dt>Discuss an idea</dt>
              <dd>{costs ? `${costs.chat} credits` : 'Shown in workspace'}</dd>
            </div>
            <div>
              <dt>Run the coding agent</dt>
              <dd>{costs ? `${costs.agent} credits` : 'Shown in workspace'}</dd>
            </div>
            <div>
              <dt>Generate an image</dt>
              <dd>{costs ? `${costs.image} credits` : 'Shown in workspace'}</dd>
            </div>
            <div>
              <dt>Create a 5-second video</dt>
              <dd>{costs ? `${costs.video} credits` : 'Shown in workspace'}</dd>
            </div>
          </dl>
          <p>
            Plans, available credits, and billing are shown in your workspace. Provider connections
            are required for generation.
          </p>
          <button onClick={() => void onStart()}>Open your workspace</button>
        </div>
      </section>
      <footer className="landing-footer landing-container">
        <Link className="landing-brand" to="/" aria-label="Runly home">
          <Mark />
          <span>Runly</span>
        </Link>
        <p>A place for what comes next.</p>
        <div>
          <a href="#product">Product</a>
          <a href="#resources">How it works</a>
          <button onClick={focusComposer}>Start with an idea</button>
        </div>
      </footer>
    </div>
  );
}
