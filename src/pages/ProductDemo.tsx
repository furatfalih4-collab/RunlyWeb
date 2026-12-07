import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { gsap } from 'gsap';
import { Code2, Download, Monitor, Smartphone, RotateCcw } from 'lucide-react';
import { Mark } from '../components';
import './product-demo.css';

const initialTitle = 'Objects made to last.';
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  );

function renderPage(title: string, edition: 'paper' | 'ink') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Fieldwork Studio</title>
  <style>
    body { margin: 0; background: ${edition === 'paper' ? '#eeece5' : '#1e1e1c'}; color: ${edition === 'paper' ? '#242421' : '#efede5'}; font: 14px system-ui, sans-serif; }
    main { max-width: 960px; margin: auto; padding: clamp(20px, 5vw, 52px); }
    header { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 1px solid currentColor; padding-bottom: 16px; }
    header strong { letter-spacing: -.04em; font-size: 22px; }
    small { font-size: 10px; }
    h1 { max-width: 14ch; font-size: clamp(36px, 8vw, 76px); font-weight: 450; line-height: 1; letter-spacing: -.07em; margin: 48px 0 20px; overflow-wrap: anywhere; }
    p { max-width: 30ch; line-height: 1.65; margin: 0 0 28px; }
    details { border-top: 1px solid currentColor; padding: 18px 0 0; }
    summary { cursor: pointer; width: fit-content; }
    details p { margin-top: 14px; }
  </style>
</head>
<body>
  <main>
    <header><strong>Fieldwork.</strong><small>Independent design studio</small></header>
    <h1>${escape(title)}</h1>
    <p>Small-batch furniture and objects made from responsibly sourced timber.</p>
    <details><summary>About the collection</summary><p>Three pieces in solid ash, finished by hand in our workshop.</p></details>
  </main>
</body>
</html>`;
}

export function ProductDemo({
  busy,
  onStart,
}: {
  busy: boolean;
  onStart: (prompt?: string, kind?: 'app' | 'automation') => Promise<void>;
}) {
  const [draft, setDraft] = useState(initialTitle);
  const [title, setTitle] = useState(initialTitle);
  const [edition, setEdition] = useState<'paper' | 'ink'>('paper');
  const [view, setView] = useState<'preview' | 'source'>('preview');
  const [phone, setPhone] = useState(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const source = renderPage(title, edition);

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

  function download() {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/html' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'index.html';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
          <button
            className="icon-button"
            type="button"
            title="Download index.html"
            aria-label="Download index.html"
            onClick={download}
          >
            <Download />
          </button>
        </header>
        <div className="demo-workbench">
          <div className="demo-controls">
            <form onSubmit={applyTitle}>
              <label>
                Page headline
                <input
                  value={draft}
                  maxLength={72}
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
                {(['paper', 'ink'] as const).map((value) => (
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
              setDraft(initialTitle);
              setTitle(initialTitle);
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
