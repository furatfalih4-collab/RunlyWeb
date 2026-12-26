import './studio-preview.css';
import { AppShot } from './shots';

type Studio = 'afterburn' | 'prism' | 'runtime';

// Captures of the desktop app with two sample projects.
export function StudioPreview({ studio, active }: { studio: Studio; active: boolean }) {
  return (
    <span className="studio-preview" data-active={active}>
      <AppShot name={studio} />
    </span>
  );
}
