import { Field } from '../design/Field';
import { useEffect, useState, type FormEvent } from 'react';
import { api, post } from '../api';
import { useApp } from '../App';
import { ErrorNotice } from '../components';
import './feedback.css';

type FeedbackItem = {
  id: string;
  category: 'bug' | 'feature';
  title: string;
  description: string;
  votes: number;
  voted: number;
  own: number;
};
type FeedbackPage = { items: FeedbackItem[]; more: boolean };

export default function Feedback() {
  const { user } = useApp();
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('top');
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updating, setUpdating] = useState('');
  const [boardError, setBoardError] = useState('');
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, sort, offset: String(offset) });
    if (category) params.set('category', category);
    api<FeedbackPage>('/feedback?' + params, { signal: controller.signal })
      .then((page) => {
        setItems((previous) =>
          offset
            ? [
                ...previous,
                ...page.items.filter((item) => !previous.some(({ id }) => id === item.id)),
              ]
            : page.items,
        );
        setMore(page.more);
        setBoardError('');
      })
      .catch((error) => {
        if (!controller.signal.aborted) setBoardError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [category, sort, query, offset, revision]);

  function reload() {
    setOffset(0);
    setLoading(true);
    setRevision((value) => value + 1);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitting(true);
    setFormError('');
    try {
      await post('/feedback', Object.fromEntries(new FormData(form)));
      form.reset();
      setDraft('');
      setQuery('');
      setCategory('');
      setSort('recent');
      setStatus('Your feedback is on the board.');
      reload();
    } catch (error) {
      setFormError((error as Error).message);
    } finally {
      setSubmitting(false);
    }
  }
  async function update(item: FeedbackItem, remove: boolean) {
    setUpdating(item.id);
    setBoardError('');
    try {
      if (remove) {
        await api('/feedback/' + item.id, { method: 'DELETE' });
        setItems((previous) => previous.filter(({ id }) => id !== item.id));
        setStatus('Feedback removed from the board.');
        reload();
      } else {
        const updated = await api<FeedbackItem>('/feedback/' + item.id + '/vote', {
          method: 'PUT',
          body: JSON.stringify({ active: !item.voted }),
        });
        setItems((previous) => previous.map((entry) => (entry.id === item.id ? updated : entry)));
        setStatus(updated.voted ? 'Vote added.' : 'Vote removed.');
      }
    } catch (error) {
      setBoardError((error as Error).message);
    } finally {
      setUpdating('');
    }
  }

  return (
    <div className="hub-page feedback-page">
      <header className="hub-heading">
        <div>
          <h1>Feedback</h1>
          <p>Report a problem, suggest a feature, or vote for something you’d use.</p>
        </div>
      </header>
      <div className="feedback-layout">
        <section className="feedback-board" aria-labelledby="feedback-board-title">
          <h2 id="feedback-board-title">Suggestions and bugs</h2>
          <form
            className="feedback-search"
            role="search"
            aria-label="Search feedback"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(draft.trim());
              reload();
            }}
          >
            <label>
              Search feedback
              <input
                type="search"
                value={draft}
                maxLength={120}
                onChange={(event) => setDraft(event.target.value)}
              />
            </label>
            <button type="submit" className="button">
              Search
            </button>
          </form>
          <div className="feedback-filters">
            <label>
              Category
              <Field
                label="Feedback type"
                value={category}
                onChange={(next) => {
                  setCategory(next);
                  reload();
                }}
              >
                <option value="">All feedback</option>
                <option value="bug">Bug reports</option>
                <option value="feature">Feature requests</option>
              </Field>
            </label>
            <label>
              Sort by
              <Field
                label="Sort feedback"
                value={sort}
                onChange={(next) => {
                  setSort(next);
                  reload();
                }}
              >
                <option value="top">Most votes</option>
                <option value="recent">Newest</option>
              </Field>
            </label>
          </div>
          {boardError && (
            <>
              <ErrorNotice message={boardError} />
              <button className="button" onClick={reload}>
                Reload board
              </button>
            </>
          )}
          <div aria-busy={loading}>
            {loading && (
              <p className="feedback-message" role="status">
                Loading feedback…
              </p>
            )}
            {!loading && !boardError && !items.length && (
              <p className="feedback-message">
                {query || category
                  ? 'No feedback matches those filters.'
                  : 'The board is empty. Add the first bug report or feature request.'}
              </p>
            )}
            {items.length > 0 && (
              <ul className="feedback-items">
                {items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <p className="feedback-category">
                        {item.category === 'bug' ? 'Bug report' : 'Feature request'}
                      </p>
                      <h3>{item.title}</h3>
                      <p className="feedback-description">{item.description}</p>
                      {(!!item.own || user.role === 'admin') && (
                        <button
                          className="button subtle small"
                          disabled={!!updating}
                          onClick={() => void update(item, true)}
                        >
                          Remove from board
                        </button>
                      )}
                    </div>
                    <button
                      className={'button feedback-vote' + (item.voted ? ' primary' : '')}
                      aria-pressed={!!item.voted}
                      aria-label={`Vote for ${item.title}, ${item.votes} ${item.votes === 1 ? 'vote' : 'votes'}`}
                      disabled={!!updating}
                      onClick={() => void update(item, false)}
                    >
                      {item.votes} {item.votes === 1 ? 'vote' : 'votes'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {more && !loading && !boardError && (
            <button
              className="button"
              onClick={() => {
                setLoading(true);
                setOffset(offset + 30);
              }}
            >
              Load more
            </button>
          )}
        </section>
        <section className="feedback-submit" aria-labelledby="feedback-submit-title">
          <h2 id="feedback-submit-title">Add feedback</h2>
          <p>
            Other signed-in users can read your post. Leave out private project details and
            credentials.
          </p>
          <form onSubmit={(event) => void submit(event)}>
            <label>
              Type
              <Field label="Category" name="category" defaultValue="feature">
                <option value="feature">Feature request</option>
                <option value="bug">Bug report</option>
              </Field>
            </label>
            <label>
              Title <input name="title" required minLength={3} maxLength={120} />
            </label>
            <label>
              Details{' '}
              <textarea name="description" required minLength={10} maxLength={2000} rows={6} />
            </label>
            {formError && <ErrorNotice message={formError} />}
            <button type="submit" className="button primary" disabled={submitting}>
              {submitting ? 'Posting…' : 'Post feedback'}
            </button>
          </form>
          <p role="status" className="feedback-status">
            {status}
          </p>
        </section>
      </div>
    </div>
  );
}
