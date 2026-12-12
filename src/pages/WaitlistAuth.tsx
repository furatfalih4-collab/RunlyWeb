import { useState, useEffect } from 'react';
import { api, post } from '../api';
import { policyVersion, providers, type SocialProvider } from '../../shared/access';
import { Modal, ErrorNotice } from '../components';
import { Policies, policyTitles } from './Policies';

export function Agreement() {
  const [view, setView] = useState<keyof typeof policyTitles>();
  const link = (key: keyof typeof policyTitles) => (
    <button type="button" onClick={() => setView(key)}>
      {policyTitles[key]}
    </button>
  );
  return (
    <>
      <div className="consent-line">
        <input
          id="policy-agreement"
          type="checkbox"
          name="agreement"
          required
          aria-labelledby="agreement-copy"
        />
        <label id="agreement-copy" htmlFor="policy-agreement">
          I agree to the {link('Terms')}, {link('Privacy')} and {link('Refund')}.
        </label>
      </div>
      {view && (
        <Modal scrollBody title={policyTitles[view]} close={() => setView(undefined)}>
          <Policies section={view} />
        </Modal>
      )}
    </>
  );
}

function ProviderIcon({ provider }: { provider: SocialProvider }) {
  if (provider === 'google')
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h6a5.3 5.3 0 0 1-2.2 3.4v2.8h3.6c2-1.9 3.2-4.8 3.2-8.3"
        />
        <path
          fill="#34A853"
          d="M12 23c3 0 5.5-1 7.4-2.6l-3.6-2.8a6.7 6.7 0 0 1-10-3.5H2v2.8A11 11 0 0 0 12 23"
        />
        <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7H2a11 11 0 0 0 0 10z" />
        <path
          fill="#EA4335"
          d="M12 5.3c1.6 0 3.2.6 4.3 1.7l3.3-3.1A11 11 0 0 0 2 7l3.8 2.9A6.6 6.6 0 0 1 12 5.3"
        />
      </svg>
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
      <path
        d={
          provider === 'apple'
            ? 'M17 1c0 2.8-2 5.1-4.9 5.1C12 3.2 14.5 1.2 17 1ZM20.8 8.3c-3.6 2.2-3.3 7.1.6 8.7-1.2 3.3-3.5 6-5 6-1.6 0-2.4-1-4.2-1s-2.7 1-4.1 1C6 23 2.5 17.7 2.5 13c0-4.3 2.7-6.8 5.8-6.8 1.5 0 3 1 4 1s2.8-1 4.6-1c1.7 0 3.1.7 3.9 2.1Z'
            : 'M12 1a11 11 0 0 0-3.5 21.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.5-4-1.5-.5-1.4-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.2 1.7 1.2 1 1.8 2.7 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.6 0-1.2.5-2.3 1.3-3.1-.1-.3-.6-1.6.1-3.1 0 0 1-.4 3.3 1.1a11 11 0 0 1 5.9 0c2.2-1.5 3.2-1.1 3.2-1.1.7 1.5.3 2.8.1 3.1.9.8 1.3 1.9 1.3 3.1 0 4.3-2.8 5.3-5.5 5.6.5.4.8 1.1.8 2.1v3.4c0 .3.2.7.8.6A11 11 0 0 0 12 1Z'
        }
      />
    </svg>
  );
}
export function SocialSignIn({ register }: { register: boolean }) {
  const [available, setAvailable] = useState<SocialProvider[]>([]);
  const [chosen, setChosen] = useState<SocialProvider>();
  const [error, setError] = useState(
    new URLSearchParams(location.search).has('signin')
      ? 'Sign-in didn’t finish. Please try again.'
      : '',
  );
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    api('/auth/social', { signal: c.signal })
      .then((data) => setAvailable(data.providers))
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, []);
  async function start(provider: SocialProvider) {
    setBusy(true);
    setError('');
    try {
      const { url } = await post('/auth/social', { provider, acceptedPolicies: policyVersion });
      location.assign(url);
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
  }
  return (
    <>
      {available.length > 0 && (
        <div className="social-options">
          {available.map((p) => (
            <button
              type="button"
              disabled={busy}
              className="provider"
              key={p}
              onClick={(e) => {
                const checkbox = e.currentTarget.form?.elements.namedItem(
                  'agreement',
                ) as HTMLInputElement | null;
                if (!register) {
                  setChosen(p);
                  return;
                }
                if (checkbox?.reportValidity()) void start(p);
              }}
            >
              <ProviderIcon provider={p} />
              Continue with {providers[p]}
            </button>
          ))}
          <span>or</span>
        </div>
      )}
      {chosen && (
        <Modal
          scrollBody
          title={'Continue with ' + providers[chosen]}
          close={() => setChosen(undefined)}
        >
          <Agreement />
          {error && <ErrorNotice message={error} />}
          <button
            className="night-primary"
            type="button"
            disabled={busy}
            onClick={(e) => {
              const input = e.currentTarget.closest('dialog')?.querySelector('input');
              if (input?.reportValidity()) void start(chosen);
            }}
          >
            Continue
          </button>
        </Modal>
      )}
      {error && !chosen && <ErrorNotice message={error} />}
    </>
  );
}
