import { Cookie } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { setConsent, useConsent } from './consent';

/** Asks once, and again from "Cookie settings". Saying no is as easy as saying yes. */
export function CookieNotice() {
  const { choice, asking } = useConsent();
  const [choosing, setChoosing] = useState(false);
  const [preferences, setPreferences] = useState(false);
  // Shown after the page has loaded, so it is never part of the static page.
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (!asking) {
      setChoosing(false);
      return;
    }
    setPreferences(choice === 'all');
    // Someone who asked for the settings wants to be taken to them.
    if (choice) {
      setChoosing(true);
      box.current?.focus();
    }
  }, [asking, choice]);
  if (!ready || !asking) return null;
  return (
    <section className="cookie-notice" aria-label="Cookies" ref={box} tabIndex={-1}>
      <Cookie size={26} strokeWidth={1.8} aria-hidden />
      <div>
        <h2>Cookies, the useful kind</h2>
        <p>
          We need a few to keep you signed in. With your OK, we also remember your look and that
          you’ve had the first ride. No ads or tracking. <Link to="/cookies">Cookie Policy</Link>
        </p>
      </div>
      {choosing && (
        <ul>
          <li>
            <div>
              <strong>Necessary</strong>
              <span>Sign-in, your place in line and this choice</span>
            </div>
            <em>Always on</em>
          </li>
          <li>
            <div>
              <strong id="cookie-preferences">Preferences</strong>
              <span>Light or dark, and the first ride</span>
            </div>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={preferences}
              aria-labelledby="cookie-preferences"
              onClick={() => setPreferences(!preferences)}
            />
          </li>
        </ul>
      )}
      <div className="cookie-actions">
        {choosing ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setConsent(preferences ? 'all' : 'necessary')}
          >
            Save choice
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-primary" onClick={() => setConsent('all')}>
              Allow all
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setConsent('necessary')}
            >
              Necessary only
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setChoosing(true)}>
              Choose
            </button>
          </>
        )}
      </div>
    </section>
  );
}
