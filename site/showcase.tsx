import { useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowRight,
  Download,
  ArrowUpRight,
  CodeXml,
  Maximize2,
  MessageCircle,
  Puzzle,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ActionLink, Words } from './ui';
import { StudioPreview } from './studio-preview';
import { safeExternalUrl } from './api';
import { useGlide } from './motion';
import { CloudMark } from './story';

const editors = [
  {
    id: 'runtime',
    name: 'Runtime',
    action: 'Code.',
    description: 'Edit files and review code changes.',
    alt: 'Runly Runtime showing the Fieldwork project files and the HTML for its landscape gallery.',
  },
  {
    id: 'afterburn',
    name: 'Afterburn',
    action: 'Video.',
    description: 'Trim clips and sync cuts to audio.',
    alt: 'Runly Afterburn with three landscape clips on the timeline and Last Light in the viewer.',
  },
  {
    id: 'prism',
    name: 'Prism',
    action: 'Image.',
    description: 'Crop, blend layers and adjust color.',
    alt: 'Runly Prism showing Stillwater, a mountain illustration, with layer and blend controls.',
  },
] as const;

function useStudioDialog(editor: (typeof editors)[number]) {
  const [view, setView] = useState<'closed' | 'fit' | 'detail'>('closed');
  const dialog = useRef<HTMLDialogElement>(null);
  return {
    open: () => {
      setView('fit');
      dialog.current?.showModal();
    },
    dialog: (
      <dialog
        ref={dialog}
        aria-label={editor.name + ' desktop preview'}
        className="editor-zoom"
        onClose={() => setView('closed')}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="zoom-controls">
          <strong>Runly {editor.name}</strong>
          <button
            className="zoom-toggle"
            type="button"
            aria-label={view === 'detail' ? 'Fit preview' : 'Zoom in'}
            onClick={() => setView(view === 'detail' ? 'fit' : 'detail')}
          >
            {view === 'detail' ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
          </button>
          <button aria-label="Close preview" onClick={() => dialog.current?.close()}>
            <X size={19} />
          </button>
        </div>
        {view !== 'closed' && (
          <div className="zoom-canvas" data-view={view}>
            <div role="img" aria-label={editor.alt}>
              <StudioPreview studio={editor.id} />
            </div>
          </div>
        )}
      </dialog>
    ),
  };
}

export function Hero() {
  return (
    <section className="hero page-shell" aria-labelledby="landing-title">
      <div className="hero-copy">
        <CloudMark className="hero-mark" />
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
        <span className="art-glow" aria-hidden />
        <img
          className="workspace-art"
          src="/studios/workspace.webp"
          width="2190"
          height="1335"
          alt="Runly chat beside the Fieldwork portfolio, with a video timeline and image color controls."
          fetchPriority="high"
        />
        <span className="foreground-clouds" aria-hidden>
          <span />
          <span />
        </span>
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

const wide = '(min-width: 920px)';
function watchLayout(onChange: () => void) {
  const query = window.matchMedia(wide);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
export function Editors({ detailed = false }: { detailed?: boolean }) {
  const vertical = useSyncExternalStore(
    watchLayout,
    () => detailed && window.matchMedia(wide).matches,
    () => false,
  );
  const [active, select] = useState(0);
  const controls = useRef<HTMLDivElement>(null);
  const editor = editors[active];
  useGlide(controls, active);
  const { open, dialog } = useStudioDialog(editor);
  return (
    <section
      className={'editors page-shell' + (detailed ? ' software-editors' : '')}
      id="editors"
      aria-labelledby="editors-heading"
    >
      <div className="editor-heading">
        <h2 id="editors-heading" data-reveal>
          {detailed ? (
            'Included with Runly'
          ) : (
            <>
              All In One <em>Professional Studio</em>
            </>
          )}
        </h2>
        {!detailed && (
          <Link className="inline-link studio-link" to="/software">
            Explore the software <ArrowRight size={16} />
          </Link>
        )}
        <div
          className="editor-tabs"
          data-reveal
          ref={controls}
          role="tablist"
          aria-label="Desktop editors"
          aria-orientation={vertical ? 'vertical' : 'horizontal'}
          onKeyDown={(event) => {
            const directions: Record<string, number> = {
              [vertical ? 'ArrowUp' : 'ArrowLeft']: (active + editors.length - 1) % editors.length,
              [vertical ? 'ArrowDown' : 'ArrowRight']: (active + 1) % editors.length,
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
              <span>
                {item.name}
                {detailed && <small>{item.description}</small>}
              </span>
            </button>
          ))}
        </div>
        <p key={editor.id} className="editor-caption">
          <strong>{editor.action}</strong> {editor.description}
        </p>
      </div>
      <div role="tabpanel" data-reveal aria-labelledby={'tab-' + editor.id} id="editor-view">
        {!detailed && (
          <div className="studio-landscape" aria-hidden>
            {editors.map((item) => (
              <img
                key={item.id}
                src={'/studios/' + item.id + '.webp'}
                alt=""
                loading="lazy"
                data-active={item.id === editor.id}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          aria-label={'Enlarge ' + editor.name + ' preview'}
          className="editor-shot"
          onClick={(event) => {
            // A window at the back comes forward; the front one opens full size.
            const card = (event.target as Element).closest<HTMLElement>('[data-editor]');
            const index = Number(card?.dataset.editor ?? active);
            if (index === active) open();
            else select(index);
          }}
        >
          <span className="deck" role="img" aria-label={editor.alt}>
            {editors.map((item, index) => (
              <span
                key={item.id}
                data-editor={index}
                data-place={['front', 'after', 'before'][(index - active + 3) % 3]}
              >
                <StudioPreview studio={item.id} active={index === active} />
              </span>
            ))}
          </span>
          <span className="expand-mark">
            <Maximize2 size={16} />
          </span>
        </button>
      </div>
      {dialog}
    </section>
  );
}

function extensionUrl() {
  const url = import.meta.env.VITE_FREELY_EXTENSION_URL;
  if (!url) return null;
  try {
    return safeExternalUrl(url);
  } catch {
    return null;
  }
}
export function Freely() {
  const url = extensionUrl();
  const models = useRef<HTMLDialogElement>(null);
  return (
    <section
      className="freely-section page-shell"
      data-reveal
      id="freely"
      aria-labelledby="freely-heading"
    >
      <div className="feature-copy" data-reveal>
        <h2 id="freely-heading">
          Free AI with <em>Freely.</em>
        </h2>
        <p>Earn Chips with the browser extension. Spend them on basic models.</p>
        <div className="freely-actions">
          <button
            type="button"
            className="release-button"
            aria-haspopup="dialog"
            onClick={() => models.current?.showModal()}
          >
            View Freely Basic Models
          </button>
          {url ? (
            <a
              className="release-button secondary extension-action"
              href={url}
              rel="noopener noreferrer"
            >
              <Puzzle size={18} />
              Download browser extension
            </a>
          ) : (
            <button
              className="release-button extension-action"
              disabled
              aria-label="Download browser extension, coming soon"
            >
              <Puzzle size={18} />
              Browser extension <span>Coming soon</span>
            </button>
          )}
        </div>
      </div>
      <dialog
        ref={models}
        className="basic-models"
        aria-labelledby="basic-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) models.current?.close();
        }}
      >
        <div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close model preview"
            onClick={() => models.current?.close()}
          >
            <X size={18} />
          </button>
          <h3 id="basic-title">Freely Basic Models</h3>
          <dl>
            <dt>
              <MessageCircle size={20} aria-hidden />
              Freely Chat
            </dt>
            <dd>Draft a message, summarize notes or explore an idea.</dd>
            <dt>
              <CodeXml size={20} aria-hidden />
              Freely Code
            </dt>
            <dd>Explain a snippet, find a bug or write a test.</dd>
          </dl>
          <p>Model availability may change before launch.</p>
        </div>
      </dialog>
    </section>
  );
}
