import { avatars, type AvatarId } from '../../shared/avatars';
import { SkyAvatar } from './SkyAvatar';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { christmasSeason } from './Holiday';
import {
  Moon,
  Sun,
  Check,
  Snowflake,
  SlidersHorizontal,
  ShieldCheck,
  ListOrdered,
  ChevronRight,
} from 'lucide-react';
import { ErrorNotice } from '../components';
import { post } from '../api';
import { useConsent, savePreference } from '../consent';

export function useOption(key: string, initial: boolean) {
  const [value, set] = useState(() => {
    const v = localStorage.getItem(key);
    return v === null ? initial : v === 'yes';
  });
  return [
    value,
    (next: boolean) => {
      localStorage.setItem(key, next ? 'yes' : 'no');
      set(next);
    },
  ] as const;
}
type Option = readonly [boolean, (value: boolean) => void];
function Toggle({
  label,
  option,
  disabled = false,
}: {
  label: string;
  option: Option;
  disabled?: boolean;
}) {
  return (
    <label className="sky-setting">
      <span>{label}</span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={option[0]}
        onChange={(e) => option[1](e.target.checked)}
      />
    </label>
  );
}
export function Preferences({
  day,
  plain,
  motion,
  snow,
  compact,
  dates,
  reduced,
  name,
  adminAccess,
  avatar,
  rename,
  privateName,
  busy,
}: {
  day: Option;
  plain: Option;
  motion: Option;
  snow: Option;
  compact: Option;
  dates: Option;
  reduced: Option;
  name?: string;
  adminAccess?: boolean;
  avatar?: AvatarId | null;
  rename: (name: string) => void;
  privateName: Option;
  busy: boolean;
}) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pick, setPick] = useState(avatar ?? 'orbit');
  const [draft, setDraft] = useState(name || '');
  const consent = useConsent() === 'optional';
  return (
    <div className="sky-settings">
      {adminAccess && (
        <section>
          <h3>Admin access</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              setError('');
              try {
                await post('/waitlist/admin-access', {
                  code: new FormData(e.currentTarget).get('code'),
                });
                window.location.replace('/admin');
              } catch (err) {
                setError((err as Error).message);
                setSaving(false);
              }
            }}
          >
            <input
              name="code"
              type="password"
              required
              autoComplete="off"
              aria-label="Admin key"
              placeholder="Admin key"
            />
            <button disabled={saving}>Open dashboard</button>
          </form>
        </section>
      )}
      {name && (
        <section>
          <h3>Waitlist profile</h3>
          <div className="avatar-picker" role="group" aria-label="Choose an avatar">
            {avatars.map((id) => (
              <button
                key={id}
                aria-label={'Choose ' + id}
                title={id}
                aria-pressed={pick === id}
                onClick={() => setPick(id)}
                disabled={saving}
              >
                <SkyAvatar avatar={id} />
              </button>
            ))}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              setError('');
              try {
                const { name } = await post('/waitlist/name', { name: draft, avatar: pick });
                rename(name);
                setDraft(name);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setSaving(false);
              }
            }}
          >
            <input
              required
              aria-label="Display name"
              maxLength={80}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              disabled={!draft.trim() || (draft.trim() === name && pick === avatar) || saving}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </form>
          <Toggle label="Keep my name private" option={privateName} disabled={busy} />
          <p>
            {privateName[0]
              ? 'Other waitlist members see your assigned alias. Only you and admins can see your display name and avatar.'
              : 'Your name is visible to other waitlist members.'}
          </p>
        </section>
      )}
      <section className="device-display">
        <h3>
          <SlidersHorizontal />
          Appearance
        </h3>
        <div className="theme-picker">
          {['Light', 'Night'].map((label, i) => (
            <button key={label} aria-pressed={day[0] === (i === 0)} onClick={() => day[1](i === 0)}>
              <span className={i ? 'night-sample' : 'day-sample'} aria-hidden>
                <i />
              </span>
              <span>
                {i ? <Moon /> : <Sun />}
                {label}
                {day[0] === (i === 0) && <Check />}
              </span>
            </button>
          ))}
        </div>
        <Toggle label="Plain background" option={plain} />
        <Toggle label="Moving clouds and stars" option={motion} disabled={plain[0] || reduced[0]} />
        {christmasSeason() && (
          <div className="winter-setting">
            <Snowflake />
            <Toggle
              label="Christmas snowfall"
              option={snow}
              disabled={plain[0] || reduced[0] || !motion[0]}
            />
          </div>
        )}
        <Toggle label="Reduce interface motion" option={reduced} />
      </section>
      {name && (
        <section>
          <h3>
            <ListOrdered />
            Waitlist view
          </h3>
          <Toggle label="Compact rows" option={compact} />
          <Toggle label="Show join dates" option={dates} />
        </section>
      )}
      <section className="device-privacy">
        <h3>
          <ShieldCheck />
          Privacy on this device
        </h3>
        <Toggle
          label="Optional analytics and error reports"
          option={[
            consent,
            (next) => {
              try {
                savePreference(next ? 'optional' : 'essential');
                setError('');
              } catch (e) {
                setError((e as Error).message);
              }
            },
          ]}
        />
        <p>
          Allow Runly to measure feature use and collect browser errors. You can change this
          anytime.
        </p>
        <Link to="/cookies">
          Cookie Policy <ChevronRight />
        </Link>
        <Link to="/privacy">
          Privacy Policy <ChevronRight />
        </Link>
      </section>
      {error && <ErrorNotice message={error} />}
    </div>
  );
}
