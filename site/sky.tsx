import { useLayoutEffect, type RefObject } from 'react';

/** Two decks of cloud, the distant one first. CSS drifts each at its own pace; nothing follows the pointer. */
export function Clouds() {
  return (
    <>
      <span className="stars" />
      <span className="deck-far" />
      <span className="deck-near" />
    </>
  );
}

/** The sky behind a page: blue by day, stars at night. */
export function Sky() {
  return (
    <div className="sky" aria-hidden>
      <Clouds />
      <span className="garland" />
      <span className="snowfall" />
      <span className="snowfall near" />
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
