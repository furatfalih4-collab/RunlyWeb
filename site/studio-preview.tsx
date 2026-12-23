import './studio-preview.css';

type Studio = 'afterburn' | 'prism' | 'runtime';

// Screenshots from the Windows build, captured with the same sample project.
// Keep the previous screen mounted while fading between tabs.
export function StudioPreview({ studio, active }: { studio: Studio; active?: boolean }) {
  return (
    <img
      className="studio-preview"
      data-active={active}
      src={'/studios/' + studio + '-window.webp'}
      alt=""
      width="1600"
      height="1000"
      loading={active === undefined ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
    />
  );
}
