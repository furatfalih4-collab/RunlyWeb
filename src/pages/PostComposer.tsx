import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { post } from '../api';
import { ErrorNotice } from '../components';
import { NetworkIcon } from './NetworkIcon';

type Destination = { id: string; account_name: string; provider: string };
export type SocialDraft = {
  id: string;
  content: string;
  connection_id: string | null;
  media_url: string | null;
};

export function PostComposer({
  accounts,
  initial,
  onSave,
}: {
  accounts: Destination[];
  initial?: SocialDraft;
  onSave: () => Promise<void>;
}) {
  const [text, setText] = useState(initial?.content ?? '');
  const [media, setMedia] = useState(initial?.media_url ?? '');
  const [channel, choose] = useState(
    initial?.connection_id ?? (accounts.length === 1 ? accounts[0].id : ''),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = accounts.find((a) => a.id === channel);
  const instagram = selected?.provider === 'instagram';

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !text.trim()) return;
    if (instagram && media.trim() && !/^https:\/\//i.test(media.trim())) {
      setError('Instagram needs a public image link starting with https://.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await post(initial ? '/content/' + initial.id : '/content', {
        content: text.trim(),
        connectionId: selected?.id,
        mediaUrl: instagram
          ? media.trim() || undefined
          : !selected || selected.id === initial?.connection_id
            ? initial?.media_url || undefined
            : undefined,
      });
      await onSave();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="post-composer" onSubmit={save}>
      <label htmlFor="content-text">Post</label>
      <textarea
        id="content-text"
        name="content"
        rows={4}
        placeholder="What would you like to share?"
        maxLength={10000}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {!!accounts.length && (
        <section className="post-planner">
          <strong>Publishing account</strong>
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
        </section>
      )}
      <p>
        {accounts.length
          ? 'Save a private draft and review it before publishing.'
          : 'Connect a social account from the catalog when you are ready to publish.'}
      </p>
      {error && <ErrorNotice message={error} />}
      <div className="post-buttons">
        <button type="submit" className="button primary" disabled={busy || !text.trim()}>
          {busy ? 'Saving…' : 'Save draft'}
        </button>
      </div>
    </form>
  );
}
