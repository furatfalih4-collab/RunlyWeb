import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  FilePenLine,
  Megaphone,
  Pause,
  Play,
  Plus,
  Repeat2,
  Trash2,
} from 'lucide-react';
import { api, post } from '../api';
import { ErrorNotice, Modal, Loading } from '../components';
import { useApp } from '../App';
import { localDate } from './DeskTools';

type Routine = {
  id: string;
  title: string;
  content: string;
  days: number;
  next_at: number;
  last_at: number | null;
  active: number;
};
const starters = [
  ['Weekly recap', 'This week we shipped…\n\nNext week we’re working on…', 7, CalendarDays],
  ['Daily update', 'Today’s highlight…\n\nOne thing we learned…', 1, FilePenLine],
  ['Product spotlight', 'Meet this week’s pick…\n\nHere’s how to use it…', 7, Megaphone],
] as const;
const formatTime = (date: number) =>
  new Date(date).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

export default function Routines() {
  const { notify } = useApp();
  const [items, set] = useState<Routine[]>(),
    [error, report] = useState(''),
    [busy, wait] = useState(false);
  const [editing, edit] = useState<{ title: string; content: string; days: number }>(),
    [remove, confirm] = useState<Routine>();
  const [first, start] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/routines', { signal: controller.signal })
      .then(set)
      .catch((e) => {
        if (!controller.signal.aborted) report(e.message);
      });
    return () => controller.abort();
  }, []);
  function open(title = '', content = '', days = 7) {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    start(localDate(date) + 'T09:00');
    report('');
    edit({ title, content, days });
  }
  function close() {
    edit(undefined);
    confirm(undefined);
    report('');
  }
  async function change(work: () => Promise<unknown>, message: string) {
    if (busy) return;
    wait(true);
    report('');
    try {
      await work();
      close();
      notify(message);
      set(await api('/routines'));
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="hub-page tools-page routines-page">
      <header className="hub-heading">
        <div>
          <h1>Automations</h1>
          <p>Start each day or week with a fresh draft in Schedule.</p>
        </div>
        <button className="button primary" onClick={() => open()}>
          <Plus />
          New automation
        </button>
      </header>
      {error && !editing && !remove && <ErrorNotice message={error} />}
      <section className="routine-flow">
        <div>
          <Clock3 />
          Pick a time
        </div>
        <ArrowRight />
        <div>
          <Repeat2 />
          Repeat a draft
        </div>
        <ArrowRight />
        <div>
          <FilePenLine />
          Review in Schedule
        </div>
      </section>
      <div className="routine-list">
        <header>
          <h2>Your automations</h2>
          <Link to="/schedule">
            Open schedule <ArrowRight />
          </Link>
        </header>
        {!items && !error && <Loading />}
        {items?.length === 0 && (
          <p>
            Choose a template below or write your own. Drafts stay private until you choose to
            publish.
          </p>
        )}
        {items?.map((row) => (
          <article key={row.id}>
            <div>
              <strong>{row.title}</strong>
              <p>
                {row.days === 1 ? 'Daily' : 'Weekly'} ·{' '}
                {row.active ? 'Next draft ' + formatTime(row.next_at) : 'Paused'}
                {row.last_at ? ' · Last created ' + formatTime(row.last_at) : ''}
              </p>
              <details>
                <summary>View draft text</summary>
                <p>{row.content}</p>
              </details>
            </div>
            <button
              className="button"
              disabled={busy}
              onClick={() =>
                void change(
                  () =>
                    api('/routines/' + row.id, {
                      method: 'PATCH',
                      body: JSON.stringify({ active: !row.active }),
                    }),
                  row.active ? 'Automation paused' : 'Automation resumed',
                )
              }
            >
              {row.active ? (
                <>
                  <Pause />
                  Pause
                </>
              ) : (
                <>
                  <Play />
                  Resume
                </>
              )}
            </button>
            <button
              aria-label={'Delete ' + row.title}
              className="icon-button"
              disabled={busy}
              onClick={() => confirm(row)}
            >
              <Trash2 />
            </button>
          </article>
        ))}
      </div>
      <h2>Start with a template</h2>
      <div className="routine-starters">
        {starters.map(([title, content, days, Icon]) => (
          <button key={title} onClick={() => open(title, content, days)}>
            <Icon />
            <strong>{title}</strong>
            <span>{content.replace('\n\n', ' ')}</span>
            <small>
              {days === 1 ? 'Daily' : 'Weekly'} <ArrowRight />
            </small>
          </button>
        ))}
      </div>
      {editing && (
        <Modal title="New automation" close={close}>
          <form
            className="routine-form"
            onSubmit={(e) => {
              e.preventDefault();
              void change(
                () => post('/routines', { ...editing, next_at: new Date(first).getTime() }),
                'Automation created',
              );
            }}
          >
            <label>
              Name
              <input
                value={editing.title}
                placeholder="Weekly recap"
                required
                maxLength={70}
                onChange={(e) => edit({ ...editing, title: e.target.value })}
              />
            </label>
            <label>
              Draft text
              <textarea
                placeholder="What should each new draft say?"
                required
                rows={4}
                value={editing.content}
                maxLength={10000}
                onChange={(e) => edit({ ...editing, content: e.target.value })}
              />
            </label>
            <div>
              {[1, 7].map((days) => (
                <button
                  type="button"
                  key={days}
                  aria-pressed={days === editing.days}
                  onClick={() => edit({ ...editing, days })}
                >
                  {days === 1 ? 'Daily' : 'Weekly'}
                </button>
              ))}
            </div>
            <label>
              First draft · local time
              <input
                type="datetime-local"
                required
                value={first}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <p>
              Runly will copy this text to a private draft every {editing.days * 24} hours. Nothing
              publishes automatically.
            </p>
            {error && <ErrorNotice message={error} />}
            <button
              disabled={busy || !editing.title.trim() || !editing.content.trim()}
              className="button primary"
            >
              Create automation
            </button>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal title="Delete automation?" close={close}>
          <p>Stop “{remove.title}” permanently? Existing drafts will remain in Schedule.</p>
          {error && <ErrorNotice message={error} />}
          <div className="modal-actions">
            <button className="button" onClick={close}>
              Cancel
            </button>
            <button
              disabled={busy}
              className="button primary"
              onClick={() =>
                void change(
                  () => api('/routines/' + remove.id, { method: 'DELETE' }),
                  'Automation deleted',
                )
              }
            >
              Delete automation
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
