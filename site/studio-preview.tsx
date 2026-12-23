import './studio-preview.css';
import { Shot } from './shots';

type Studio = 'afterburn' | 'prism' | 'runtime';

// Captures of the Windows build, all made with the same sample project.
export function StudioPreview({ studio, active }: { studio: Studio; active: boolean }) {
  return (
    <span className="studio-preview" data-active={active}>
      <Shot name={studio + '-window'} />
    </span>
  );
}
