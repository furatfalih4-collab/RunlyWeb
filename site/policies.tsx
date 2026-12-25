import { NavLink } from 'react-router-dom';
import { policies, sitePolicyVersion, type Policy } from './policy-text';
import { WaitlistFrame } from './waitlist-frame';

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
      <article>
        {policy.sections.map(([title, body]) => (
          <section key={title}>
            <h2>{title}</h2>
            {typeof body === 'string' ? <p>{body}</p> : <div>{body}</div>}
          </section>
        ))}
        <small>Last updated {updated}</small>
      </article>
    </WaitlistFrame>
  );
}
