import { useState } from 'react';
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
import { ModelPreview } from './showcase';
import { DeviceViews, Shot } from './shots';
import { StudioDemo } from './studio-demo';
import { Words } from './ui';

const apps: Array<{
  name: string;
  text: string;
  icon: LucideIcon;
  tint: string;
  wallpaper: string;
  image?: string;
  alt?: string;
}> = [
  {
    name: 'Composer',
    text: 'Start with a prompt, a reference or an existing project.',
    icon: SquarePen,
    tint: 'blue',
    wallpaper: 'runtime',
    image: 'composer',
    alt: 'A new conversation in the Runly desktop composer.',
  },
  {
    name: 'Projects',
    text: 'Keep related chats and files together.',
    icon: FolderClosed,
    tint: 'cyan',
    wallpaper: 'runtime',
    image: 'projects',
    alt: 'Fieldwork in the project sidebar with its portfolio and artwork chats.',
  },
  {
    name: 'AI models',
    text: 'Compare costs, check context limits and set effort.',
    icon: Sparkles,
    tint: 'violet',
    wallpaper: 'prism',
  },
  {
    name: 'Live preview',
    text: 'See your work update beside the chat.',
    icon: Eye,
    tint: 'green',
    wallpaper: 'afterburn',
    image: 'runtime-chat-window',
    alt: 'Chat alongside a live preview of the Fieldwork website.',
  },
  {
    name: 'Device views',
    text: 'Check layouts on desktop and mobile.',
    icon: MonitorSmartphone,
    tint: 'graphite',
    wallpaper: 'prism',
  },
];

function Desktop() {
  const [active, choose] = useState(0);
  const app = apps[active];
  return (
    <section className="desktop page-shell" aria-label="Workspace tour" data-reveal>
      <div id="feature-view" className="desktop-screen">
        {['runtime', 'afterburn', 'prism'].map((name) => (
          <Shot
            key={name}
            name={name}
            eager={name === 'runtime'}
            sizes="100vw"
            className={'wallpaper' + (name === app.wallpaper ? ' wallpaper-on' : '')}
          />
        ))}
        {apps.map((item, index) => (
          <div
            key={item.name}
            aria-hidden={index !== active}
            className={'desktop-window' + (item.image ? '' : ' desktop-float')}
          >
            {item.image ? (
              <Shot
                name={item.image}
                alt={item.alt}
                eager={index === 0}
                sizes="(max-width: 920px) 90vw, 900px"
              />
            ) : item.name === 'AI models' ? (
              <ModelPreview />
            ) : (
              <DeviceViews />
            )}
          </div>
        ))}
        <div role="group" aria-label="Workspace features" className="dock">
          {apps.map(({ name, icon: Icon, tint }, index) => (
            <button
              type="button"
              key={name}
              aria-pressed={index === active}
              aria-controls="feature-view"
              onClick={() => choose(index)}
            >
              <i className={'app-icon tint-' + tint}>
                <Icon aria-hidden />
              </i>
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
      <p key={app.name} className="desktop-caption" aria-live="polite">
        {app.text}
      </p>
    </section>
  );
}

const editors: Array<{
  id: string;
  name: string;
  kind: string;
  line: string;
  alt: string;
  facts: Array<[LucideIcon, string, string]>;
}> = [
  {
    id: 'runtime',
    name: 'Runtime',
    kind: 'Code',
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
    kind: 'Video',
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
    kind: 'Image',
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
  { name: 'Agents', icon: Bot, tint: 'orange', copy: 'Hand the job to a specialist.' },
  {
    name: 'Skills',
    icon: WandSparkles,
    tint: 'violet',
    copy: 'Write instructions once. Reuse them in every project.',
  },
  { name: 'Integrations', icon: Blocks, tint: 'green', copy: 'Connect the tools you already use.' },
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
      <Desktop />
      <section className="suite page-shell" aria-labelledby="suite-heading">
        <h2 id="suite-heading" data-reveal>
          Three editors. <em>All included.</em>
        </h2>
        {editors.map(({ id, name, kind, line, alt, facts }) => (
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
              <span className="capsule">{kind}</span>
            </header>
            <div className="suite-stage" data-reveal>
              <Shot name={id} className="wallpaper wallpaper-on" sizes="100vw" />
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
          {widgets.map(({ name, icon: Icon, tint, copy }) => (
            <article key={name} className="widget" data-reveal data-tilt>
              <i className={'app-icon tint-' + tint}>
                <Icon aria-hidden />
              </i>
              <div>
                <h3>{name}</h3>
                <p>{copy}</p>
              </div>
            </article>
          ))}
          <article className="widget widget-try" data-reveal>
            <div>
              <i className="app-icon tint-pink">
                <Captions aria-hidden />
              </i>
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
