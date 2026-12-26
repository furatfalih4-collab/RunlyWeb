const base = '/studios/';

/** App windows and wide art ship in two sizes; the browser picks by screen. */
export function Shot({
  name,
  alt = '',
  sizes = '(max-width: 920px) 94vw, 60vw',
  eager = false,
  urgent = eager,
  className,
}: {
  name: string;
  alt?: string;
  sizes?: string;
  eager?: boolean;
  urgent?: boolean;
  className?: string;
}) {
  const app = name.startsWith('app-');
  const [small, large, height] = app ? [1580, 3160, 1976] : [1200, 3000, 1200];
  return (
    <img
      className={className}
      src={base + name + '.webp'}
      srcSet={base + name + '-small.webp ' + small + 'w, ' + base + name + '.webp ' + large + 'w'}
      sizes={sizes}
      width={large}
      height={height}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={urgent ? 'high' : undefined}
      decoding="async"
      draggable={false}
    />
  );
}

/** Afterburn is dark in both appearances. */
const nightOnly = (name: string) => name.startsWith('afterburn');

/**
 * A window of the real desktop app, in the appearance the page has. The other
 * picture is not displayed, so a lazy browser never downloads it.
 */
export function AppShot({
  name,
  night = nightOnly(name),
  eager,
  className = '',
  ...shot
}: Parameters<typeof Shot>[0] & { night?: boolean }) {
  if (night) return <Shot {...shot} name={'app-' + name + '-dark'} {...{ eager, className }} />;
  return (
    <>
      {(['light', 'dark'] as const).map((time) => (
        <Shot
          {...shot}
          key={time}
          name={'app-' + name + '-' + time}
          className={className + ' in-' + time}
          urgent={eager}
        />
      ))}
    </>
  );
}

/** A close view of one part of a window, in the coordinates of a 1580px capture. */
export function Detail({
  name,
  at: [x, y, width, height],
  alt,
}: {
  name: string;
  at: [number, number, number, number];
  alt: string;
}) {
  return (
    <div
      className="detail"
      role="img"
      aria-label={alt}
      style={{ aspectRatio: width + '/' + height }}
    >
      {(nightOnly(name) ? ['dark'] : ['light', 'dark']).map((time, _, times) => (
        <img
          key={time}
          className={times.length > 1 ? 'in-' + time : undefined}
          src={base + 'app-' + name + '-' + time + '.webp'}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          style={{
            width: (1580 / width) * 100 + '%',
            left: (-x / width) * 100 + '%',
            top: (-y / height) * 100 + '%',
          }}
        />
      ))}
    </div>
  );
}
