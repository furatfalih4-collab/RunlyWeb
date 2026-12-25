import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { policies } from './policy-text';
import { reopenConsent } from './consent';
import { Sky } from './sky';
import { ThemeToggle } from './theme';
import { Wordmark } from './ui';

/** The header of every page that is open before the site is. The policies live in the footer. */
export function WaitlistBar() {
  return (
    <header className="waitlist-bar page-shell">
      <Wordmark />
      <nav aria-label="Main navigation">
        <NavLink to="/blog">Blog</NavLink>
        <NavLink to="/settings">Settings</NavLink>
      </nav>
      <ThemeToggle />
    </header>
  );
}

export function WaitlistFrame({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="public-wrap policy-page">
      <Sky />
      <WaitlistBar />
      <main className="page-shell" id="main-content">
        <header>
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
        </header>
        {children}
      </main>
      <footer className="waitlist-foot page-shell">
        <PolicyLinks />
      </footer>
    </div>
  );
}

export function PolicyLinks() {
  return (
    <>
      <Link to="/blog">Blog</Link>
      {policies.map(({ path, name }) => (
        <Link key={path} to={path}>
          {name}
        </Link>
      ))}
      <button type="button" onClick={reopenConsent}>
        Cookie settings
      </button>
    </>
  );
}
