import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useGlide } from './motion';
import { PolicyLinks } from './waitlist-frame';
import { SocialIcons } from './socials';
import { ThemeToggle } from './theme';
import { Wordmark } from './ui';

const pages = [
  ['/product', 'Product', 'See a project made in Runly'],
  ['/software', 'Software', 'Composer, live preview and editors'],
  ['/pricing', 'Pricing', 'Start free, upgrade for AI'],
  ['/download', 'Download', 'Get the desktop app'],
  ['/docs', 'Docs', 'Guides for every part of Runly'],
  ['/support', 'Support', 'Answers and account help'],
] as const;

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const location = useLocation();
  useGlide(nav, location.pathname, true);
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    const update = () => setScrolled(scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  // The full-screen menu only exists on narrow windows.
  useEffect(() => {
    const wide = matchMedia('(min-width: 921px)');
    const close = () => setOpen(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);
  return (
    <header
      className="landing-header"
      data-scrolled={scrolled}
      data-open={open}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="nav-shell">
        <Wordmark />
        <button
          type="button"
          className="menu-toggle"
          ref={toggle}
          aria-controls="product-nav"
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          <span />
          <span />
          <span />
        </button>
        <div className={open ? 'menu-screen cloud-floor menu-open' : 'menu-screen cloud-floor'}>
          <nav
            id="product-nav"
            ref={nav}
            className="public-nav"
            aria-label="Main navigation"
            onClick={() => setOpen(false)}
          >
            <span className="glide" aria-hidden />
            {pages.map(([to, name, detail]) => (
              <NavLink to={to} key={to}>
                {name}
                <small aria-hidden>{detail}</small>
              </NavLink>
            ))}
          </nav>
          <div className="menu-foot">
            <Link className="btn btn-primary" to={signedIn ? '/account' : '/register'}>
              {signedIn ? 'Account' : 'Create account'}
            </Link>
            {!signedIn && (
              <Link className="btn btn-secondary" to="/login">
                Sign in
              </Link>
            )}
          </div>
        </div>
        <div className="nav-actions">
          <ThemeToggle />
          {signedIn ? (
            <Link className="btn btn-primary account-link" to="/account">
              Account <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link className="login-link" to="/login">
                Sign in
              </Link>
              <Link className="btn btn-primary" to="/register">
                Create account <ArrowRight size={15} />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

const footer = [
  [
    'Runly',
    ['/product', 'Product'],
    ['/software', 'Software'],
    ['/download', 'Download'],
    ['/announcement', 'Announcement'],
  ],
  [
    'Plans',
    ['/pricing', 'Pricing'],
    ['/#freely', 'Freely'],
    ['/account/billing', 'Manage billing'],
  ],
  [
    'Help',
    ['/support', 'Help center'],
    ['/docs', 'Documentation'],
    ['/account/devices', 'Linked devices'],
    ['/account/settings', 'Account settings'],
  ],
] as const;

export function SiteFooter() {
  return (
    <footer className="public-footer cloud-floor">
      <div className="footer-card">
        <div className="footer-brand">
          <img src="/brand/runly-tab.svg" width="44" height="44" alt="" />
          <p>
            A desktop studio for code, video and images. Start with a prompt. Finish in the editor.
          </p>
          <small>© Runly</small>
          <SocialIcons />
          <div className="footer-policies">
            <PolicyLinks />
          </div>
        </div>
        <nav aria-label="Resources">
          {footer.map(([title, ...links]) => (
            <div key={title}>
              <h2>{title}</h2>
              {links.map(([to, name]) => (
                <Link to={to} key={to}>
                  {name}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
