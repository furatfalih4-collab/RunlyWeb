import { ArrowRight, Check, Download, LoaderCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { saveFile } from './account-parts';
import { setConsent, useConsent } from './consent';
import { useConfirm } from './controls';
import { sitePolicyVersion } from './policy-text';
import { ThemeChoice } from './theme';
import { ErrorState, number } from './ui';
import { WaitlistFrame } from './waitlist-frame';
import { useWaitlist, waitlistMessage } from './waitlist-state';

/** Only what belongs to the waitlist and this browser. Nothing here hints at the app's own settings. */
export function WaitlistSettings() {
  const { client, me, setMe, status } = useWaitlist();
  const { choice } = useConsent();
  const entry = me?.entry ?? null;
  const [name, setName] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, confirming] = useConfirm();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  useEffect(() => setName(entry?.name ?? ''), [entry?.name]);

  async function act(id: string, action: () => Promise<void>) {
    if (!client || pending) return;
    setPending(id);
    setError(null);
    setSaved(false);
    try {
      await action();
    } catch (cause) {
      setError(waitlistMessage(cause));
    } finally {
      setPending(null);
    }
  }
  const rename = (event: FormEvent) => {
    event.preventDefault();
    void act('name', async () => {
      setMe(await client!.rename(name.trim()));
      setSaved(true);
    });
  };
  const signOut = () =>
    act('out', async () => {
      await client!.signOut();
      setMe(null);
    });
  async function leave() {
    const sure = await ask({
      title: 'Leave the waitlist?',
      text: 'We’ll delete your name, email, number and invites. Joining again puts you at the back.',
      action: 'Leave',
    });
    if (sure)
      await act('leave', async () => {
        await client!.leave();
        await client!.signOut();
        setMe(null);
      });
  }
  return (
    <WaitlistFrame title="Settings" intro="Your place in line and how this site looks.">
      {confirming}
      <div className="wait-settings">
        {entry ? (
          <section>
            <h2>You</h2>
            <form onSubmit={rename}>
              <label>
                Name
                <input
                  value={name}
                  maxLength={60}
                  required
                  autoComplete="name"
                  onChange={(event) => {
                    setName(event.target.value);
                    setSaved(false);
                  }}
                />
              </label>
              <button
                className="btn btn-primary"
                disabled={!!pending || !name.trim() || name.trim() === entry.name}
              >
                {pending === 'name' ? (
                  <LoaderCircle size={17} className="spinner" aria-hidden />
                ) : (
                  saved && <Check size={17} aria-hidden />
                )}
                {saved ? 'Saved' : 'Save'}
              </button>
            </form>
            <dl>
              <div>
                <dt>Place in line</dt>
                <dd>{entry.approved ? 'You’re in' : number(entry.ahead + 1)}</dd>
              </div>
              <div>
                <dt>Friends who joined</dt>
                <dd>{number(entry.invites)}</dd>
              </div>
            </dl>
          </section>
        ) : (
          status === 'closed' && (
            <section>
              <h2>You</h2>
              <p>Enter with your email to change your name or see your place.</p>
              <Link className="btn btn-primary" to="/enter">
                Enter <ArrowRight size={17} aria-hidden />
              </Link>
            </section>
          )
        )}
        {error && <ErrorState message={error} />}
        <section>
          <h2>This browser</h2>
          <div className="wait-row">
            <span>Appearance</span>
            <ThemeChoice />
          </div>
          <div className="wait-row">
            <span id="remember-label">Remember my preferences</span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={ready && choice === 'all'}
              aria-labelledby="remember-label"
              onClick={() => setConsent(choice === 'all' ? 'necessary' : 'all')}
            />
          </div>
        </section>
        {me && (
          <section>
            <h2>Your information</h2>
            {entry && (
              <button
                type="button"
                className="wait-row"
                onClick={() =>
                  saveFile(
                    'runly-waitlist.json',
                    JSON.stringify({ ...entry, policy_version: sitePolicyVersion }, null, 2),
                    'application/json',
                  )
                }
              >
                Download it <Download size={18} aria-hidden />
              </button>
            )}
            <button type="button" className="wait-row" onClick={() => void signOut()}>
              Sign out of the waitlist
            </button>
            {entry && (
              <button type="button" className="wait-row danger" onClick={() => void leave()}>
                Leave the waitlist
              </button>
            )}
          </section>
        )}
      </div>
    </WaitlistFrame>
  );
}
