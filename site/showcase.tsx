import { useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ActionLink, Words } from './ui';
import { StudioPreview } from './studio-preview';
import { useGlide } from './motion';
import { AppShot, Shot } from './shots';

const editors = [
  {
    id: 'runtime',
    name: 'Runtime',
    action: 'Code.',
    description: 'Edit files and review code changes.',
    alt: 'Runly Runtime showing the Paper Planes project files and the game’s JavaScript.',
  },
  {
    id: 'afterburn',
    name: 'Afterburn',
    action: 'Video.',
    description: 'Trim clips and sync cuts to audio.',
    alt: 'Runly Afterburn with four roller coaster clips on the timeline and a neon tunnel in the viewer.',
  },
  {
    id: 'prism',
    name: 'Prism',
    action: 'Image.',
    description: 'Crop, blend layers and adjust color.',
    alt: 'Runly Prism showing the Paper Planes cover with eight layers and blend modes.',
  },
] as const;

export function Hero() {
  return (
    <section className="hero page-shell" aria-labelledby="landing-title">
      <div className="hero-copy">
        <h1 id="landing-title">
          <Words text="A studio for" quiet="every idea." />
        </h1>
        <p>Start with a prompt. Finish in the editor.</p>
        <div className="hero-actions">
          <ActionLink to="/download">
            <Download size={18} aria-hidden /> Download Runly
          </ActionLink>
          <Link to="/announcement" className="intro-news" aria-label="View announcement">
            Runly for Windows <ArrowUpRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
      <figure className="preview-frame" id="workspace">
        <AppShot
          name="chat-image"
          className="workspace-art"
          sizes="(max-width: 920px) 94vw, 1216px"
          alt="A Runly chat about a game cover, with the finished picture beside it."
          eager
        />
        <figcaption>
          <Link to="/product" className="inline-link">
            Explore Runly <ArrowRight size={16} aria-hidden />
          </Link>
        </figcaption>
      </figure>
    </section>
  );
}

export function Models() {
  return (
    <section className="models-section page-shell" id="models" aria-labelledby="model-heading">
      <div className="feature-copy" data-reveal>
        <span className="section-label">AI models</span>
        <h2 id="model-heading">
          The best, <br />
          all in <em>one place.</em>
        </h2>
        <p>Switch between Claude and ChatGPT without leaving your chat.</p>
        <Link className="inline-link" to="/pricing">
          Compare plans <ArrowUpRight size={16} />
        </Link>
      </div>
      <ModelPreview />
    </section>
  );
}

export function ModelPreview() {
  return (
    <figure className="model-scene">
      <div className="model-panels">
        <img
          data-reveal
          loading="lazy"
          src="/studios/model-picker.svg"
          width="415"
          height="290"
          alt="Runly’s model picker with Claude Opus 4.6 selected and relative cost bars beside the models."
        />
        <img
          data-reveal
          loading="lazy"
          src="/studios/model-effort.svg"
          width="365"
          height="290"
          alt="Model details showing the context window, High effort selected, and input, cached input and output prices per million tokens."
        />
      </div>
    </figure>
  );
}

export function Editors() {
  const [active, select] = useState(0);
  const controls = useRef<HTMLDivElement>(null);
  const editor = editors[active];
  useGlide(controls, active);
  return (
    <section className="editors page-shell" id="editors" aria-labelledby="editors-heading">
      <div className="editor-heading">
        <h2 id="editors-heading" data-reveal>
          All In One <em>Professional Studio</em>
        </h2>
        <Link className="inline-link studio-link" to="/software">
          Explore the software <ArrowRight size={16} />
        </Link>
        <div
          className="editor-tabs"
          data-reveal
          ref={controls}
          role="tablist"
          aria-label="Desktop editors"
          onKeyDown={(event) => {
            const directions: Record<string, number> = {
              ArrowLeft: (active + editors.length - 1) % editors.length,
              ArrowRight: (active + 1) % editors.length,
              Home: 0,
              End: editors.length - 1,
            };
            if (!Object.hasOwn(directions, event.key)) return;
            event.preventDefault();
            const next = directions[event.key];
            select(next);
            controls.current?.querySelectorAll('button')[next].focus();
          }}
        >
          <span className="glide" aria-hidden />
          {editors.map((item, index) => (
            <button
              type="button"
              id={'tab-' + item.id}
              key={item.id}
              role="tab"
              aria-label={item.name}
              aria-controls="editor-view"
              aria-selected={active === index}
              tabIndex={active === index ? 0 : -1}
              onClick={() => select(index)}
            >
              <img width="21" height="21" alt="" src={'/studios/' + item.id + '.svg'} />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
        <p key={editor.id} className="editor-caption">
          <strong>{editor.action}</strong> {editor.description}
        </p>
      </div>
      <div role="tabpanel" data-reveal aria-labelledby={'tab-' + editor.id} id="editor-view">
        <div className="studio-landscape" aria-hidden>
          {editors.map((item) => (
            <span key={item.id} data-active={item.id === editor.id}>
              <Shot name={item.id} sizes="100vw" />
            </span>
          ))}
        </div>
        <div className="deck" role="img" aria-label={editor.alt}>
          {editors.map((item, index) => (
            // A window at the back comes forward when clicked. The tabs do the same by keyboard.
            <span
              key={item.id}
              data-place={['front', 'after', 'before'][(index - active + 3) % 3]}
              onClick={() => select(index)}
            >
              <StudioPreview studio={item.id} active={index === active} />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
