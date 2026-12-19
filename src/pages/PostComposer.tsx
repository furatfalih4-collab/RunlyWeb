import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Check, Link2 } from 'lucide-react';
import { post } from '../api';
import { ErrorNotice } from '../components';
import { NetworkIcon } from './NetworkIcon';
import { localDate } from './DeskTools';

type Destination = { id: string; account_name: string; provider: string };
export type SocialDraft = {
  id: string;
  content: string;
  connection_id: string | null;
  media_url: string | null;
};

function preset(tomorrow: boolean) {
  const date = new Date();
  if (tomorrow) {
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);
  } else date.setTime(date.getTime() + 3600000);
  return localDate(date) + 'T' + date.toTimeString().slice(0, 5);
}

export function PostComposer({
  accounts,
  initial,
  day,
  onSave,
}: {
  accounts: Destination[];
  initial?: SocialDraft;
  day: string;
  onSave: (scheduled: boolean) => Promise<void>;
}) {
  const navigate = useNavigate();
  const [text, setText] = useState(initial?.content ?? '');
  const [media, setMedia] = useState(initial?.media_url ?? '');
  const [channel, choose] = useState(
    initial?.connection_id ?? (accounts.length === 1 ? accounts[0].id : ''),
  );
  const [planning, plan] = useState(false);
  const [chosenTime, setTime] = useState<string>();
  const time = chosenTime ?? (day && day > localDate(new Date()) ? day + 'T09:00' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = accounts.find((a) => a.id === channel);
  const instagram = selected?.provider === 'instagram';
  const date = time ? new Date(time) : null;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const schedule = action === 'schedule';
    const connect = action === 'connect';
    if (!text.trim()) {
      if (connect) navigate('/connect');
      return;
    }
    const when = schedule ? date?.getTime() : undefined;
    if (
      schedule &&
      (!selected || !when || when < Date.now() + 60000 || when > Date.now() + 90 * 86400000)
    ) {
      setError('Choose an account and a time between one minute and 90 days from now.');
      return;
    }
    if (planning && instagram && (schedule || media.trim()) && !/^https:\/\//i.test(media.trim())) {
      setError('Instagram needs a public image link starting with https://.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await post(initial ? '/content/' + initial.id : '/content', {
        content: text.trim(),
        connectionId: planning || initial?.connection_id ? selected?.id : undefined,
        scheduledAt: when,
        mediaUrl: !planning
          ? (initial?.media_url ?? undefined)
          : instagram
            ? media.trim() || undefined
            : !selected
              ? initial?.media_url || undefined
              : undefined,
      });
      await onSave(schedule);
      if (connect) navigate('/connect');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="post-composer" onSubmit={save}>
      <textarea
        aria-label="Post"
        name="content"
        rows={4}
        placeholder="What would you like to share?"
        maxLength={10000}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {planning && (
        <section className="post-planner">
          <strong>Post to</strong>
          <div className="post-options">
            {accounts.map((a) => (
              <button
                type="button"
                key={a.id}
                aria-pressed={selected === a}
                onClick={() => {
                  choose(a.id);
                  setError('');
                }}
              >
                <NetworkIcon name={a.provider} />
                {a.account_name} · {a.provider}
                {selected === a && <Check />}
              </button>
            ))}
          </div>
          {instagram && (
            <label>
              Public image link
              <input
                type="url"
                value={media}
                onChange={(e) => setMedia(e.target.value)}
                placeholder="https://…"
              />
            </label>
          )}
          <strong>When</strong>
          <div className="post-options">
            <button type="button" onClick={() => setTime(preset(false))}>
              In one hour
            </button>
            <button type="button" onClick={() => setTime(preset(true))}>
              Tomorrow at 9 AM
            </button>
            <input
              aria-label="Date and time"
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
        </section>
      )}
      <p aria-live="polite">
        {!accounts.length
          ? 'Save a private draft or connect a social account to schedule it.'
          : !planning
            ? 'Drafts are private. You choose when to publish.'
            : selected && date
              ? 'Runly will post to ' +
                selected.account_name +
                ' on ' +
                date.toLocaleString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZoneName: 'short',
                }) +
                '.'
              : !selected
                ? 'Choose where to post.'
                : 'Pick a time in your local time zone.'}
      </p>
      {error && <ErrorNotice message={error} />}
      <div className="post-buttons">
        <button
          type="submit"
          value="draft"
          className={'button' + (!accounts.length ? ' primary' : '')}
          disabled={busy || !text.trim()}
        >
          Save draft
        </button>
        {!accounts.length ? (
          <button type="submit" value="connect" className="button" disabled={busy}>
            <Link2 />
            {text.trim() ? 'Save & connect' : 'Connect account'}
          </button>
        ) : planning ? (
          <>
            <button
              type="button"
              className="button subtle"
              disabled={busy}
              onClick={() => {
                plan(false);
                setError('');
              }}
            >
              Back
            </button>
            <button
              type="submit"
              value="schedule"
              className="button primary"
              disabled={busy || !text.trim() || !date || !selected}
            >
              <CalendarClock />
              Schedule post
            </button>
          </>
        ) : (
          <button
            key="plan"
            type="button"
            className="button primary"
            disabled={busy}
            onClick={() => plan(true)}
          >
            <CalendarClock />
            Choose a time
          </button>
        )}
      </div>
    </form>
  );
}
