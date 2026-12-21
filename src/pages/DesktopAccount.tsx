import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Check, Copy, Laptop, Link2, Monitor, CreditCard } from 'lucide-react';
import { SignOut, useApp } from '../App';
import { post } from '../api';
import { ErrorNotice, Modal } from '../components';
import { Wordmark } from './DesktopSite';

export const site = 'http://127.0.0.1:5182';

export function AccountSite({ children }: { children?: React.ReactNode }) {
  const { user, config } = useApp();
  const [code, setCode] = useState(''),
    [copied, setCopied] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const query = new URLSearchParams(useLocation().search);
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => setCode(''), 120000);
    return () => clearTimeout(t);
  }, [code]);
  async function generate() {
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      setCode((await post('/desktop/link')).code);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="account-site">
      <header>
        <Link to="/">
          <Wordmark />
        </Link>
        <nav>
          <NavLink to="/account">Account</NavLink>
          <NavLink to="/usage">Billing</NavLink>
          {user.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <SignOut />
      </header>
      {children ?? (
        <main className="account-overview">
          <h1>Account</h1>
          <p>{user.email}</p>
          {query.has('connection') && (
            <p role="status">
              {query.get('connection') === 'complete'
                ? 'Connected. Return to Plugins in Runly.'
                : 'Connection failed. Try again from Plugins.'}
            </p>
          )}
          <section>
            <CreditCard />
            <div>
              <h2>{config.plan.name}</h2>
              <p>View spending and manage your subscription.</p>
            </div>
            <Link className="button" to="/pricing">
              Plans <ArrowUpRight />
            </Link>
          </section>
          <section>
            <Laptop />
            <div>
              <h2>Link this PC</h2>
              <p>
                In Runly, choose Link account and enter your one-time code. The code expires in two
                minutes. Keep it private.
              </p>
              {code && (
                <button
                  className="link-code"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(code);
                      setCopied(true);
                    } catch {
                      setError('Select and copy the code manually.');
                    }
                  }}
                >
                  {code.match(/.{4}/g)!.join(' ')} {copied ? <Check /> : <Copy />}
                </button>
              )}
              {error && <ErrorNotice message={error} />}
            </div>
            <button disabled={busy} className="button primary" onClick={generate}>
              {code ? 'New code' : 'Get code'}
            </button>
          </section>
          <section>
            <Monitor />
            <div>
              <h2>Runly for Windows</h2>
              <p>Install the app to use chat, projects and the editor.</p>
            </div>
            <Link to="/" className="button">
              Get Runly
            </Link>
          </section>
        </main>
      )}
    </div>
  );
}
export function DesktopLink({ close }: { close: () => void }) {
  const [value, set] = useState(''),
    [busy, working] = useState(false),
    [error, report] = useState('');
  return (
    <Modal title="Link your account" close={close}>
      <form
        className="pair-form"
        onSubmit={async (e) => {
          e.preventDefault();
          working(true);
          report('');
          try {
            await post('/desktop/connect', { code: value.replace(/\s/g, '').toUpperCase() });
            window.location.replace('/workspace');
          } catch (e) {
            report((e as Error).message);
            working(false);
          }
        }}
      >
        <p>
          Sign in on the website and choose Get code. Your account projects will open here. Local
          drafts stay on this PC and reappear when you sign out.
        </p>
        <a className="button" href={site + '/account'} target="_blank" rel="noreferrer">
          Open account <ArrowUpRight />
        </a>
        <label>
          One-time code
          <input
            autoFocus
            autoComplete="one-time-code"
            placeholder="0000 0000 0000 0000"
            maxLength={19}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {error && <ErrorNotice message={error} />}
        <button
          className="button primary"
          disabled={busy || !/^[a-f0-9]{16}$/i.test(value.replace(/\s/g, ''))}
        >
          <Link2 />
          {busy ? 'Linking…' : 'Link account'}
        </button>
      </form>
    </Modal>
  );
}
