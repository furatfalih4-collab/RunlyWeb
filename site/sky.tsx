import { useLayoutEffect, type RefObject } from 'react';

const clouds = ['puff-3', 'puff-1', 'puff-2', 'puff-4', 'bank-left', 'bank-right'];

/** Renders of real cloud volumes. CSS sails them across the sky; nothing follows the pointer. */
export function Clouds() {
  return (
    <>
      <span className="stars" />
      <span className="moon" />
      {clouds.map((place) => (
        <span className={'cloud ' + place} key={place} />
      ))}
    </>
  );
}

/** The sky behind a page: blue by day, stars and a moon at night. */
export function Sky() {
  return (
    <div className="sky" aria-hidden>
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
