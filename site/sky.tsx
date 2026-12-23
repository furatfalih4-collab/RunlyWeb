import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const clouds = [
  ['puff', 'far puff-high'],
  ['puff', 'mid puff-low'],
  ['left', 'near bank-left'],
  ['right', 'near bank-right'],
] as const;

/** Four renders of real cloud volumes, layered from far to near. */
export function Clouds() {
  return clouds.map(([image, place]) => (
    <div className={'cloud ' + place} key={place}>
      <img src={'/landing/cloud-' + image + '.webp'} alt="" draggable={false} />
    </div>
  ));
}

/** The sky behind a page. CSS drifts each cloud; the pointer and scroll position add depth. */
export function Sky() {
  const sky = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scene = sky.current?.parentElement;
    if (!scene) return;
    const allowed = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    function look(event: PointerEvent) {
      if (!allowed.matches || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        // The hero is the only place the depth is visible.
        if (scrollY > innerHeight) return;
        scene!.style.setProperty('--look-x', (event.clientX / innerWidth - 0.5).toFixed(3));
        scene!.style.setProperty('--look-y', (event.clientY / innerHeight - 0.5).toFixed(3));
      });
    }
    window.addEventListener('pointermove', look, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', look);
    };
  }, []);
  return (
    <div className="sky" ref={sky} aria-hidden>
      <Clouds />
    </div>
  );
}

/**
 * Every [data-reveal] element has a CSS entrance, so the page works without
 * JavaScript. This holds the ones below the fold until they scroll into view.
 */
export function useReveal(container: RefObject<HTMLElement | null>, page: string) {
  useLayoutEffect(() => {
    const items = container.current?.querySelectorAll<HTMLElement>('[data-reveal]') ?? [];
    const observer = new IntersectionObserver(
      (entries) => {
        let order = 0;
        for (const { target, isIntersecting, boundingClientRect } of entries) {
          // Also release anything an anchor link or a fast scroll jumped past.
          if (!isIntersecting && boundingClientRect.top > 0) continue;
          const item = target as HTMLElement;
          item.style.setProperty('--reveal-delay', order++ * 80 + 'ms');
          item.dataset.revealState = 'in';
          observer.unobserve(item);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    for (const item of items) {
      if (item.getBoundingClientRect().top < innerHeight) continue;
      item.dataset.revealState = 'wait';
      observer.observe(item);
    }
    return () => {
      observer.disconnect();
      for (const item of items) delete item.dataset.revealState;
    };
  }, [container, page]);
}
