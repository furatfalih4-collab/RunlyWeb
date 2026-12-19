import { useEffect, useRef, useState, type RefObject } from 'react';

export function useStudioSplit(
  studio: RefObject<HTMLDivElement | null>,
  visible: boolean,
  chatId?: string,
) {
  const [wide, setWide] = useState(false);
  const [ratio, setRatio] = useState(() => Number(localStorage.getItem('runly:split')) || 0);
  const frame = useRef(0);
  useEffect(() => {
    setWide(false);
  }, [chatId, visible]);
  useEffect(() => {
    if (!wide) return;
    function exit(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open],:popover-open')
      )
        setWide(false);
    }
    window.addEventListener('keydown', exit);
    return () => window.removeEventListener('keydown', exit);
  }, [wide]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function update(x: number) {
    const root = studio.current!;
    const bounds = root.getBoundingClientRect();
    const value =
      Math.round(
        (1000 * Math.max(320, Math.min(bounds.width - 390, x - bounds.left))) / bounds.width,
      ) / 10;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setRatio(value));
    return value;
  }
  function reset() {
    localStorage.removeItem('runly:split');
    setRatio(0);
  }
  function save(value: number) {
    const width = studio.current?.clientWidth || 1200;
    const next = Math.max(15, 32000 / width, Math.min(80, 100 - 39000 / width, value));
    cancelAnimationFrame(frame.current);
    setRatio(next);
    localStorage.setItem('runly:split', String(next));
  }
  return {
    wide,
    ratio: ratio || 36,
    custom: ratio > 0,
    toggle: () => setWide(!wide),
    handle: (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize preview"
        aria-valuemin={15}
        aria-valuemax={80}
        aria-valuenow={ratio || 36}
        className="studio-divider"
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          studio.current!.dataset.resizing = 'true';
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e.clientX);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) save(update(e.clientX));
        }}
        onLostPointerCapture={() => {
          if (studio.current) delete studio.current.dataset.resizing;
        }}
        onDoubleClick={() => reset()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            save((ratio || 36) + (e.key === 'ArrowLeft' ? -3 : 3));
          }
          if (e.key === 'Enter') setWide(true);
          if (e.key === 'Home') reset();
        }}
      />
    ),
  };
}
