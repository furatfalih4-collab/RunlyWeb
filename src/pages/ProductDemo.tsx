import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { gsap } from 'gsap';
import { Code2, Download, Monitor, Smartphone, RotateCcw } from 'lucide-react';
import { Mark } from '../components';
import {
  demoEditions,
  demoHeadlineLimit,
  initialDemoHeadline,
  renderDemoPage,
  type DemoEdition,
} from '../../shared/fieldwork';
import './product-demo.css';

export function ProductDemo({
  busy,
  onStart,
}: {
  busy: boolean;
  onStart: (prompt?: string, kind?: 'app' | 'automation') => Promise<void>;
}) {
  const [draft, setDraft] = useState(initialDemoHeadline);
  const [title, setTitle] = useState(initialDemoHeadline);
  const [edition, setEdition] = useState<DemoEdition>('paper');
  const [view, setView] = useState<'preview' | 'source'>('preview');
  const [phone, setPhone] = useState(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const source = renderDemoPage(title, edition);
  const downloadUrl = '/api/public/demo/download?' + new URLSearchParams({ title, edition });

  useLayoutEffect(() => {
    const surface = stage.current?.querySelector('.demo-artifact');
    if (!surface || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = gsap.fromTo(
      surface,
      { opacity: 0.55, y: 7, clipPath: 'inset(0 0 5% 0)' },
      {
        opacity: 1,
        y: 0,
        clipPath: 'inset(0 0 0% 0)',
        duration: 0.38,
        ease: 'power3.out',
        clearProps: 'all',
      },
    );
    return () => {
      animation.revert();
    };
  }, [view, revision]);

  function applyTitle(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setTitle(draft.trim());
    setView('preview');
    setRevision((value) => value + 1);
    setStatus('Headline updated in index.html');
  }

  return (
    <section
      id="product"
      className="marketing-product marketing-container"
      aria-labelledby={headingId}
    >
      <div className="demo-intro">
        <div>
          <p className="marketing-caption">Try the workspace</p>
          <h2 id={headingId}>
            Make it yours.
            <br />
            See it change.
          </h2>
        </div>
        <p>
          Edit a working example. The preview and the HTML update together, and you can take the
          source with you.
        </p>
      </div>
      <div className="demo-stage" ref={stage}>
        <header className="demo-toolbar">
          <div className="demo-project">
            <Mark />
            <span>Fieldwork Studio</span>
            <small>Example project</small>
          </div>
          <div className="demo-views" aria-label="Example view">
            <button
              type="button"
              aria-pressed={view === 'preview'}
              onClick={() => setView('preview')}
            >
              <Monitor />
              Preview
            </button>
            <button
              type="button"
              aria-pressed={view === 'source'}
              onClick={() => setView('source')}
            >
              <Code2 />
              Source
            </button>
          </div>
          <a
            className="icon-button"
            href={downloadUrl}
            download="index.html"
            title="Download index.html"
            aria-label="Download index.html"
          >
            <Download />
          </a>
        </header>
        <div className="demo-workbench">
          <div className="demo-controls">
            <form onSubmit={applyTitle}>
              <label>
                Page headline
                <input
                  value={draft}
                  maxLength={demoHeadlineLimit}
                  required
                  onChange={(event) => setDraft(event.target.value)}
                />
              </label>
              <button className="button" disabled={!draft.trim() || draft.trim() === title}>
                Apply headline
              </button>
            </form>
            <div className="demo-control-group">
              <p>Appearance</p>
              <div className="demo-choices">
                {demoEditions.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={edition === value}
                    onClick={() => {
                      setEdition(value);
                      setStatus('Appearance updated in index.html');
                    }}
                  >
                    <i className={'demo-swatch demo-swatch-' + value} />
                    {value === 'paper' ? 'Paper' : 'Ink'}
                  </button>
                ))}
              </div>
            </div>
            <div className="demo-control-group">
              <p>Preview width</p>
              <div className="demo-choices">
                <button
                  type="button"
                  aria-pressed={!phone}
                  onClick={() => {
                    setPhone(false);
                    setView('preview');
                  }}
                >
                  <Monitor />
                  Wide
                </button>
                <button
                  type="button"
                  aria-pressed={phone}
                  onClick={() => {
                    setPhone(true);
                    setView('preview');
                  }}
                >
                  <Smartphone />
                  Phone
                </button>
              </div>
            </div>
            <span className="demo-status" role="status">
              {status || 'index.html'}
            </span>
          </div>
          <div className={'demo-canvas' + (phone ? ' demo-phone' : '')}>
            {view === 'preview' ? (
              <iframe
                className="demo-artifact"
                sandbox=""
                title="Fieldwork Studio example preview"
                srcDoc={source}
              />
            ) : (
              <pre className="demo-artifact">
                <code>{source}</code>
              </pre>
            )}
          </div>
        </div>
        <footer className="demo-footer">
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setDraft(initialDemoHeadline);
              setTitle(initialDemoHeadline);
              setEdition('paper');
              setPhone(false);
              setView('preview');
              setRevision((value) => value + 1);
              setStatus('Example reset');
            }}
          >
            <RotateCcw />
            Reset example
          </button>
          <button
            className="button primary"
            disabled={busy}
            type="button"
            onClick={() =>
              void onStart(
                `Build a responsive site for Fieldwork Studio, an independent furniture and objects studio. Use this headline: "${title}". Use a monochrome ${edition} appearance, a short introduction, and a collection disclosure.`,
              )
            }
          >
            Build on this brief
          </button>
        </footer>
      </div>
    </section>
  );
}
