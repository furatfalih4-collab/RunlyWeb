import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export function Choice({
  label,
  value,
  options,
  change,
  children,
  className = 'choice-button',
  menuClass,
}: {
  label: string;
  value: string;
  options: [string, string, string?, boolean?][];
  change: (value: string) => void;
  children?: ReactNode;
  className?: string;
  menuClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const target = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    id = useId();
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = target.current!,
      box = panel.current!;
    if (box.showPopover && !box.matches(':popover-open')) box.showPopover();
    function place() {
      const r = anchor.getBoundingClientRect();
      const h = window.innerHeight,
        w = window.innerWidth;
      const above = r.top > h - r.bottom && h - r.bottom < box.scrollHeight + 24;
      box.style.maxHeight = Math.max(60, Math.min(360, (above ? r.top : h - r.bottom) - 18)) + 'px';
      box.style.left =
        Math.max(
          8,
          Math.min(w - box.offsetWidth - 8, r.left < 260 ? r.left : r.right - box.offsetWidth),
        ) + 'px';
      box.style.top = (above ? r.top - 7 - box.offsetHeight : r.bottom + 7) + 'px';
    }
    function outside(e: Event) {
      if (!anchor.contains(e.target as Node) && !box.contains(e.target as Node)) setOpen(false);
    }
    place();
    (
      box.querySelector<HTMLElement>('[aria-selected=true]:enabled') ||
      box.querySelector<HTMLElement>('button:enabled') ||
      (box.firstElementChild as HTMLElement)
    )?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  return (
    <>
      <button
        type="button"
        ref={target}
        className={className}
        aria-label={label}
        aria-controls={open ? id : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {children ?? options.find(([key]) => key === value)?.[1]}
        <ChevronDown size={14} />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            ref={panel}
            popover="manual"
            role="listbox"
            aria-label={label}
            className={menuClass ? 'choice-list ' + menuClass : 'choice-list'}
            data-still={localStorage.getItem('runly-reduce-motion') === 'yes'}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || e.key === 'Tab') {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  e.preventDefault();
                }
                setOpen(false);
                target.current?.focus();
                return;
              }
              const items = Array.from(
                  panel.current!.querySelectorAll<HTMLButtonElement>('button:enabled'),
                ),
                i = items.indexOf(document.activeElement as HTMLButtonElement);
              const next = (
                { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 } as Record<
                  string,
                  number
                >
              )[e.key];
              if (next !== undefined) {
                e.preventDefault();
                items[(next + items.length) % items.length]?.focus();
              }
            }}
          >
            {options.map(([key, title, hint, disabled]) => (
              <button
                type="button"
                role="option"
                disabled={disabled}
                key={key}
                tabIndex={-1}
                aria-label={title}
                aria-selected={key === value}
                onClick={() => {
                  setOpen(false);
                  target.current?.focus({ preventScroll: true });
                  change(key);
                }}
              >
                <span>
                  {title}
                  {hint && <small>{hint}</small>}
                </span>
                {key === value && <Check size={16} />}
              </button>
            ))}
          </div>,
          target.current?.closest('dialog') ?? document.body,
        )}
    </>
  );
}
export const modes: [string, string, string?][] = [
  ['auto', 'Auto', 'Choose Chat, Build, Image or Video from your prompt'],
  ['agent', 'Build', 'Create or edit files'],
  ['chat', 'Chat', 'Talk through an idea'],
  ['image', 'Image', 'Generate a still image'],
  ['video', 'Video', 'Generate a short clip'],
];
