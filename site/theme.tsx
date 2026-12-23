import { Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { useGlide } from './motion';

type Theme = 'light' | 'dark';
const key = 'runly-theme';
const listeners = new Set<() => void>();
const root = () => document.documentElement;
const read = (): Theme => (root().dataset.theme === 'dark' ? 'dark' : 'light');

function saved() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
/** Fetch the other sky before it is needed, so the switch never shows an empty one. */
function preload() {
  const time = read() === 'dark' ? '' : '-night';
  for (const deck of ['near', 'far']) new Image().src = '/landing/cloud-' + deck + time + '.webp';
}
function apply(theme: Theme) {
  root().dataset.theme = theme;
  for (const listener of listeners) listener();
}

/** public/theme.js picks the first appearance; this keeps following the system until someone chooses. */
function subscribe(listener: () => void) {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const follow = () => {
    if (!saved()) apply(system.matches ? 'dark' : 'light');
  };
  listeners.add(listener);
  system.addEventListener('change', follow);
  return () => {
    listeners.delete(listener);
    system.removeEventListener('change', follow);
  };
}

/** Settings offers the full choice, including following the system. */
export function ThemeChoice() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => 'light');
  const [auto, setAuto] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => setAuto(!saved()), [theme]);
  const choice = auto ? 'auto' : theme;
  useGlide(track, choice);
  function choose(next: Theme | 'auto') {
    try {
      if (next === 'auto') localStorage.removeItem(key);
      else localStorage.setItem(key, next);
    } catch {
      /* The choice still applies to this visit. */
    }
    setAuto(next === 'auto');
    const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    apply(next === 'auto' ? system : next);
  }
  return (
    <div className="segments" role="group" aria-label="Appearance" ref={track}>
      <span className="glide" aria-hidden />
      {(
        [
          ['light', 'Light'],
          ['dark', 'Dark'],
          ['auto', 'Auto'],
        ] as const
      ).map(([value, name]) => (
        <button
          type="button"
          key={value}
          aria-pressed={value === choice}
          onClick={() => choose(value)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => 'light');
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next = theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(key, next);
    } catch {
      /* The choice still applies to this visit. */
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || !document.startViewTransition) return apply(next);
    // Night spreads out from the button.
    const box = event.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const change = document.startViewTransition(() => apply(next));
    change.ready
      .then(() =>
        root().animate(
          {
            clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`],
          },
          {
            duration: 700,
            easing: 'cubic-bezier(0.4, 0, 0.1, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        ),
      )
      .catch(() => {
        /* A second press skips the first animation. The theme is already set. */
      });
  }
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-pressed={theme === 'dark'}
      aria-label="Night theme"
      onPointerEnter={preload}
      onFocus={preload}
      onClick={toggle}
    >
      <Sun size={18} aria-hidden />
      <Moon size={18} aria-hidden />
    </button>
  );
}
