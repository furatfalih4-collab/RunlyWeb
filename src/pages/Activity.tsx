import { useEffect, useState, useLayoutEffect, useRef } from 'react';
import { Terminal, FileCode2, Check, Clock, CircleAlert, Square } from 'lucide-react';
import { gsap } from 'gsap';
import { api } from '../api';
import type { Job, RunEvent } from '../../shared/types';
import { Status } from '../components';
export function Activity({
  jobs,
  liveEvents,
  expanded = false,
}: {
  jobs: Job[];
  liveEvents: RunEvent[];
  expanded?: boolean;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const [selected, setSelected] = useState(jobs[0]?.id),
    [data, setData] = useState<any>(null),
    [error, setError] = useState('');
  useEffect(() => {
    setSelected(jobs[0]?.id);
  }, [jobs[0]?.id]);
  useEffect(() => {
    let alive = true;
    if (selected)
      api('/jobs/' + selected + '/activity')
        .then((d) => {
          if (alive) setData(d);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    return () => {
      alive = false;
    };
  }, [selected, jobs[0]?.status]);
  const job = jobs.find((j) => j.id === selected);
  const events: RunEvent[] = data?.job.id === selected ? data.events : [];
  const merged = new Map<number, RunEvent>();
  for (const e of [
    ...events,
    ...(selected === jobs.find((j) => ['queued', 'running', 'waiting'].includes(j.status))?.id
      ? liveEvents
      : []),
  ])
    merged.set(e.id, e);
  const raw = [...merged.values()].filter((e) => e.type !== 'delta');
  const calls = new Map<string, RunEvent>();
  const activity: RunEvent[] = [];
  for (const e of raw) {
    const p = JSON.parse(e.payload);
    if (e.type === 'tool' && p.callId) {
      const prior = calls.get(p.callId);
      if (prior) {
        const at = activity.findIndex((item) => item.id === prior.id);
        const combined = { ...e, id: prior.id };
        activity[at] = combined;
        calls.set(p.callId, combined);
      } else {
        activity.push(e);
        calls.set(p.callId, e);
      }
    } else activity.push(e);
  }
  useLayoutEffect(() => {
    if (!root.current || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const last = root.current.querySelector('.activity-event:last-of-type');
    if (!last) return;
    const t = gsap.fromTo(
      last,
      { opacity: 0.25, y: 5 },
      { opacity: 1, y: 0, duration: 0.3, clearProps: 'all' },
    );
    return () => {
      t.kill();
    };
  }, [raw.length]);
  return (
    <details
      ref={root}
      className="activity-panel"
      open={expanded || (job && ['queued', 'running', 'waiting'].includes(job.status)) || undefined}
    >
      <summary>
        <Terminal />
        <strong>Agent activity</strong>
        {job && <Status status={job.status} />}
        <span>{activity.length} events</span>
      </summary>
      <div className="activity-body">
        <select
          aria-label="Inspect workflow"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          {jobs.map((j) => (
            <option value={j.id} key={j.id}>
              {j.kind} · {new Date(j.created_at).toLocaleString()} · {j.status}
            </option>
          ))}
        </select>
        {error && <p role="alert">{error}</p>}
        {activity.map((e) => {
          const p = JSON.parse(e.payload);
          return (
            <details className="activity-event" key={e.id}>
              <summary>
                {p.status === 'failed' ? (
                  <CircleAlert />
                ) : e.type === 'file' ? (
                  <FileCode2 />
                ) : p.status === 'completed' ? (
                  <Check />
                ) : p.status === 'cancelled' ? (
                  <Square />
                ) : (
                  <Clock />
                )}
                <span>
                  {p.label || p.path || p.name?.replaceAll('_', ' ') || p.status || e.type}
                </span>
                {p.status && <small>{p.status}</small>}
                <time>{new Date(e.created_at).toLocaleTimeString()}</time>
              </summary>
              <div className="activity-detail">
                {p.durationMs !== undefined && <p>Duration: {(p.durationMs / 1000).toFixed(2)}s</p>}
                {p.arguments && <pre>{p.arguments}</pre>}
                {p.output !== undefined && <pre>{JSON.stringify(p.output, null, 2)}</pre>}
                {p.error && <p>{p.error}</p>}
                <small>Event {e.id}</small>
              </div>
            </details>
          );
        })}
        {data?.changes?.length > 0 && (
          <div className="activity-changes">
            <h4>Saved file changes</h4>
            {data.changes.map((c: any) => (
              <details key={c.id}>
                <summary>
                  <FileCode2 />
                  {c.path}
                </summary>
                <p>{c.previous_content === null ? 'Created file' : 'Updated file'}</p>
                {c.previous_content !== null && (
                  <pre className="diff-before">{c.previous_content}</pre>
                )}
                <pre className="diff-after">{c.content}</pre>
              </details>
            ))}
          </div>
        )}
        <p className="activity-caption">
          Actual workflow events and tool results. Internal model reasoning is private.
        </p>
      </div>
    </details>
  );
}
