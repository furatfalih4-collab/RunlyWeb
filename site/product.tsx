import { useRef, useState } from 'react';
import { ArrowRight, Maximize2, Bot, Blocks, WandSparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Editors, ModelPreview } from './showcase';
import { Words } from './ui';
import { useGlide } from './motion';
import { StudioDemo } from './studio-demo';

const project = [
  { id: 'runtime', title: 'Portfolio', copy: 'Build a gallery for the collection.' },
  { id: 'afterburn', title: 'Short film', copy: 'Sync each cut to the music.' },
  { id: 'prism', title: 'Cover art', copy: 'Adjust the colors and crop the image.' },
];

const making = [
  {
    title: 'The site started as a chat',
    copy: 'A prompt asked for a portfolio with the artwork front and center. The page appeared beside the conversation, ready to change.',
    image: 'runtime-chat-window.webp',
    alt: 'The Fieldwork portfolio in the live preview beside the chat.',
  },
  {
    title: 'The film is three landscapes long',
    copy: 'Last Light, City and Stillwater sit on one Afterburn timeline. Each clip runs for six seconds.',
    image: 'afterburn-window.webp',
    alt: 'Three landscape clips on the Afterburn timeline.',
  },
  {
    title: 'The cover was finished in Prism',
    copy: 'Stillwater opened as a layer, with crop, blend and color controls beside the picture.',
    image: 'prism-window.webp',
    alt: 'Stillwater open in Prism with layer and blend controls.',
  },
];

export function Product() {
  return (
    <div className="product-page page-shell">
      <header className="panorama">
        <h1>
          <Words text="One project," quiet="one workspace." />
        </h1>
        <p>Fieldwork, a landscape series made in Runly.</p>
      </header>
      <div className="project-gallery">
        {project.map(({ id, title, copy }) => (
          <article key={id} data-reveal data-tilt>
            <img src={'/studios/' + id + '.webp'} width="1000" height="400" alt="" />
            <div className="project-text">
              <h2>{title}</h2>
              <p>{copy}</p>
            </div>
          </article>
        ))}
      </div>
      <section className="making" aria-labelledby="making-heading">
        <h2 id="making-heading" data-reveal>
          How it <em>came together.</em>
        </h2>
        {making.map(({ title, copy, image, alt }) => (
          <article key={title} data-reveal>
            <div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
            <div className="making-view">
              <img
                src={'/studios/' + image}
                width="1600"
                height="1000"
                alt={alt}
                loading="lazy"
                decoding="async"
              />
            </div>
          </article>
        ))}
      </section>
      <div className="next-step">
        <Link to="/software" className="btn btn-primary">
          Explore the software <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}

const steps = [
  {
    name: 'Composer',
    text: 'Start with a prompt, a reference or an existing project.',
    image: 'composer.jpg',
    alt: 'A new conversation in the Runly desktop composer.',
  },
  {
    name: 'Projects',
    text: 'Keep related chats and files together.',
    image: 'projects.png',
    alt: 'Fieldwork in the project sidebar with its portfolio and artwork chats.',
  },
  {
    name: 'AI models',
    text: 'Compare costs, check context limits and set effort.',
  },
  {
    name: 'Live preview',
    text: 'See your work update beside the chat.',
    image: 'runtime-chat-window.webp',
    alt: 'Chat alongside a live preview of the Fieldwork website.',
  },
  {
    name: 'Device views',
    text: 'Check layouts on desktop and mobile.',
    image: 'phone-preview.jpg',
    alt: 'A phone-sized web app preview beside the code chat.',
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

function NextStep() {
  return (
    <div className="next-step">
      <Link to="/download" className="btn btn-primary">
        Get Runly <ArrowRight size={16} />
      </Link>
      <Link to="/pricing" className="inline-link">
        Compare plans <ArrowRight size={16} />
      </Link>
    </div>
  );
}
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
                  <a
                    href={'/studios/' + item.image}
                    tabIndex={index === active ? 0 : -1}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={'Open full-size ' + item.name + ' screenshot in a new tab'}
                  >
                    <img
                      width="1600"
                      height="1000"
                      loading={index === 0 ? 'eager' : 'lazy'}
                      src={'/studios/' + item.image}
                      alt={item.alt}
                    />
                    <span className="expand-mark">
                      <Maximize2 size={16} />
                    </span>
                  </a>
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
      <NextStep />
    </div>
  );
}
