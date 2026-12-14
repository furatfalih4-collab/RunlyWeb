import { Choice } from '../design/Choice';
import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Globe,
  Code2,
  FileText,
  Layers,
  Monitor,
  Tablet,
  Smartphone,
  RefreshCw,
  ChevronDown,
  ExternalLink,
  UserPlus,
  Zap,
  Upload,
  X,
  Pause,
  Play,
} from 'lucide-react';
import { Mark } from '../components';

const modes = [
  ['preview', 'Preview', Globe],
  ['files', 'Files', FileText],
  ['code', 'Code', Code2],
  ['more', 'More', Layers],
] as const;
type Tools = {
  tab: string;
  change: (mode: string) => void;
  device: string;
  resize: (size: string) => void;
  page?: string;
  pages: string[];
  navigate: (path: string) => void;
  url: string;
  refresh: () => void;
  invite: () => void;
  publish: () => void;
  media: boolean;
};
function PageChooser({ page, pages, navigate }: Pick<Tools, 'page' | 'pages' | 'navigate'>) {
  const [query, setQuery] = useState('');
  const panel = useRef<HTMLDetailsElement>(null);
  const label = (path?: string) => (path === 'index.html' ? 'Homepage' : path || 'Preview');
  const address = (path: string) => (path === 'index.html' ? '/' : '/' + path);
  const matches = pages.filter((path) =>
    (label(path) + ' ' + address(path)).toLowerCase().includes(query.toLowerCase().trim()),
  );
  function close() {
    if (panel.current) {
      panel.current.open = false;
      panel.current.querySelector('summary')?.focus();
    }
  }
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (panel.current?.open && !panel.current.contains(e.target as Node))
        panel.current.open = false;
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  function pick(path: string) {
    navigate(path);
    close();
  }
  if (!page) return <span>Homepage</span>;
  return (
    <details
      ref={panel}
      className="path-chooser"
      onToggle={(e) => {
        if (e.currentTarget.open) {
          setQuery('');
          e.currentTarget.querySelector('input')?.focus();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
      }}
    >
      <summary aria-label="Preview page">
        <span>{label(page)}</span>
        <ChevronDown />
      </summary>
      <div>
        <input
          placeholder="Search pages"
          aria-label="Search pages"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches.length) pick(matches[0]);
          }}
        />
        {matches.map((path) => (
          <button
            key={path}
            aria-current={page === path ? 'page' : undefined}
            onClick={() => pick(path)}
          >
            {path === page && <Check />}
            <span>{address(path)}</span>
          </button>
        ))}
        {!matches.length && <p>No matching pages</p>}
      </div>
    </details>
  );
}
export function PreviewTools({
  tab,
  change,
  device,
  resize,
  page,
  pages,
  navigate,
  url,
  refresh,
  invite,
  publish,
  media,
}: Tools) {
  const active = tab === 'runs' ? 'more' : tab;
  const Screen = device === 'mobile' ? Smartphone : device === 'tablet' ? Tablet : Monitor;
  return (
    <div className="preview-toolbar">
      {media ? (
        <strong>Generated media</strong>
      ) : (
        <>
          <div className="preview-modes" role="group" aria-label="Workspace views">
            {modes.map(([id, label, Icon]) => (
              <button
                key={id}
                className={active === id ? 'selected' : ''}
                onClick={() => change(id)}
                aria-pressed={active === id}
                aria-label={label}
                title={label}
              >
                <Icon />
                {active === id && <span>{label}</span>}
              </button>
            ))}
          </div>
          {tab === 'preview' && (
            <div className="preview-tools">
              <Choice
                className="device-control"
                label="Preview device size"
                value={device}
                change={resize}
                options={[
                  ['desktop', 'Desktop'],
                  ['tablet', 'Tablet'],
                  ['mobile', 'Mobile'],
                ]}
              >
                <Screen />
              </Choice>
              <div className="address">
                <button
                  aria-label="Refresh preview"
                  title="Refresh preview"
                  disabled={!page}
                  onClick={refresh}
                >
                  <RefreshCw />
                </button>
                <PageChooser page={page} pages={pages} navigate={navigate} />
              </div>
              {page ? (
                <a
                  title="Open preview in a new tab"
                  aria-label="Open preview in a new tab"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink />
                </a>
              ) : (
                <button disabled aria-label="Open preview in a new tab">
                  <ExternalLink />
                </button>
              )}
            </div>
          )}
          {tab !== 'preview' && (
            <>
              <strong className="view-title">
                {tab === 'runs' ? 'Run history' : modes.find((m) => m[0] === tab)?.[1]}
              </strong>
              <button onClick={() => change('preview')} aria-label="Close view">
                <X />
              </button>
            </>
          )}
        </>
      )}
      {(tab === 'preview' || media) && (
        <div className="studio-actions">
          <button onClick={invite} aria-label="Share project" title="Share project">
            <UserPlus />
          </button>
          <Link to="/pricing" aria-label="Compare plans" title="Compare plans">
            <Zap fill="currentColor" />
          </Link>
          {!media && (
            <button onClick={publish} title="Publish to project" aria-label="Publish to project">
              <Upload />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
const tips = [
  [
    'Preview on any device',
    'Use the screen menu to check the layout on a phone, tablet or desktop.',
  ],
  ['Work with your files', 'Open Files to inspect a change or edit a file by hand.'],
  [
    'Follow the build',
    'Open More, then Runs, to see which steps have finished and which are still running.',
  ],
  [
    'Talk through a change',
    'Switch from Build to Discuss to ask a question before editing your site.',
  ],
];
export function PreviewTips() {
  const [slide, setSlide] = useState(0),
    [paused, setPaused] = useState(
      () =>
        localStorage.getItem('runly-reduce-motion') === 'yes' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(() => setSlide((slide + 1) % tips.length), 6500);
    return () => clearTimeout(id);
  }, [slide, paused]);
  return (
    <div className="preview-tips">
      <Mark />
      <section>
        <div key={slide}>
          <h3>{tips[slide][0]}</h3>
          <p>{tips[slide][1]}</p>
        </div>
        <nav aria-label="Preview tips">
          {tips.map(([title], i) => (
            <button
              key={title}
              aria-label={title}
              aria-current={slide === i}
              onClick={() => {
                setSlide(i);
                setPaused(true);
              }}
            >
              <i />
            </button>
          ))}
          <button
            aria-label={paused ? 'Play tips' : 'Pause tips'}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
          </button>
        </nav>
      </section>
    </div>
  );
}
