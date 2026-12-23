import { useRef, useState } from 'react';
import {
  ArrowRight,
  Blocks,
  Bot,
  Captions,
  Crop,
  Eye,
  FileCode2,
  Film,
  FolderClosed,
  GitCompare,
  Layers,
  MonitorSmartphone,
  Music2,
  Palette,
  Save,
  Scissors,
  Sparkles,
  SquarePen,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGlide } from './motion';
import { ModelPreview } from './showcase';
import { DeviceViews, Shot } from './shots';
import { StudioDemo } from './studio-demo';
import { Words } from './ui';

const features: Array<{
  name: string;
  title: string;
  text: string;
  icon: LucideIcon;
  image?: string;
  alt?: string;
}> = [
  {
    name: 'Composer',
    title: 'Start with a sentence.',
    text: 'Write a prompt, add a reference or open an existing project.',
    icon: SquarePen,
    image: 'composer',
    alt: 'A new conversation in the Runly desktop composer.',
  },
  {
    name: 'Projects',
    title: 'Everything in its place.',
    text: 'Keep related chats and files together.',
    icon: FolderClosed,
    image: 'projects',
    alt: 'Fieldwork in the project sidebar with its portfolio and artwork chats.',
  },
  {
    name: 'AI models',
    title: 'Pick the right model.',
    text: 'Compare costs, check context limits and set effort.',
    icon: Sparkles,
  },
  {
    name: 'Live preview',
    title: 'Watch it happen.',
    text: 'See your work update beside the chat.',
    icon: Eye,
    image: 'runtime-chat-window',
    alt: 'Chat alongside a live preview of the Fieldwork website.',
  },
  {
    name: 'Device views',
    title: 'Every screen, checked.',
    text: 'See the layout on desktop and mobile.',
    icon: MonitorSmartphone,
  },
];

function Tour() {
  const [active, choose] = useState(0);
  const controls = useRef<HTMLDivElement>(null);
  useGlide(controls, active);
  const { title, text } = features[active];
  return (
    <section className="tour page-shell" aria-label="Workspace tour" data-reveal>
      <div className="tour-tabs">
        <div role="group" aria-label="Workspace features" ref={controls}>
          <span className="glide" aria-hidden />
          {features.map(({ name, icon: Icon }, index) => (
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
              <Icon size={17} aria-hidden />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div id="feature-view" className="tour-stage">
        <div key={title} className="tour-copy" aria-live="polite">
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div className="tour-views">
          {features.map((item, index) => (
            <div
              key={item.name}
              aria-hidden={index !== active}
              className={item.image ? undefined : 'tour-float'}
            >
              {item.image ? (
                <Shot
                  name={item.image}
                  alt={item.alt}
                  eager={index === 0}
                  sizes="(max-width: 920px) 90vw, 1000px"
                />
              ) : item.name === 'AI models' ? (
                <ModelPreview />
              ) : (
                <DeviceViews />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const editors: Array<{
  id: string;
  name: string;
  line: string;
  alt: string;
  facts: Array<[LucideIcon, string, string]>;
}> = [
  {
    id: 'runtime',
    name: 'Runtime',
    line: 'A code editor for the parts you want to write yourself.',
    alt: 'Runly Runtime showing the Fieldwork project files and the HTML for its landscape gallery.',
    facts: [
      [FileCode2, 'Every file', 'Browse the project and edit any file by hand.'],
      [GitCompare, 'Compare changes', 'Review what the AI changed before you keep it.'],
      [Save, 'Saved locally', 'Your code stays in a folder on your computer.'],
    ],
  },
  {
    id: 'afterburn',
    name: 'Afterburn',
    line: 'A video editor with a real timeline.',
    alt: 'Runly Afterburn with three landscape clips on the timeline and Last Light in the viewer.',
    facts: [
      [Scissors, 'Trim', 'Set where each shot starts and ends.'],
      [Music2, 'Sync', 'Line up cuts with background audio.'],
      [Film, 'Media pool', 'Keep every clip in the project within reach.'],
    ],
  },
  {
    id: 'prism',
    name: 'Prism',
    line: 'An image editor for the final look.',
    alt: 'Runly Prism showing Stillwater, a mountain illustration, with layer and blend controls.',
    facts: [
      [Layers, 'Layers', 'Stack pictures with twelve blend modes.'],
      [Crop, 'Crop', 'Frame the picture and turn it 90 degrees.'],
      [Palette, 'Color', 'Adjust color beside the canvas.'],
    ],
  },
];

const widgets = [
  { name: 'Agents', icon: Bot, copy: 'Hand the job to a specialist.' },
  {
    name: 'Skills',
    icon: WandSparkles,
    copy: 'Write instructions once. Reuse them in every project.',
  },
  { name: 'Integrations', icon: Blocks, copy: 'Connect the tools you already use.' },
];

export function Software() {
  return (
    <div className="software-page">
      <header className="panorama page-shell">
        <h1>
          <Words text="Inside" quiet="Runly." />
        </h1>
        <p>One desktop app for the conversation, the preview and the finishing work.</p>
      </header>
      <Tour />
      <section className="suite page-shell" aria-labelledby="suite-heading">
        <h2 id="suite-heading" data-reveal>
          Three editors. <em>All included.</em>
        </h2>
        {editors.map(({ id, name, line, alt, facts }) => (
          <article key={id} className="suite-app" id={id}>
            <header data-reveal>
              <img
                className={'app-icon icon-' + id}
                src={'/studios/' + id + '.svg'}
                width="84"
                height="84"
                alt=""
              />
              <div>
                <h3>{name}</h3>
                <p>{line}</p>
              </div>
            </header>
            <div className="suite-stage" data-reveal>
              <div className="suite-window">
                <Shot name={id + '-window'} alt={alt} sizes="(max-width: 920px) 94vw, 980px" />
              </div>
            </div>
            <ul className="facts">
              {facts.map(([Icon, title, text]) => (
                <li key={title} data-reveal>
                  <Icon size={26} strokeWidth={1.8} aria-hidden />
                  <h4>{title}</h4>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
      <section className="widgets page-shell" aria-labelledby="widgets-heading">
        <h2 id="widgets-heading" data-reveal>
          Make it <em>work your way.</em>
        </h2>
        <div className="widget-grid">
          {widgets.map(({ name, icon: Icon, copy }) => (
            <article key={name} className="widget" data-reveal data-tilt>
              <Icon size={34} strokeWidth={1.6} aria-hidden />
              <div>
                <h3>{name}</h3>
                <p>{copy}</p>
              </div>
            </article>
          ))}
          <article className="widget widget-try" data-reveal>
            <div>
              <Captions size={34} strokeWidth={1.6} aria-hidden />
              <h3>Try a quick edit</h3>
              <p>Scrub the timeline and adjust the warmth. It works right here.</p>
            </div>
            <StudioDemo />
          </article>
        </div>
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
