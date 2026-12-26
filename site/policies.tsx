import { useRef, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { NavLink, useNavigate } from 'react-router-dom';
import { useGlide } from './motion';
import { policies, sitePolicyVersion, type Policy } from './policy-text';
import { WaitlistFrame } from './waitlist-frame';

const anchor = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Open to everyone, on the waitlist or not. */
export function PolicyPage({ policy }: { policy: Policy }) {
  const updated = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(sitePolicyVersion),
  );
  const tabs = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  useGlide(tabs, policy.path);
  /**
   * The highlight slides, and the text crosses over in the direction of the tab.
   * A reader further down lands at the tabs instead of the very top.
   */
  function turn(event: MouseEvent<HTMLAnchorElement>, path: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    if (path === policy.path) return;
    const place = tabs.current!.getBoundingClientRect().top + scrollY - 24;
    const go = () => {
      flushSync(() => navigate(path, { state: { stay: true } }));
      if (scrollY > place) scrollTo({ top: place, behavior: 'instant' });
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || !document.startViewTransition) return go();
    const order = (to: string) => policies.findIndex((item) => item.path === to);
    const root = document.documentElement;
    root.dataset.turn = order(path) > order(policy.path) ? 'next' : 'back';
    const change = document.startViewTransition(go);
    // A quick second press skips the first one. The page is already right.
    change.ready.catch(() => {});
    void change.finished.finally(() => delete root.dataset.turn);
  }
  return (
    <WaitlistFrame title={policy.name} intro={policy.intro}>
      <nav className="policy-tabs" aria-label="Policies" ref={tabs}>
        <span className="glide" aria-hidden />
        {policies.map(({ path, name }) => (
          <NavLink key={path} to={path} onClick={(event) => turn(event, path)}>
            {name.replace(' of Service', '').replace(' Policy', '')}
          </NavLink>
        ))}
      </nav>
      <div className="policy-layout">
        <nav className="policy-contents" aria-label="On this page">
          <ol>
            {policy.sections.map(({ title }) => (
              <li key={title}>
                <a href={'#' + anchor(title)}>{title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <article>
          <section className="policy-short" aria-labelledby="short">
            <h2 id="short">The short version</h2>
            <ul>
              {policy.summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p>This part is here to help. The full text below is what counts.</p>
          </section>
          {policy.sections.map(({ title, body }, index) => (
            <section key={title} id={anchor(title)}>
              <h2>
                {index + 1}. {title}
              </h2>
              {body}
            </section>
          ))}
          <small>Effective {updated}</small>
        </article>
      </div>
    </WaitlistFrame>
  );
}
