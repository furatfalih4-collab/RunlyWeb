import { useRef, useState } from 'react';
import { ArrowRight, Bot, Blocks, WandSparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Editors, ModelPreview } from './showcase';
import { Words } from './ui';
import { useGlide } from './motion';
import { Detail, DeviceViews, Shot } from './shots';
import { StudioDemo } from './studio-demo';

const chapters = [
  {
    art: 'afterburn',
    title: 'The site began as a chat.',
    copy: 'One prompt asked for a portfolio with the artwork front and center. The page appeared beside the conversation, ready to change.',
    shot: 'runtime-chat-window',
    alt: 'The Fieldwork portfolio in the live preview beside the chat.',
  },
  {
    art: 'runtime',
    title: 'The film is three landscapes long.',
    copy: 'Last Light, City and Stillwater sit on one Afterburn timeline. Each clip runs for six seconds.',
    shot: 'afterburn-window',
    alt: 'Three landscape clips on the Afterburn timeline.',
  },
  {
    art: 'prism',
    title: 'The cover was finished in Prism.',
    copy: 'Stillwater opened as a layer, with crop, blend and color controls beside the picture.',
    shot: 'prism-window',
    alt: 'Stillwater open in Prism with layer and blend controls.',
  },
];

export function Product() {
  return (
    <div className="product-page">
      <header className="panorama page-shell">
        <h1>
          <Words text="One project," quiet="one workspace." />
        </h1>
        <p>
          Fieldwork is a portfolio, a short film and a cover. All three were made in Runly, in the
          same project.
        </p>
      </header>
      <div className="window-fan page-shell" data-reveal>
        <Shot name="prism-window" eager />
        <Shot name="afterburn-window" eager />
        <Shot
          name="runtime-chat-window"
          eager
          sizes="(max-width: 920px) 94vw, 1000px"
          alt="Runly with the Fieldwork site beside the chat, in front of its video and image editors."
        />
      </div>
      <section className="chapters" aria-label="How Fieldwork was made">
        {chapters.map(({ art, title, copy, shot, alt }) => (
          <article key={title}>
            <div className="chapter-card">
              <Shot name={art} className="chapter-art" sizes="100vw" />
              <div className="chapter-copy">
                <h2>{title}</h2>
                <p>{copy}</p>
              </div>
              <div className="chapter-window">
                <Shot name={shot} alt={alt} />
              </div>
            </div>
          </article>
        ))}
      </section>
      <section className="closer page-shell" aria-labelledby="closer-heading">
        <h2 id="closer-heading" data-reveal>
          Real tools, <em>up close.</em>
        </h2>
        <div className="closer-grid">
          <figure className="closer-wide" data-reveal>
            <Detail
              name="afterburn-window"
              at={[4, 696, 1420, 252]}
              alt="The Afterburn timeline with Last Light, City and Stillwater in order."
            />
            <figcaption>
              <strong>Every cut on one timeline.</strong> Trim clips and sync the cuts to your
              audio.
            </figcaption>
          </figure>
          <figure data-reveal>
            <Detail
              name="prism-window"
              at={[69, 120, 292, 536]}
              alt="Prism’s layer panel with twelve blend modes."
            />
            <figcaption>
              <strong>Twelve blend modes.</strong> Stack layers and see each change on the canvas.
            </figcaption>
          </figure>
          <figure data-reveal>
            <Detail
              name="runtime-window"
              at={[262, 60, 470, 588]}
              alt="The gallery’s HTML open in Runtime."
            />
            <figcaption>
              <strong>The code is yours.</strong> Open any file and edit it by hand.
            </figcaption>
          </figure>
          <figure data-reveal>
            <Detail
              name="runtime-chat-window"
              at={[294, 246, 592, 741]}
              alt="A conversation about the opening image and title."
            />
            <figcaption>
              <strong>Ask for the next change.</strong> Keep talking until it looks right.
            </figcaption>
          </figure>
        </div>
      </section>
      <section className="page-end" data-reveal>
        <h2>Start your own project.</h2>
        <div>
          <Link to="/download" className="btn btn-primary">
            Get Runly <ArrowRight size={16} />
          </Link>
          <Link to="/software" className="btn btn-secondary">
            Explore the software
          </Link>
        </div>
      </section>
    </div>
  );
}

const steps = [
  {
    name: 'Composer',
    text: 'Start with a prompt, a reference or an existing project.',
    image: 'composer',
    alt: 'A new conversation in the Runly desktop composer.',
  },
  {
    name: 'Projects',
    text: 'Keep related chats and files together.',
    image: 'projects',
    alt: 'Fieldwork in the project sidebar with its portfolio and artwork chats.',
  },
  {
    name: 'AI models',
    text: 'Compare costs, check context limits and set effort.',
  },
  {
    name: 'Live preview',
    text: 'See your work update beside the chat.',
    image: 'runtime-chat-window',
    alt: 'Chat alongside a live preview of the Fieldwork website.',
  },
  {
    name: 'Device views',
    text: 'Check layouts on desktop and mobile.',
    devices: true,
  },
];
const tools = [
  { name: 'Agents', icon: Bot, copy: 'Choose a specialist.' },
  {
    name: 'Skills',
    icon: WandSparkles,
    copy: 'Reuse instructions across projects.',
  },
  { name: 'Integrations', icon: Blocks, copy: 'Connect your tools.' },
];

export function Software() {
  const [active, choose] = useState(0);
  const step = steps[active];
  const switcher = useRef<HTMLDivElement>(null);
  useGlide(switcher, active);
  return (
    <div className="software-page page-shell">
      <header className="panorama">
        <h1>
          <Words text="Inside" quiet="Runly." />
        </h1>
        <p>One desktop app for the conversation, the preview and the finishing work.</p>
      </header>
      <section data-reveal className="workspace-tour" aria-label="Workspace tour">
        <div role="group" ref={switcher} aria-label="Workspace features" className="tour-switch">
          <span className="glide" aria-hidden />
          {steps.map(({ name }, index) => (
            <button
              type="button"
              key={name}
              aria-pressed={index === active}
              aria-controls="feature-view"
              onClick={(event) => {
                choose(index);
                event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div id="feature-view">
          <p key={step.name} aria-live="polite">
            {step.text}
          </p>
          <div className="feature-stage">
            {steps.map((item, index) => (
              <div key={item.name} aria-hidden={index !== active} className="feature-slide">
                {item.image ? (
                  <Shot
                    name={item.image}
                    alt={item.alt}
                    eager={index === 0}
                    sizes="(max-width: 920px) 90vw, 980px"
                  />
                ) : item.devices ? (
                  <DeviceViews />
                ) : (
                  <ModelPreview />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="tool-list" aria-label="Workspace tools">
        {tools.map(({ name, icon: Icon, copy }) => (
          <div key={name} data-reveal data-tilt>
            <Icon size={22} />
            <h2>{name}</h2>
            <p>{copy}</p>
          </div>
        ))}
      </section>
      <Editors detailed />
      <section className="try-studio" data-reveal>
        <div>
          <h2>
            Try a <em>quick edit.</em>
          </h2>
          <p>Scrub the timeline and adjust the warmth.</p>
        </div>
        <StudioDemo />
      </section>
      <section className="page-end" data-reveal>
        <h2>Ready when you are.</h2>
        <div>
          <Link to="/download" className="btn btn-primary">
            Get Runly <ArrowRight size={16} />
          </Link>
          <Link to="/pricing" className="btn btn-secondary">
            Compare plans
          </Link>
        </div>
      </section>
    </div>
  );
}
