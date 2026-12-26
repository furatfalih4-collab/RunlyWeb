import {
  ArrowRight,
  Blocks,
  Bot,
  Captions,
  Crop,
  FileCode2,
  Film,
  GitCompare,
  Layers,
  Music2,
  Palette,
  Save,
  Scissors,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShot } from './shots';
import { StudioDemo } from './studio-demo';
import { Words } from './ui';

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
    alt: 'Runly Runtime showing the Paper Planes project files and the game’s JavaScript.',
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
    alt: 'Runly Afterburn with four roller coaster clips on the timeline and color controls.',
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
    alt: 'Runly Prism showing the Paper Planes cover with adjustments, layers and blend modes.',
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
          <Words text="Three editors." quiet="All included." />
        </h1>
        <p>One desktop app for the conversation, the preview and the finishing work.</p>
      </header>
      <section className="suite page-shell" aria-label="Editors">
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
                <h2>{name}</h2>
                <p>{line}</p>
              </div>
              <span className="capsule">{kind}</span>
            </header>
            <div className="suite-stage" data-reveal>
              <div className="suite-window">
                <AppShot
                  name={
                    { runtime: 'runtime', afterburn: 'afterburn-color', prism: 'prism-adjust' }[id]!
                  }
                  alt={alt}
                  sizes="(max-width: 920px) 94vw, 980px"
                />
              </div>
            </div>
            <ul className="facts">
              {facts.map(([Icon, title, text]) => (
                <li key={title} data-reveal>
                  <Icon size={26} strokeWidth={1.8} aria-hidden />
                  <h3>{title}</h3>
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
        <figure className="skills-window" data-reveal>
          <AppShot
            name="skills"
            sizes="(max-width: 920px) 94vw, 1100px"
            alt="The Skills library in Runly, with ready-made instructions for code, images, video and writing."
          />
        </figure>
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
