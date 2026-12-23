const base = '/studios/';

/** App windows, wide art and the hero ship in two sizes; the browser picks by screen. */
export function Shot({
  name,
  alt = '',
  sizes = '(max-width: 920px) 94vw, 60vw',
  eager = false,
  className,
}: {
  name: string;
  alt?: string;
  sizes?: string;
  eager?: boolean;
  className?: string;
}) {
  const art = ['runtime', 'afterburn', 'prism'].includes(name);
  const [small, large] = art ? [1200, 3000] : [1580, 3160];
  const height = art ? 1200 : name === 'composer' ? 1703 : 1976;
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
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      draggable={false}
    />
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
      <img
        src={base + name + '.webp'}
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
    </div>
  );
}

/** The sample site itself, laid out by the width of the screen it sits in. */
export function Fieldwork() {
  return (
    <div className="fieldwork">
      <Shot name="afterburn" />
      <div className="fieldwork-bar">
        <strong>Fieldwork</strong>
        <span>Index</span>
        <span>Studio</span>
      </div>
      <div className="fieldwork-title">
        <span>Landscape studies / Vol. 01</span>
        <strong>Last Light</strong>
        <span>Illustrations from the Japanese Alps.</span>
      </div>
      <div className="fieldwork-foot">
        01 <i /> 03
      </div>
    </div>
  );
}

export function DeviceViews() {
  return (
    <div
      className="device-views"
      role="img"
      aria-label="The Fieldwork portfolio at desktop size and at phone size."
    >
      <div className="device-desktop">
        <Fieldwork />
      </div>
      <div className="device-phone">
        <Fieldwork />
      </div>
    </div>
  );
}
