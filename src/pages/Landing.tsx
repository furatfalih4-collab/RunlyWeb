import { useState, useRef } from 'react';
import { SearchField } from '../design/SearchField';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  CalendarDays,
  Files,
  FolderOpen,
  Monitor,
  Smartphone,
  Code2,
  MessagesSquare,
  Image,
  Workflow,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Invitation, Signature } from './Invitation';
import type { Guide } from './WaitlistSky';
import './discovery.css';

export type Launch = {
  start: (prompt: string, kind?: 'app' | 'automation') => Promise<void>;
  busy: boolean;
  error: string;
};
const steps = [
  [
    'Describe the job',
    'Build a workshop calendar for a pottery studio. Show the next three classes, materials and open seats.',
    'Give Runly the audience and the one thing they should be able to do.',
  ],
  [
    'Refine the first draft',
    'Add a date picker and show the number of available places next to each time.',
    'Ask for one change at a time in the same conversation.',
  ],
  [
    'Check the phone layout',
    'Stack classes in a single column on phones and keep the time visible.',
    'Switch the preview width and check the same page at a smaller size.',
  ],
  [
    'Take the files with you',
    'Keep the schedule and styling in a single HTML file that I can download.',
    'Review the source, then export the files from your conversation.',
  ],
];
const guides = [
  [
    'Create your account',
    'Use the email or social sign-in you used for the waitlist. If Runly asks you to verify your email, open the confirmation link first. Once approved, sign in with that same account.',
  ],
  [
    'Start a conversation',
    'Auto chooses Chat, Build, Image or Video from the wording of your request. Choose a mode yourself if you already know which output you want.',
    'For a first draft, try “Build a class schedule with a date picker.” To talk it through first, choose Chat and ask which details a student needs before booking.',
    'Enter sends your message. Shift and Enter add a line.',
  ],
  [
    'Choose a profile picture',
    'Open Settings from your account menu and choose one of the illustrations under Profile picture. Select Save profile. Your picture follows your account from the waitlist to the workspace.',
    'If your name is private on the waitlist, other members see your alias and a private avatar. You can still see your own picture in your account.',
  ],
  [
    'Organize a project',
    'Choose New project in the sidebar, give the folder a name and add instructions. Expand the folder and press + for an independent chat. On a phone, open Projects in the bottom bar.',
  ],
  [
    'Share context',
    'Open the project menu and select Knowledge. Upload a text file with product details or writing guidelines. Chats in this project share that material while keeping separate histories.',
  ],
  [
    'Check a build',
    'Open Preview to inspect your page. Switch between desktop and phone sizes. Open Files to find a generated document or Code to check its source.',
  ],
  [
    'Track a run',
    'Open the run history in your conversation. Check individual steps before trying a failed operation again. Stopping a run leaves the conversation in place.',
  ],
  [
    'Enable a plugin',
    'Open Plugins and read the permission on the tool’s card before enabling it. Open the plus menu in a conversation to choose which enabled tools Runly can use there.',
  ],
  [
    'Schedule a post',
    'In Automations, choose New content draft. Save it, connect a social account in Connectors, then choose Edit draft. Pick the account and time and select Schedule post to approve publishing. A draft without a schedule stays unpublished.',
  ],
];
export function Documentation() {
  const [term, search] = useState('');
  const [params, setParams] = useSearchParams();
  const topicId = (title: string) => title.toLowerCase().replaceAll(' ', '-');
  const current = guides.find((g) => topicId(g[0]) === params.get('topic')) ?? guides[0];
  const found = guides.filter((parts) =>
    parts.join(' ').toLowerCase().includes(term.toLowerCase()),
  );
  const active = found.includes(current) ? current : found[0];
  return (
    <div className="guide-reader">
      <SearchField
        label="Search documentation"
        placeholder="Search accounts, projects, previews…"
        value={term}
        onChange={search}
      />
      <nav aria-label="Documentation topics">
        {found.map((g) => (
          <button
            key={g[0]}
            aria-pressed={g === active}
            onClick={() => setParams({ topic: topicId(g[0]) })}
          >
            {g[0]}
          </button>
        ))}
      </nav>
      {active ? (
        <article key={active[0]} className="guide-article">
          <h2>{active[0]}</h2>
          {active.slice(1).map((text) => (
            <p key={text}>{text}</p>
          ))}
          <Link to="/help">Get help with this topic →</Link>
        </article>
      ) : (
        <p>No guides match this search.</p>
      )}
    </div>
  );
}
const classes = ['Wheel throwing', 'Hand building', 'Glazing'];
const tools = [
  MessagesSquare,
  FolderOpen,
  Files,
  CalendarDays,
  Image,
  Monitor,
  Smartphone,
  Code2,
  Workflow,
  ShieldCheck,
  Search,
];
const features = [
  [
    'Conversations',
    'Keep the brief in one project and use separate chats to explore different versions.',
    [0, 1, 2, 10],
  ],
  [
    'Files and previews',
    'Open the source, compare mobile and desktop layouts, and export your work.',
    [2, 4, 5, 6, 7],
  ],
  [
    'Connected accounts',
    'Check which accounts are connected before you prepare a post or plan a schedule.',
    [3, 8, 9],
  ],
];
export function Landing({
  launch,
  gated,
  paused,
  show,
}: {
  launch: Launch;
  gated: boolean;
  paused: boolean;
  show: (panel: Guide) => void;
}) {
  const [prompt, set] = useState(''),
    [stage, step] = useState(0),
    [feature, pick] = useState(0),
    [slot, choose] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  function fill(value: string) {
    set(value);
    field.current?.focus({ preventScroll: true });
    field.current?.scrollIntoView({
      block: 'center',
      behavior:
        paused || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  const samples = [
    'Build a booking page for a pottery studio with a calendar and a waitlist for sold-out classes.',
    'Create an order tracker for a bakery. Group orders by pickup date and highlight allergy notes.',
    'Make a searchable library of recipes I can filter by ingredients.',
  ];
  return (
    <>
      <section className="invitation discover-hero">
        <div className="invite-copy">
          <h1 aria-label="What will you build with Runly?">
            What will you build{' '}
            <span className="with-name">
              with <Signature paused={paused} />
            </span>
          </h1>
          <p>
            {gated
              ? 'Describe your idea. Sign in to save it for the private beta.'
              : 'Describe a website or app. Build it with Runly in one conversation.'}
          </p>
          <form
            className="sky-prompt"
            onSubmit={(e) => {
              e.preventDefault();
              if (prompt.trim() && !launch.busy) void launch.start(prompt);
            }}
          >
            <textarea
              ref={field}
              aria-label="Describe your idea"
              placeholder="Build a site for my studio with…"
              maxLength={4000}
              value={prompt}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button aria-label="Start building" disabled={!prompt.trim() || launch.busy}>
              {launch.busy ? <span className="loading-stroke" /> : <ArrowUp />}
            </button>
          </form>
          {launch.error && <p role="alert">{launch.error}</p>}
          <div className="briefs">
            {['Booking site', 'Order tracker', 'Recipe finder'].map((s, i) => (
              <button key={s} onClick={() => fill(samples[i])}>
                {s}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="explainer">
        {gated && <Invitation tour={() => show('How it works')} />}
        <section className="walk" aria-labelledby="walk-title">
          <div className="story">
            {' '}
            <div className="example-stage">
              <aside>
                <small>Example brief</small>
                <p key={stage}>{steps[stage][1]}</p>
                <button
                  onClick={() =>
                    fill(
                      steps
                        .slice(0, stage + 1)
                        .map((s) => s[1])
                        .join(' '),
                    )
                  }
                >
                  Use this brief
                </button>
              </aside>
              <article className={'pottery stage-' + stage} key={stage}>
                {stage === 3 ? (
                  <pre>
                    {'<main>\n  <h1>Clay Studio</h1>\n' +
                      classes.map((c) => '  <section>' + c + '</section>').join('\n') +
                      '\n</main>'}
                  </pre>
                ) : (
                  <>
                    <small>CLAY STUDIO</small>
                    <strong>At the wheel</strong>
                    {stage > 0 && (
                      <div>
                        {['Sat 12', 'Sun 13'].map((d, i) => (
                          <button key={d} aria-pressed={slot === i} onClick={() => choose(i)}>
                            {d}
                          </button>
                        ))}
                      </div>
                    )}
                    {classes.map((c, i) => (
                      <div key={c}>
                        {c}
                        <small>
                          {10 + 2 * i + (stage ? slot : 0)}:00 · {stage ? 5 - i - slot : 5 - i}{' '}
                          places
                        </small>
                      </div>
                    ))}
                  </>
                )}
              </article>
            </div>
            <h2 id="walk-title">From a brief to a booking page.</h2>
            <nav aria-label="Example build">
              {steps.map(([label, , description], i) => (
                <button key={label} onClick={() => step(i)} aria-pressed={i === stage}>
                  {label}
                  <small>{description}</small>
                </button>
              ))}
            </nav>
          </div>
        </section>
        <section className="capabilities">
          <div>
            <h2>Inside your workspace</h2>
            {features.map(([label, description], i) => (
              <button key={String(label)} aria-expanded={feature === i} onClick={() => pick(i)}>
                {label}
                {feature === i && <small>{description}</small>}
              </button>
            ))}
          </div>
          <div aria-hidden="true" className="tool-map">
            {tools.map((Icon, i) => (
              <span key={i} data-active={(features[feature][2] as number[]).includes(i)}>
                <Icon />
              </span>
            ))}
          </div>
        </section>
        <nav className="directory" aria-label="Explore Runly">
          <div>
            <strong>Product</strong>
            <Link to="/product">Explore products</Link>
            <Link to="/pricing">Pricing</Link>
            <Link to="/signup">{gated ? 'Join waitlist' : 'Create account'}</Link>
          </div>
          <div>
            <strong>Examples</strong>
            {['Booking page', 'Order tracker', 'Recipe finder'].map((label, i) => (
              <button key={label} onClick={() => fill(samples[i])}>
                {label}
              </button>
            ))}
          </div>

          <div>
            <strong>Resources</strong>
            {(['Documentation', 'Blog', 'What’s new', 'Security'] as const).map((k) => (
              <button key={k} onClick={() => show(k)}>
                {k}
              </button>
            ))}
          </div>
          <div>
            <strong>Support</strong>
            <button onClick={() => show('Help')}>Help center</button>
            <button onClick={() => show('Community')}>Community</button>
            <a href="https://discord.gg/gzq6wqXT36">Discord</a>
          </div>
        </nav>
      </div>
    </>
  );
}
