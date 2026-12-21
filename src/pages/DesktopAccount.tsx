import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Check, Copy, Laptop, Monitor, CreditCard } from 'lucide-react';
import { SignOut, useApp } from '../App';
import { SignInScene } from './SignInScene';
import { post } from '../api';
import { ErrorNotice } from '../components';
import { Wordmark } from './DesktopSite';

export const site = 'http://127.0.0.1:5182';

export function AccountSite({ children }: { children?: React.ReactNode }) {
  const { user, config } = useApp();
  const [code, setCode] = useState(''),
    [copied, setCopied] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const query = new URLSearchParams(useLocation().search);
  const pending = query.get('desktop') || sessionStorage.getItem('runly:desktop-signin');
  const challenge = pending && /^[a-f0-9]{64}$/.test(pending) ? pending : undefined;
  const [approved, setApproved] = useState(false);
  async function approve() {
    setBusy(true);
    setError('');
    try {
      await post('/desktop/link', { challenge });
      sessionStorage.removeItem('runly:desktop-signin');
      window.history.replaceState(window.history.state, '', '/account');
      setApproved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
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
  if (challenge || approved) {
    function leave() {
      sessionStorage.removeItem('runly:desktop-signin');
      window.location.replace('/account');
    }
    return (
      <SignInScene>
        {approved ? (
          <div className="sign-flow" role="status" key="done">
            <h1>Sign-in approved</h1>
            <p>Return to Runly on your PC. You can close this tab.</p>
            <button className="sign-secondary" onClick={leave}>
              View account
            </button>
          </div>
        ) : (
          <div className="sign-flow" key="check">
            <h1>Sign in to Runly for Windows?</h1>
            <p className="sign-person">
              <Laptop size={16} />
              {user.email}
            </p>
            <p className="sign-code">
              <small>Pairing code</small>
              {challenge?.slice(-6).toUpperCase()}
            </p>
            <p>
              Only approve if you started this sign-in and the code matches the one in your app.
            </p>
            {error && <ErrorNotice message={error} />}
            <button className="signin-action" disabled={busy} onClick={approve}>
              {busy ? 'Connecting…' : 'Approve sign-in'}
            </button>
            <button className="sign-secondary" disabled={busy} onClick={leave}>
              Cancel
            </button>
          </div>
        )}
      </SignInScene>
    );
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
                Choose Use a one-time code in Runly. Enter the code within two minutes and keep it
                private.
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
