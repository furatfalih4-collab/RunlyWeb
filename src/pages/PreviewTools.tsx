import { Choice } from '../design/Choice';
import { useLayoutEffect, useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Maximize2,
  Minimize2,
  Check,
  Globe,
  MousePointer2,
  MessageSquareText,
  Folder,
  CheckCheck,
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

const modes = [
  ['preview', 'Preview', Globe],
  ['files', 'Files', FileText],
  ['code', 'Code', Code2],
  ['more', 'More', Layers],
] as const;
type Tools = {
  expanded: boolean;
  expand: () => void;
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
  expanded,
  expand,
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
  const toolbar = useRef<HTMLDivElement>(null);
  const before = useRef<DOMRect[]>([]);
  const animations = useRef<Animation[]>([]);
  function selectMode(mode: string) {
    const group = toolbar.current?.querySelector('.preview-modes');
    if (group) {
      before.current = [group, ...group.querySelectorAll('button')].map((el) =>
        el.getBoundingClientRect(),
      );
    }
    change(mode);
  }
  useLayoutEffect(() => {
    const root = toolbar.current,
      group = root?.querySelector('.preview-modes');
    const from = before.current;
    before.current = [];
    if (
      !root ||
      !group ||
      !from.length ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      root.closest('[data-reduce=true]')
    )
      return;
    animations.current.forEach((a) => a.cancel());
    const options = { duration: 290, easing: 'cubic-bezier(.22,.82,.24,1)' };
    const dest = [group, ...group.querySelectorAll('button')].map((el) =>
      el.getBoundingClientRect(),
    );
    const delta = from[0].left - dest[0].left;
    const slide = (el: Element, x: number) =>
      el.animate([{ translate: x + 'px 0' }, { translate: '0px 0' }], options);
    const running = [slide(group, delta)];
    group.querySelectorAll('button').forEach((btn, i) => {
      const prev = from[i + 1],
        next = dest[i + 1];
      if (!prev || !next) return;
      running.push(slide(btn, prev.left - next.left - delta));
    });
    root
      .querySelectorAll('.preview-tools,.studio-actions,.selected span,[aria-label="Close view"]')
      .forEach((el) => {
        running.push(
          el.animate(
            [
              { opacity: 0, translate: '-4px 0' },
              { opacity: 1, translate: '0px 0' },
            ],
            { ...options, duration: 220 },
          ),
        );
      });
    animations.current = running;
  }, [tab, media]);
  const active = tab === 'runs' ? 'more' : tab;
  const Screen = device === 'mobile' ? Smartphone : device === 'tablet' ? Tablet : Monitor;
  return (
    <div ref={toolbar} className="preview-toolbar" data-view={media ? 'media' : tab}>
      <button
        className="expand-view"
        aria-label={expanded ? 'Restore split view' : 'Expand preview'}
        title={expanded ? 'Restore split view (Esc)' : 'Expand preview'}
        onClick={expand}
      >
        {expanded ? <Minimize2 /> : <Maximize2 />}
      </button>
      {media ? (
        <strong>Generated media</strong>
      ) : (
        <>
          <div className="preview-modes" role="group" aria-label="Workspace views">
            {modes.map(([id, label, Icon]) => (
              <button
                key={id}
                className={active === id ? 'selected' : ''}
                onClick={() => selectMode(id)}
                aria-pressed={active === id}
                aria-label={label}
                title={label}
              >
                <Icon />
                {active === id && <span>{tab === 'runs' ? 'Run history' : label}</span>}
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
                  onClick={(e) => {
                    refresh();
                    if (
                      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
                      localStorage.getItem('runly-reduce-motion') !== 'yes'
                    )
                      e.currentTarget
                        .querySelector('svg')
                        ?.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], {
                          duration: 440,
                          easing: 'cubic-bezier(.2,.8,.22,1)',
                        });
                  }}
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
              <button onClick={() => selectMode('preview')} aria-label="Close view">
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
  ['Talk through a change', 'Use Chat to explore ideas before asking Runly to build them.'],
];
export function PreviewTips({ building }: { building: boolean }) {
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
    <div className="preview-tips" data-paused={paused}>
      <section>
        <div className="tip-stage" aria-hidden="true">
          <div className="tip-window">
            <div className="tip-bar">
              <i />
              <i />
              <i />
            </div>
            <div className="tip-landscape">
              <div className="tip-sun" />
              <div className="tip-hill" />
              <div className="tip-hill near" />
            </div>
            <div className="tip-lines">
              <b />
              <b />
              <b />
            </div>
          </div>
          <div key={slide} className="tip-symbol">
            {slide === 0 ? (
              <Smartphone />
            ) : slide === 1 ? (
              <Folder />
            ) : slide === 2 ? (
              <CheckCheck />
            ) : (
              <MessageSquareText />
            )}
          </div>
          <MousePointer2 className="tip-cursor" fill="currentColor" />
        </div>
        <span className="tip-status">
          {building ? 'Build in progress' : 'Waiting for a preview'}
        </span>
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
