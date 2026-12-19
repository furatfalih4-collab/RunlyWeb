import {
  AppWindow,
  BookOpen,
  Braces,
  BriefcaseBusiness,
  Camera,
  Compass,
  FileCode2,
  FolderClosed,
  Globe2,
  Headphones,
  History,
  Layers3,
  MessagesSquare,
  Newspaper,
  Orbit,
  Store,
  Telescope,
  Workflow,
} from 'lucide-react';

const symbols = new Map<string, typeof Globe2>([
  ['Websites', Globe2],
  ['Apps', Braces],
  ['Automations', Workflow],
  ['Projects', FolderClosed],
  ['Previews', AppWindow],
  ['Files', FileCode2],
  ['Small businesses', Store],
  ['Creators', Camera],
  ['Side projects', Compass],
  ['Documentation', BookOpen],
  ['Blog', Newspaper],
  ['Help', Headphones],
  ['What’s new', History],
  ['Community', Orbit],
  ['Discord', MessagesSquare],
  ['About', Telescope],
  ['Careers', BriefcaseBusiness],
]);

export function GuideIcon({ name }: { name: string }) {
  const Symbol = symbols.get(name) ?? Layers3;
  return <Symbol className="guide-symbol" aria-hidden="true" />;
}
