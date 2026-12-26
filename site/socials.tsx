import type { ReactNode } from 'react';

/** Runly's accounts. Change one here and it changes everywhere on the site. */
export const socials: Array<{
  name: string;
  handle: string;
  url: string;
  about: string;
  icon: ReactNode;
}> = [
  {
    name: 'Discord',
    handle: 'Join the server',
    url: 'https://discord.gg/gzq6wqXT36',
    about: 'Ask a question, report a bug or show what you made.',
    icon: (
      <path
        fillRule="evenodd"
        d="M5 4.9Q7 4 9 3.7l.7 1.5a17 17 0 0 1 4.6 0l.7-1.5q2 .3 4 1.2 3.6 5 3.6 12.1-2.4 2.2-5.5 3l-1.3-2.1 1.8-1.1-.6-.5q-5 2.4-10 0l-.6.5 1.8 1.1L6.9 20q-3.1-.8-5.5-3Q1.4 10 5 4.9ZM6.5 12.2a1.9 2.2 0 1 0 3.8 0 1.9 2.2 0 1 0-3.8 0Zm7.2 0a1.9 2.2 0 1 0 3.8 0 1.9 2.2 0 1 0-3.8 0Z"
      />
    ),
  },
  {
    name: 'X',
    handle: '@RunlyOfficial',
    url: 'https://x.com/RunlyOfficial',
    about: 'News and short updates.',
    icon: (
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
    ),
  },
  {
    name: 'Instagram',
    handle: '@runlyofficial',
    url: 'https://www.instagram.com/runlyofficial/',
    about: 'Pictures and clips from Runly.',
    icon: (
      <path
        fillRule="evenodd"
        d="M8 2h8a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6Zm0 2.1A3.9 3.9 0 0 0 4.1 8v8A3.9 3.9 0 0 0 8 19.9h8a3.9 3.9 0 0 0 3.9-3.9V8A3.9 3.9 0 0 0 16 4.1Zm4 2.8a5.1 5.1 0 1 1 0 10.2 5.1 5.1 0 0 1 0-10.2Zm0 2.1a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.3-3.5a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z"
      />
    ),
  },
  {
    name: 'YouTube',
    handle: '@Runlyai',
    url: 'https://www.youtube.com/@Runlyai',
    about: 'Longer videos.',
    icon: (
      <path
        fillRule="evenodd"
        d="M12 4.2c8.6 0 9.6.4 10.2 2.6.4 1.6.4 8.8 0 10.4-.6 2.2-1.6 2.6-10.2 2.6s-9.6-.4-10.2-2.6c-.4-1.6-.4-8.8 0-10.4C2.4 4.6 3.4 4.2 12 4.2ZM9.8 8.6v6.8l5.9-3.4Z"
      />
    ),
  },
];
const Mark = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    {children}
  </svg>
);

/** Icons only, for the foot of a page. */
export function SocialIcons() {
  return (
    <ul className="social-icons">
      {socials.map(({ name, url, icon }) => (
        <li key={name}>
          <a href={url} target="_blank" rel="noreferrer" aria-label={`Runly on ${name}`}>
            <Mark>{icon}</Mark>
          </a>
        </li>
      ))}
    </ul>
  );
}
/** With room to say what each one is for. */
export function SocialCards() {
  return (
    <ul className="social-cards">
      {socials.map(({ name, handle, url, about, icon }) => (
        <li key={name}>
          <a href={url} target="_blank" rel="noreferrer">
            <Mark>{icon}</Mark>
            <strong>{name}</strong>
            <span>{handle}</span>
            <p>{about}</p>
          </a>
        </li>
      ))}
    </ul>
  );
}
