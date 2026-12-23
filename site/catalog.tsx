import { useEffect, useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import { api, safeExternalUrl, type Plan, type Release } from './api';
import { monthlyBudget, subscriptions } from '../shared/subscriptions';
import { useResource } from './ui';

const platforms = [
  { name: 'Windows', aliases: ['windows', 'win32', 'win64', 'win'] },
  { name: 'macOS', aliases: ['mac', 'macos', 'darwin', 'osx', 'macosx'] },
  { name: 'Linux', aliases: ['linux', 'ubuntu', 'debian', 'fedora'] },
];

function PlatformMark({ name }: { name: string }) {
  if (name === 'Linux') return <Terminal size={32} strokeWidth={2.2} aria-hidden />;
  return (
    <svg aria-hidden width="29" height="29" viewBox="0 0 24 24" fill="currentColor">
      {name === 'Windows' ? (
        <path d="M1 1h10v10H1zM13 1h10v10H13zM1 13h10v10H1zM13 13h10v10H13z" />
      ) : (
        <path d="M16.8.8c.15 2.7-2.16 5-4.51 4.88-.21-2.61 2.24-4.7 4.51-4.88ZM20.9 8.1c-3.87 2.35-3.3 7.02.68 8.52-1.25 3.67-3.55 6.5-5.36 6.5-1.48 0-2.14-.91-3.89-.91-1.72 0-2.54.94-3.86.94C5.6 23.15 2.1 16.76 2.1 12.54 2.1 8.68 4.54 6 7.86 6c1.62 0 3.1 1.1 4.21 1.1 1.14 0 2.72-1.21 4.61-1.21 1.6 0 3.24.72 4.22 2.21Z" />
      )}
    </svg>
  );
}
function Installer({ release, url }: { release: Release; url: string }) {
  const [copy, setCopy] = useState<'copy' | 'copied' | 'manual'>('copy');
  async function copyHash() {
    try {
      await navigator.clipboard.writeText(release.sha256);
      setCopy('copied');
    } catch {
      setCopy('manual');
    }
  }
  return (
    <div className="installer">
      <div className="release-main">
        <p>
          Version {release.version} · {release.architecture}
        </p>
        <a className="btn btn-primary" href={url} rel="noopener noreferrer">
          <Download size={16} /> Download
        </a>
      </div>
      {release.sha256 && (
        <details>
          <summary>SHA-256 checksum</summary>
          <code>{release.sha256}</code>
          <button className="text-button" onClick={copyHash}>
            {copy === 'copied' ? <Check size={14} /> : <Copy size={14} />}{' '}
            {copy === 'copied'
              ? 'Copied'
              : copy === 'manual'
                ? 'Select the checksum above to copy'
                : 'Copy checksum'}
          </button>
        </details>
      )}
    </div>
  );
}

function platformName(platform: string) {
  const key = platform
    .toLowerCase()
    .trim()
    .replace(/mac os/, 'macos')
    .split(/[\s_/-]/)[0];
  return platforms.find((os) => os.aliases.includes(key))?.name ?? platform;
}
export function DownloadOptions() {
  const { value, loading } = useResource((signal) => api.releases(signal));
  // Known only in the browser, so the static page starts without a match.
  const [own, setOwn] = useState('');
  useEffect(() => {
    const agent = navigator.userAgent;
    if (/android|iphone|ipad|mobile/i.test(agent)) return;
    setOwn(/windows/i.test(agent) ? 'Windows' : /mac os/i.test(agent) ? 'macOS' : 'Linux');
  }, []);
  const groups = new Map(
    platforms.map(({ name }) => [name, [] as Array<{ release: Release; url: string }>]),
  );
  for (const release of Array.isArray(value?.releases) ? value.releases : []) {
    if (!release?.platform || typeof release.platform !== 'string') continue;
    const key = platformName(release.platform);
    try {
      const url = safeExternalUrl(release.url);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push({ release, url });
    } catch {
      /* Unpublished and invalid URLs keep their platform placeholder. */
    }
  }
  return (
    <>
      <div className="platforms" aria-busy={loading}>
        {[...groups].map(([name, items]) => (
          <article className="platform" key={name} data-own={name === own} data-reveal data-tilt>
            {name === own && <span className="own-label">Your computer</span>}
            <div className="os-mark">
              <PlatformMark name={name} />
            </div>
            <h2>
              <span className="sr-only">Runly for </span>
              {name}
            </h2>
            {items.length ? (
              items.map(({ url, release }) => (
                <Installer
                  key={release.architecture + release.version + url}
                  url={url}
                  release={release}
                />
              ))
            ) : (
              <div className="installer">
                <button type="button" disabled className="btn btn-secondary">
                  <Download size={16} /> Coming soon
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

// The original published monthly catalog mirrors RunlyServer's plans().
// Only a live response can authorize a plan selection in billing.
const publishedPlans: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Local editing',
    monthly_price_cents: 0,
    currency: 'usd',
    monthly_credits: 0,
    features: ['Manual editors', 'Earn economy credits'],
  },
  ...subscriptions.map(({ id, name, dollars, detail }) => ({
    id,
    name,
    description: detail,
    monthly_price_cents: dollars * 100,
    currency: 'usd',
    monthly_credits: monthlyBudget[id] * 1_000_000,
    features: ['Manual editors', 'Premium and economy models', 'Monthly AI credits'],
  })),
];

export function usePlans() {
  const resource = useResource((signal) => api.plans(signal));
  const live = resource.value?.plans;
  const verified = Array.isArray(live) && live.length > 0;
  return { ...resource, catalog: verified ? live : publishedPlans, verified };
}
