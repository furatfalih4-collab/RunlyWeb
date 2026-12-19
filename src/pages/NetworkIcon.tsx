import { Triangle, Aperture } from 'lucide-react';
const marks: Record<string, React.ReactNode> = {
  drive: <Triangle />,
  higgsfield: <Aperture />,
  instagram: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17" cy="7" r=".65" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3 3h5.8L21 21h-5.8L3 3Zm3 1.6 10.1 14.8H18L7.9 4.6Z" fillRule="evenodd" />
      <path d="m3 21 7.7-8.8M13 10l7-7" stroke="currentColor" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M12 4c10.5 0 11 .5 11 8s-.5 8-11 8-11-.5-11-8 0.5-8 11-8ZM10 8v8l6-4Z"
      />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M14 22v-9h3l.5-3.6H14V7.1c0-1.1.4-1.8 2-1.8h1.8V2.2L15.1 2C12 2 10 3.9 10 7v2.4H7V13h3v9Z" />
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="5" cy="5" r="2.1" />
      <path d="M3 9h4v12H3zm6 0h3.8v1.7c.6-1 1.9-2 3.9-2 3.3 0 4.3 2.1 4.3 5.2V21h-4v-6.4c0-1.6-.5-2.4-1.9-2.4s-2.1 1-2.1 2.6V21H9Z" />
    </svg>
  ),
};
export function NetworkIcon({ name }: { name: string }) {
  return marks[name] ?? null;
}
