import { useEffect, useLayoutEffect, type RefObject } from 'react';

const current = '[aria-selected="true"], [aria-pressed="true"], [aria-current="page"]';

/**
 * Slides one highlight behind the current choice, and behind whatever the
 * pointer is over when `follow` is set. It is measured from the real control,
 * so it works in rows, columns and at any size, and never leaves its track.
 * Render <span className="glide" aria-hidden /> inside the container.
 */
export function useGlide(
  container: RefObject<HTMLElement | null>,
  choice: unknown,
  follow = false,
) {
  useLayoutEffect(() => {
    const track = container.current;
    if (!track) return;
    let shown: HTMLElement | null = null;
    function place(target: HTMLElement | null, still = false) {
      if (!track) return;
      shown = target;
      if (!target || !target.offsetWidth) {
        delete track.dataset.glide;
        return;
      }
      const { offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight } = target;
      const before = Number.parseFloat(track.style.getPropertyValue('--glide-left')) || 0;
      const above = Number.parseFloat(track.style.getPropertyValue('--glide-top')) || 0;
      const jump = still || !track.dataset.glide;
      if (jump) track.dataset.still = '';
      track.dataset.toward = left > before || top > above ? 'end' : 'start';
      const edges = {
        left,
        top,
        right: track.clientWidth - left - offsetWidth,
        bottom: track.clientHeight - top - offsetHeight,
      };
      for (const [edge, value] of Object.entries(edges))
        track.style.setProperty('--glide-' + edge, value + 'px');
      if (jump) {
        void track.offsetWidth;
        delete track.dataset.still;
      }
      track.dataset.glide = 'on';
    }
    const active = () => track.querySelector<HTMLElement>(current);
    place(active());
    const resize = new ResizeObserver(() => place(shown, true));
    resize.observe(track);
    function over(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return;
      const target = (event.target as Element).closest<HTMLElement>('a, button');
      if (target && target !== shown) place(target);
    }
    const leave = () => place(active());
    if (follow) {
      track.addEventListener('pointerover', over);
      track.addEventListener('pointerleave', leave);
    }
    return () => {
      resize.disconnect();
      track.removeEventListener('pointerover', over);
      track.removeEventListener('pointerleave', leave);
    };
  }, [container, choice, follow]);
}

/**
 * Reports where the pointer is inside the nearest lit or tilting surface.
 * One listener serves the page; CSS turns the position into light and depth.
 */
export function usePointerDepth() {
  useEffect(() => {
    const allowed = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    let last: HTMLElement | null = null;
    function rest(surface: HTMLElement | null) {
      surface?.style.removeProperty('--tilt-x');
      surface?.style.removeProperty('--tilt-y');
    }
    function move(event: PointerEvent) {
      if (!allowed.matches || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const target = event.target instanceof Element ? event.target : null;
        const surface =
          target?.closest<HTMLElement>('.btn, .release-button, .intro-news, [data-tilt]') ?? null;
        if (surface !== last) rest(last);
        last = surface;
        if (!surface) return;
        const box = surface.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width;
        const y = (event.clientY - box.top) / box.height;
        surface.style.setProperty('--light-x', (x * 100).toFixed(1) + '%');
        surface.style.setProperty('--light-y', (y * 100).toFixed(1) + '%');
        surface.style.setProperty('--tilt-x', (x - 0.5).toFixed(3));
        surface.style.setProperty('--tilt-y', (y - 0.5).toFixed(3));
      });
    }
    function out() {
      rest(last);
      last = null;
    }
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', out);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', out);
    };
  }, []);
}
