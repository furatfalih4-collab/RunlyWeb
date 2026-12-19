import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Trash2, X } from 'lucide-react';
import type { PlayerRef } from '@remotion/player';
import type { Timeline } from '../../shared/edit';

type Props = {
  area: RefObject<HTMLDivElement | null>;
  player: RefObject<PlayerRef | null>;
  timeline: Timeline;
  remove: (ids: Set<string>) => void;
  busy: boolean;
};
export function TimelineSelection({ area, player, timeline, remove, busy }: Props) {
  const rect = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  const selected = useRef(new Set<string>());
  const removeRef = useRef(remove);
  useLayoutEffect(() => {
    removeRef.current = remove;
  });
  function clear() {
    selected.current.clear();
    setCount(0);
    area.current
      ?.querySelectorAll('[data-picked]')
      .forEach((el) => el.removeAttribute('data-picked'));
  }
  useLayoutEffect(() => {
    const grid = area.current,
      box = rect.current,
      scroll = grid?.parentElement;
    if (!grid || !box || !scroll) return;
    clear();
    if (busy) return;
    const all = () => Array.from(grid.querySelectorAll<HTMLElement>('[data-item]'));
    const update = (picked: Set<string>) => {
      selected.current = picked;
      for (const item of all()) item.toggleAttribute('data-picked', picked.has(item.dataset.item!));
      setCount(picked.size);
    };
    let frame = 0,
      prevent = false;
    let drag:
      | {
          id: number;
          x: number;
          y: number;
          px: number;
          py: number;
          active: boolean;
          initial: Set<string>;
          targets: { id: string; x: number; y: number; right: number; bottom: number }[];
        }
      | undefined;
    function paint() {
      if (!drag?.active) return;
      const outer = scroll!.getBoundingClientRect();
      const dx = drag.px < outer.left + 18 ? -12 : drag.px > outer.right - 18 ? 12 : 0;
      const dy = drag.py < outer.top + 14 ? -8 : drag.py > outer.bottom - 14 ? 8 : 0;
      if (dx || dy) scroll!.scrollBy(dx, dy);
      const r = grid!.getBoundingClientRect();
      const x = Math.max(0, Math.min(r.width, drag.px - r.left)),
        y = Math.max(0, Math.min(r.height, drag.py - r.top));
      const left = Math.min(x, drag.x),
        top = Math.min(y, drag.y),
        right = Math.max(x, drag.x),
        bottom = Math.max(y, drag.y);
      Object.assign(box!.style, {
        display: 'block',
        transform: 'translate3d(' + left + 'px,' + top + 'px,0)',
        width: right - left + 'px',
        height: bottom - top + 'px',
      });
      const picked = new Set(drag.initial);
      for (const target of drag.targets)
        if (target.right >= left && target.x <= right && target.bottom >= top && target.y <= bottom)
          picked.add(target.id);
      update(picked);
      if (dx || dy) frame = requestAnimationFrame(paint);
    }
    function down(e: PointerEvent) {
      prevent = false;
      if (
        e.button !== 0 ||
        !e.isPrimary ||
        !(e.target instanceof Element) ||
        e.target.closest('.film-ruler,.fx-edge,.selection-actions,.beat-mark')
      )
        return;
      if (e.pointerType === 'touch' && !e.shiftKey) return;
      const r = grid!.getBoundingClientRect();
      const targets = all().map((el) => {
        const b = el.getBoundingClientRect();
        return {
          id: el.dataset.item!,
          x: b.left - r.left,
          y: b.top - r.top,
          right: b.right - r.left,
          bottom: b.bottom - r.top,
        };
      });
      drag = {
        id: e.pointerId,
        x: e.clientX - r.left,
        y: e.clientY - r.top,
        px: e.clientX,
        py: e.clientY,
        initial: new Set(e.shiftKey || e.ctrlKey || e.metaKey ? selected.current : []),
        active: false,
        targets,
      };
    }
    function move(e: PointerEvent) {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.active) {
        if (Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 4) return;
        drag.active = true;
        player.current?.pause();
        grid!.setPointerCapture(e.pointerId);
      }
      drag.px = e.clientX;
      drag.py = e.clientY;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    }
    function end(e: PointerEvent) {
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.active) {
        prevent = true;
        if (e.type === 'pointercancel') update(drag.initial);
        else {
          drag.px = e.clientX;
          drag.py = e.clientY;
          cancelAnimationFrame(frame);
          paint();
        }
      }
      cancelAnimationFrame(frame);
      box!.style.display = 'none';
      drag = undefined;
    }
    function click(e: MouseEvent) {
      if (prevent && e.detail) {
        e.stopPropagation();
        e.preventDefault();
        prevent = false;
        return;
      }
      const id = (e.target as Element).closest<HTMLElement>('[data-item]')?.dataset.item;
      if (id && (e.ctrlKey || e.metaKey || e.shiftKey)) {
        e.stopPropagation();
        e.preventDefault();
        const next = new Set(selected.current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        update(next);
      } else if (!(e.target as Element).closest('.selection-actions'))
        update(new Set(id ? [id] : []));
    }
    function keys(e: KeyboardEvent) {
      if ((e.target as Element)?.closest?.('textarea,input,select,[contenteditable=true]')) return;
      if (e.key === 'Escape') {
        drag = undefined;
        box!.style.display = 'none';
        update(new Set());
        return;
      }
      if (!selected.current.size) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeRef.current(new Set(selected.current));
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        update(new Set(all().map((el) => el.dataset.item!)));
      }
    }
    function outside(e: PointerEvent) {
      if (selected.current.size && !grid!.contains(e.target as Node)) update(new Set());
    }
    grid.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    grid.addEventListener('click', click, true);
    document.addEventListener('keydown', keys);
    document.addEventListener('pointerdown', outside);
    return () => {
      cancelAnimationFrame(frame);
      box.style.display = 'none';
      grid.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      grid.removeEventListener('click', click, true);
      document.removeEventListener('keydown', keys);
      document.removeEventListener('pointerdown', outside);
    };
  }, [area, busy, timeline, player]);
  return (
    <>
      <div ref={rect} className="marquee" />
      {count > 1 && (
        <div className="selection-actions">
          <span>{count} selected</span>
          <button aria-label="Delete selection" onClick={() => remove(new Set(selected.current))}>
            <Trash2 />
          </button>
          <button aria-label="Clear selection" onClick={clear}>
            <X />
          </button>
        </div>
      )}
    </>
  );
}
