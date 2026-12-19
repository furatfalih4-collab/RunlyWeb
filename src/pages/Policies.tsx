import { guidePaths } from './guideRoutes';
import { Cookie, ScrollText, ShieldCheck, ReceiptText, ArrowUpRight } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Questions } from './WaitlistGuide';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { ErrorNotice } from '../components';

export const policyTitles = {
  Terms: 'Terms of Service',
  Privacy: 'Privacy Policy',
  Refund: 'Refund Policy',
};
const terms = {
  Terms: [
    [
      'Your account',
      'Use an email you control. Keep your credentials private and tell us about unauthorized access. By joining, you agree to these terms.',
    ],
    [
      'Beta access',
      'Joining the waitlist is free. Your number records the order in which accounts joined. It does not guarantee a release date. Runly may change or pause the beta, including to protect users or address abuse.',
    ],
    [
      'Your work',
      'You retain your rights in content you submit. You give Runly permission to process and store it to provide the service. Only submit material you have permission to use. Review generated content and code before relying on or publishing it.',
    ],
    [
      'Acceptable use',
      'Do not use Runly to break the law, infringe rights, impersonate others, distribute malware, disrupt the service or bypass access controls. We may restrict accounts that violate these terms.',
    ],
    [
      'Subscriptions',
      'Paid plans renew monthly, quarterly or annually at the price and interval shown at checkout until canceled. Applicable taxes and limits are shown before payment. The Refund Policy explains cancellations and refund requests. Mandatory consumer protections still apply.',
    ],
  ],
  Privacy: [
    [
      'What we collect',
      'We keep your account name, email, sign-in identifier, waitlist position, join date, avatar and sharing choice. Supabase handles authentication for the hosted waitlist. We use a seven-day session cookie to keep you signed in. A temporary cookie protects social sign-in for up to ten minutes. We record the version and time of your policy agreement.',
    ],
    [
      'Who can see you',
      'Admins can see your account details. Other signed-in members can see your number and join date. Your name and avatar stay private unless you enable sharing. Email addresses are never included in the member list.',
    ],
    [
      'Using Runly',
      'When you use the workspace, we store your projects, files, prompts, responses, connected accounts and usage history. Relevant inputs may go to model, hosting and sandbox providers to fulfill your requests. Stripe processes payments.',
    ],
    [
      'Diagnostics',
      'Your browser remembers display preferences, the last join animation and whether you’ve seen the cookie notice. We remember your cookie choice for 180 days. If you accept optional analytics, PostHog can measure browser usage and Sentry can receive browser error reports. Session replay also requires a separate opt-in. Change your choice under Cookies or in Settings. Server activity, security and error logs are separate. We use service providers to operate and secure Runly.',
    ],
    [
      'Retention and requests',
      'We keep account and waitlist records while your account is active. Use Help to request access, correction or deletion. We may retain records required for tax, security or legal obligations.',
    ],
  ],
  Refund: [
    [
      'Joining the waitlist',
      'There is no charge for reserving a spot. Joining does not start a subscription.',
    ],
    [
      'Cancellation',
      'Once subscriptions are available, cancel renewal under Usage & billing before your next billing date. You keep access through the end of the paid period unless a refund or applicable law requires otherwise.',
    ],
    [
      'Request a review',
      'For duplicate charges, billing errors or a service issue, sign in and send a request through Help with the transaction date and receipt reference. Never include card details. We review each request and return approved refunds to the original payment method.',
    ],
    [
      'Your rights',
      'Canceling renewal does not automatically refund past payments. Any statutory cancellation, withdrawal or refund rights that apply where you live take precedence.',
    ],
  ],
};

const documents = { Cookies: 'Cookie Policy', ...policyTitles };
const icons = { Cookies: Cookie, Terms: ScrollText, Privacy: ShieldCheck, Refund: ReceiptText };
export function PolicyLayout({
  section,
  children,
}: {
  section: keyof typeof documents;
  children: ReactNode;
}) {
  return (
    <div className="policy-layout">
      <nav aria-label="Policies">
        {(Object.keys(documents) as (keyof typeof documents)[]).map((key) => {
          const Icon = icons[key];
          return (
            <Link
              key={key}
              to={guidePaths[key]}
              aria-current={section === key ? 'page' : undefined}
            >
              <Icon />
              {documents[key]}
            </Link>
          );
        })}
      </nav>
      <div>
        {children}
        <Link to="/help" className="policy-help">
          Visit the help center <ArrowUpRight />
        </Link>
      </div>
    </div>
  );
}
export function Policies({ section }: { section: keyof typeof terms }) {
  return (
    <PolicyLayout section={section}>
      <div className="policy-copy policy-reader">
        {terms[section].map(([title, copy]) => (
          <section key={title}>
            <h3>{title}</h3>
            <p>{copy}</p>
          </section>
        ))}
      </div>
    </PolicyLayout>
  );
}
import { NetworkIcon } from './NetworkIcon';
export function SocialLinks() {
  return (
    <>
      {' '}
      <a href="https://www.instagram.com/runlyofficial/" target="_blank" rel="noreferrer">
        <NetworkIcon name="instagram" /> Instagram <span>@runlyofficial</span>
      </a>
      <a href="https://x.com/RunlyOfficial" target="_blank" rel="noreferrer">
        <NetworkIcon name="x" /> X <span>@RunlyOfficial</span>
      </a>
      <a href="https://www.youtube.com/@Runlyai" target="_blank" rel="noreferrer">
        <NetworkIcon name="youtube" />
        YouTube <span>@Runlyai</span>
      </a>
      <a href="https://discord.gg/gzq6wqXT36" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path
            fillRule="evenodd"
            d="M5 4.9Q7 4 9 3.7l.7 1.5a17 17 0 0 1 4.6 0l.7-1.5q2 .3 4 1.2 3.6 5 3.6 12.1-2.4 2.2-5.5 3l-1.3-2.1 1.8-1.1-.6-.5q-5 2.4-10 0l-.6.5 1.8 1.1L6.9 20q-3.1-.8-5.5-3Q1.4 10 5 4.9ZM6.5 12.2a1.9 2.2 0 1 0 3.8 0 1.9 2.2 0 1 0-3.8 0Zm7.2 0a1.9 2.2 0 1 0 3.8 0 1.9 2.2 0 1 0-3.8 0Z"
          />
        </svg>
        Discord <span>Runly</span>
      </a>
    </>
  );
}
export function Help({ signedIn }: { signedIn: boolean }) {
  const [emails, setEmails] = useState<string[]>([]);
  useEffect(() => {
    api('/public/help')
      .then((d) => setEmails(d.emails))
      .catch(() => {});
  }, []);
  const [status, setStatus] = useState<'ready' | 'sending' | 'sent'>('ready');
  const [error, setError] = useState('');
  return (
    <div className="policy-copy help-content">
      <nav className="help-links" aria-label="Runly contact links">
        {emails.map((email) => (
          <a key={email} href={'mailto:' + email}>
            {email}
          </a>
        ))}
        <SocialLinks />
      </nav>
      <div className="help-grid">
        <section className="help-panel" aria-labelledby="help-faq">
          <h2 id="help-faq">Frequently asked questions</h2>
          <Questions />
        </section>
        <section className="help-panel" aria-labelledby="help-contact">
          <h2 id="help-contact">Contact Runly</h2>
          {!signedIn ? (
            <Link className="button primary" to="/login" state={{ from: '/help' }}>
              Sign in to submit a request
            </Link>
          ) : status === 'sent' ? (
            <p role="status">Your request was sent to the Runly administrators.</p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const message = new FormData(e.currentTarget).get('message');
                setError('');
                setStatus('sending');
                try {
                  await post('/waitlist/requests', { category: 'Support', message });
                  setStatus('sent');
                } catch (e) {
                  setStatus('ready');
                  setError((e as Error).message);
                }
              }}
            >
              <label>
                Your message
                <textarea name="message" required maxLength={1500} rows={4} />
              </label>
              {error && <ErrorNotice message={error} />}
              <button className="button primary" disabled={status === 'sending'}>
                {status === 'sending' ? 'Sending…' : 'Submit request'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
