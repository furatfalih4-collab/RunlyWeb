import { useState } from 'react';
import { SearchField } from '../design/SearchField';
import { Link, useSearchParams } from 'react-router-dom';
import { Wordmark, isDesktop } from './DesktopSite';

import './discovery.css';

export type Launch = {
  start: (prompt: string, kind?: 'app' | 'automation') => Promise<void>;
  busy: boolean;
  error: string;
};
const guides = [
  [
    'Create your account',
    'Use the email or social sign-in you used for the waitlist. If Runly asks you to verify your email, open the confirmation link first. Once approved, sign in with that same account.',
  ],
  [
    'Start a conversation',
    'Auto chooses Chat, Build, Image or Video from the wording of your request. Choose a mode yourself if you already know which output you want.',
    'For a first draft, try “Build a class schedule with a date picker.” To talk it through first, choose Chat and ask which details a student needs before booking.',
    'Enter sends your message. Shift and Enter add a line.',
  ],
  [
    'Choose a profile picture',
    'Open Settings from your account menu and choose one of the illustrations under Profile picture. Select Save profile. Your picture follows your account from the waitlist to the workspace.',
    'If your name is private on the waitlist, other members see your alias and a private avatar. You can still see your own picture in your account.',
  ],
  [
    'Organize a project',
    'Choose New project in the sidebar, give the folder a name and add instructions. Expand the folder and press + for an independent chat. On a phone, open Projects in the bottom bar.',
  ],
  [
    'Share context',
    'Open the project menu and select Knowledge. Upload a text file with product details or writing guidelines. Chats in this project share that material while keeping separate histories.',
  ],
  [
    'Check a build',
    'Open Preview to inspect your page. Switch between desktop and phone sizes. Open Files to find a generated document or Code to check its source.',
  ],
  [
    'Track a run',
    'Open the run history in your conversation. Check individual steps before trying a failed operation again. Stopping a run leaves the conversation in place.',
  ],
  [
    'Enable a plugin',
    'Open Plugins and read the permission on the tool’s card before enabling it. Open the plus menu in a conversation to choose which enabled tools Runly can use there.',
  ],
  [
    'Schedule a post',
    'In Automations, choose New content draft. Save it, connect a social account in Connectors, then choose Edit draft. Pick the account and time and select Schedule post to approve publishing. A draft without a schedule stays unpublished.',
  ],
];
export function Documentation() {
  const [term, search] = useState('');
  const [params, setParams] = useSearchParams();
  const topicId = (title: string) => title.toLowerCase().replaceAll(' ', '-');
  const current = guides.find((g) => topicId(g[0]) === params.get('topic')) ?? guides[0];
  const found = guides.filter((parts) =>
    parts.join(' ').toLowerCase().includes(term.toLowerCase()),
  );
  const active = found.includes(current) ? current : found[0];
  return (
    <div className="guide-reader">
      <SearchField
        label="Search documentation"
        placeholder="Search accounts, projects, previews…"
        value={term}
        onChange={search}
      />
      <nav aria-label="Documentation topics">
        {found.map((g) => (
          <button
            key={g[0]}
            aria-pressed={g === active}
            onClick={() => setParams({ topic: topicId(g[0]) })}
          >
            {g[0]}
          </button>
        ))}
      </nav>
      {active ? (
        <article key={active[0]} className="guide-article">
          <h2>{active[0]}</h2>
          {active.slice(1).map((text) => (
            <p key={text}>{text}</p>
          ))}
          <Link to="/help">Get help with this topic →</Link>
        </article>
      ) : (
        <p>No guides match this search.</p>
      )}
    </div>
  );
}
export function Landing({download}: {download:()=>void}) {
  return (
    <>
      <section className="discover-hero release-hero">
        <div className="release-intro">
          <h1>
            <Wordmark />
          </h1>
          <h2>Runly for Windows</h2>
          <p>
            Build apps and edit videos with AI
            <br />
            in one desktop workspace.
          </p>
          <div className="release-buttons">
            <button onClick={download}>{isDesktop ? 'Open workspace' : 'Download'}</button>
            <Link to="/announcement">View announcement</Link>
          </div>
        </div>
      </section>
    </>
  );
}
