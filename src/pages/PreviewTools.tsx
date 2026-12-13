import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
  Download,
  Plus,
  Pause,
  Play,
} from 'lucide-react';
import { Mark } from '../components';

const modes = [
  ['preview', 'Preview', Globe],
  ['files', 'Files', FileText],
  ['code', 'Code', Code2],
  ['runs', 'Runs', Layers],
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
  download?: () => void;
  create?: () => void;
  media: boolean;
};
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
  download,
  create,
  media,
}: Tools) {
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
                className={tab === id ? 'selected' : ''}
                onClick={() => change(id)}
                aria-pressed={tab === id}
                aria-label={label}
                title={label}
              >
                <Icon />
                {tab === id && <span>{label}</span>}
              </button>
            ))}
          </div>
          {tab === 'preview' && (
            <div className="preview-tools">
              <label className="device-control" title="Preview device size">
                <Screen />
                <select
                  aria-label="Preview device size"
                  value={device}
                  onChange={(e) => resize(e.target.value)}
                >
                  <option value="desktop">Desktop</option>
                  <option value="tablet">Tablet</option>
                  <option value="mobile">Mobile</option>
                </select>
              </label>
              <div className="address">
                <button
                  aria-label="Refresh preview"
                  title="Refresh preview"
                  disabled={!page}
                  onClick={refresh}
                >
                  <RefreshCw />
                </button>
                <label>
                  <span>{page === 'index.html' ? 'Homepage' : page || 'Preview'}</span>
                  {pages.length > 1 && (
                    <>
                      <ChevronDown />
                      <select
                        aria-label="Preview page"
                        value={page}
                        onChange={(e) => navigate(e.target.value)}
                      >
                        {pages.map((path) => (
                          <option value={path} key={path}>
                            {path === 'index.html' ? 'Homepage' : path}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </label>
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
          {(tab === 'files' || tab === 'code') && create && (
            <button onClick={create} title="New file" aria-label="New file">
              <Plus />
            </button>
          )}
        </>
      )}
      <div className="studio-actions">
        <button onClick={invite} aria-label="Share project" title="Share project">
          <UserPlus />
        </button>
        <Link to="/usage" aria-label="Usage and billing" title="Usage and billing">
          <Zap fill="currentColor" />
        </Link>
        {download && (
          <button onClick={download} title="Export source files" aria-label="Export source files">
            <Download />
          </button>
        )}
      </div>
    </div>
  );
}
const tips = [
  [
    'Preview on any device',
    'Use the screen menu to check the layout on a phone, tablet or desktop.',
  ],
  ['Work with your files', 'Open Files to inspect a change or edit a file by hand.'],
  ['Follow the build', 'Open Runs to see which steps have finished and which are still running.'],
  [
    'Talk through a change',
    'Switch from Build to Discuss to ask a question before editing your site.',
  ],
];
export function PreviewTips() {
  const [slide, setSlide] = useState(0),
    [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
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
