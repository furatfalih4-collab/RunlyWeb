import { BookOpen, Briefcase, Code2, Compass, Folder, Layers } from 'lucide-react';
import type { ProjectIconName } from '../../shared/types';

const icons = {
  folder: Folder,
  book: BookOpen,
  briefcase: Briefcase,
  code: Code2,
  compass: Compass,
  layers: Layers,
};
export function ProjectIcon({ name }: { name?: ProjectIconName }) {
  const Icon = name ? icons[name] || Folder : Folder;
  return <Icon aria-hidden="true" />;
}
