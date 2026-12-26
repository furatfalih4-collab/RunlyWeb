import { NavLink } from 'react-router-dom';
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
  return (
    <WaitlistFrame title={policy.name} intro={policy.intro}>
      <nav className="policy-tabs" aria-label="Policies">
        {policies.map(({ path, name }) => (
          <NavLink key={path} to={path}>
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
