import type { AvatarId } from '../../shared/avatars';
import { SkyAvatar } from './SkyAvatar';
import { gsap } from 'gsap';
import { useEffect, useState, useLayoutEffect, useRef } from 'react';
import { api, post } from '../api';
import { ErrorNotice, Modal } from '../components';
import './waitlist-roster.css';

export type Queue = {
  enabled: boolean;
  open: boolean;
  total: number;
  position: number | null;
  visible: boolean;
  avatar?: AvatarId | null;
  joinedAt?: number;
  adminAccess?: boolean;
  myPage: number;
  members: {
    email?: string;
    approved_at?: number | null;
    avatar: AvatarId | null;
    position: number;
    name: string | null;
    joined_at: number;
  }[];
};
export function useQueue(enabled = true, initial?: Queue) {
  const [data, setData] = useState<Queue | undefined>(initial);
  const [offset, setOffset] = useState(initial?.myPage ?? 0);
  const [revision, update] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let sequence = 0;
    async function load() {
      const current = ++sequence;
      try {
        const result = await api<Queue>('/waitlist?offset=' + offset, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || current !== sequence) return;
        setData(result);
        setError('');
      } catch (e) {
        if (!controller.signal.aborted && current === sequence) setError((e as Error).message);
      }
    }
    const check = () => {
      if (!document.hidden) void load();
    };
    if (!initial || revision) void load();
    let source: EventSource | undefined;
    function watch() {
      source?.close();
      if (document.hidden || typeof EventSource === 'undefined') return;
      source = new EventSource('/api/waitlist/updates');
      source.onmessage = check;
    }
    function refresh() {
      watch();
      check();
    }
    watch();
    const timer = setInterval(() => {
      if (!source || source.readyState !== EventSource.OPEN) check();
    }, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      source?.close();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, offset, revision, initial]);
  return {
    data,
    error,
    offset,
    setOffset: (next: number) => {
      setOffset(next);
      update((v) => v + 1);
    },
    setVisible: (visible: boolean) => setData((prev) => prev && { ...prev, visible }),
    reload: () => update((v) => v + 1),
  };
}

export function Roster({
  manage,
  queue,
  dates = true,
  reduced = false,
}: {
  manage?: (member: Queue['members'][number]) => void;
  queue: ReturnType<typeof useQueue>;
  dates?: boolean;
  reduced?: boolean;
}) {
  const { data, error, offset, setOffset } = queue;
  const list = useRef<HTMLOListElement>(null);
  const first = data?.members[0]?.position;
  const mine = data?.position;
  const isViewer = mine != null;
  const last = data?.members.at(-1)?.position;
  const prior = useRef({ first, last });
  useLayoutEffect(() => {
    const old = prior.current;
    prior.current = { first, last };
    const el = list.current;
    if (
      !el ||
      !isViewer ||
      reduced ||
      old.first !== first ||
      !old.last ||
      !last ||
      old.last >= last
    )
      return;
    const added = Array.from(el.children).filter(
      (row) => Number((row as HTMLElement).dataset.position) > old.last!,
    );
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      gsap
        .timeline()
        .from(added, {
          opacity: 0,
          y: 10,
          duration: 0.55,
          stagger: 0.04,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        })
        .from(
          added.map((row) => row.querySelector('.sky-avatar')),
          {
            scale: 0.97,
            ease: 'power2.out',
            duration: 0.54,
            stagger: 0.04,
            clearProps: 'transform',
          },
          0.06,
        );
    });
    return () => mm.revert();
  }, [last, first, reduced, isViewer]);
  function center(el: HTMLOListElement) {
    const current = el.querySelector<HTMLElement>('[aria-current]');
    if (current) el.scrollTop = current.offsetTop - (el.clientHeight - current.offsetHeight) / 2;
  }
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !isViewer) return;
    el.scrollTop = 0;
    center(el);
    const row = el.querySelector<HTMLElement>('li[aria-current]');
    if (!row || reduced) return;
    const destination = el.scrollTop;
    const range = Math.max(0, el.scrollHeight - el.clientHeight);
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const start =
        destination < range / 2
          ? Math.min(range, destination + 190)
          : Math.max(0, destination - 190);
      el.scrollTop = start;
      const sequence = gsap.timeline();
      if (start !== destination)
        sequence.to(el, { scrollTop: destination, duration: 0.86, ease: 'power3.inOut' }, 0.05);
      const avatar = row.querySelector('.sky-avatar');
      if (avatar)
        sequence.from(
          avatar,
          {
            y: -13,
            scale: 0.75,
            opacity: 0,
            duration: 0.46,
            clearProps: 'transform,opacity',
            ease: 'power3.out',
          },
          start === destination ? 0.15 : 0.6,
        );
      const stop = () => {
        sequence.progress(1).kill();
      };
      const events = ['pointerdown', 'wheel', 'keydown'];
      events.forEach((t) => el.addEventListener(t, stop, { passive: true, once: true }));
      return () => events.forEach((t) => el.removeEventListener(t, stop));
    });
    return () => mm.revert();
  }, [first, isViewer, reduced, mine]);
  const count = data?.members.length;
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !isViewer || reduced) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      const rows = Array.from(el.children) as HTMLElement[];
      let frame = 0;
      const update = () => {
        frame = 0;
        const half = el.clientHeight / 2;
        const middle = el.scrollTop + half;
        const distances = rows.map((row) =>
          el.scrollHeight > el.clientHeight
            ? (row.offsetTop + row.offsetHeight / 2 - middle) / Math.max(1, half)
            : 0,
        );
        rows.forEach((row, i) => {
          const distance = Math.min(1, Math.max(-1, distances[i]));
          row.style.setProperty('--depth', String(1 - distance * distance * 0.2));
        });
      };
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(update);
      };
      const observer = new ResizeObserver(schedule);
      observer.observe(el);
      if (rows[0]) observer.observe(rows[0]);
      update();
      el.addEventListener('scroll', schedule, { passive: true });
      return () => {
        el.removeEventListener('scroll', schedule);
        observer.disconnect();
        cancelAnimationFrame(frame);
        rows.forEach((row) => {
          row.style.removeProperty('--depth');
        });
      };
    });
    return () => mm.revert();
  }, [count, first, isViewer, reduced]);
  if (error) return <ErrorNotice message={error} />;
  if (!data) return <p role="status">Loading waitlist…</p>;
  if (!data.total) return <p>The first person to join will appear here.</p>;
  return (
    <div className="queue-list">
      <ol ref={list} aria-label="Waitlist positions">
        {data.members.map((m) => (
          <li
            key={m.position}
            data-position={m.position}
            aria-current={m.position === data.position ? 'true' : undefined}
          >
            <span>#{m.position.toLocaleString()}</span>
            <SkyAvatar avatar={m.position === data.position ? data.avatar : m.avatar} />{' '}
            <strong>
              <bdi>{m.name || 'Private'}</bdi>
              {m.position === data.position ? ' (you)' : ''}
              {manage && <small>{m.email}</small>}
            </strong>
            {manage && m.email ? (
              <button className="button" onClick={() => manage(m)}>
                {m.approved_at ? 'Revoke' : 'Approve'}
              </button>
            ) : (
              dates && (
                <time dateTime={new Date(m.joined_at).toISOString()}>
                  {new Date(m.joined_at).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </time>
              )
            )}
          </li>
        ))}
      </ol>
      {data.total > 20 && (
        <div>
          <button className="button" disabled={!offset} onClick={() => setOffset(offset - 20)}>
            Previous
          </button>
          {mine && (
            <button
              className="find-rank"
              onClick={() => {
                if (offset !== data.myPage) setOffset(data.myPage);
                else if (list.current) center(list.current);
              }}
            >
              My spot
            </button>
          )}
          <button
            className="button"
            disabled={offset + 20 >= data.total}
            onClick={() => setOffset(offset + 20)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function BetaControl() {
  const queue = useQueue();
  const [confirm, setConfirm] = useState<Queue['members'][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requests, setRequests] = useState<
    { name: string; category: string; message: string; email: string; id: number }[]
  >([]);
  useEffect(() => {
    api('/admin/waitlist/requests')
      .then(setRequests)
      .catch((e) => setError(e.message));
  }, []);
  async function change() {
    setBusy(true);
    try {
      if (!confirm) return;
      await post('/admin/waitlist/access', {
        position: confirm.position,
        approved: !confirm.approved_at,
      });
      queue.reload();
      setConfirm(null);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="beta-control">
      <header>
        <h2>Waitlist {queue.data && '· ' + queue.data.total}</h2>
        <p>Only approved accounts can open the workspace and pricing.</p>
      </header>
      {error && confirm === null && <ErrorNotice message={error} />}
      {queue.data && !queue.data.enabled && (
        <p>Waitlist restrictions are disabled on this server.</p>
      )}
      <Roster queue={queue} manage={queue.data?.enabled ? setConfirm : undefined} />
      {confirm !== null && (
        <Modal
          title={confirm.approved_at ? 'Revoke access?' : 'Approve access?'}
          close={() => setConfirm(null)}
        >
          <p>
            <strong>{confirm.email}</strong>{' '}
            {confirm.approved_at
              ? 'will lose workspace access. Their projects and conversations will be kept.'
              : 'will be able to use Runly and view pricing. Admin controls stay private.'}
          </p>
          {error && <ErrorNotice message={error} />}
          <div className="modal-actions">
            <button className="button" disabled={busy} onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button className="button primary" disabled={busy} onClick={() => void change()}>
              Confirm
            </button>
          </div>
        </Modal>
      )}
      <h2>Account requests</h2>
      {requests.length === 0 && !error && <p>No pending requests.</p>}
      {requests.map((r) => (
        <article key={r.id}>
          <strong>
            {r.category} · {r.name}
          </strong>
          <p>{r.email}</p>
          <p>{r.message}</p>
          <button
            className="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await post('/admin/waitlist/resolve', { id: r.id });
                setRequests((list) => list.filter((item) => item.id !== r.id));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Mark resolved
          </button>
        </article>
      ))}
    </section>
  );
}

export function Activity({ reduced }: { reduced: boolean }) {
  const [counts, setCounts] = useState<{ day: number; joined: number }[]>([]);
  const [error, setError] = useState('');
  const plot = useRef<SVGPolylineElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    api('/waitlist/activity', { signal: controller.signal })
      .then(setCounts)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  useLayoutEffect(() => {
    if (!plot.current || reduced) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion:no-preference)', () => {
      gsap.fromTo(
        plot.current,
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: 0.75, ease: 'power2.out' },
      );
    });
    return () => mm.revert();
  }, [counts, reduced]);
  if (error) return <ErrorNotice message={error} />;
  if (!counts.length) return <p role="status">Loading activity…</p>;
  const max = Math.max(1, ...counts.map((c) => c.joined));
  const total = counts.reduce((sum, c) => sum + c.joined, 0);
  const y = (n: number) => 105 - (90 * n) / max;
  return (
    <section className="week-chart">
      <strong>
        {total.toLocaleString()} {total === 1 ? 'person' : 'people'} joined
      </strong>
      <p>Daily signups over the last seven days, in UTC</p>
      <svg aria-hidden viewBox="0 0 330 120">
        <polyline
          ref={plot}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="none"
          pathLength="1"
          strokeDasharray="1"
          points={counts.map((c, i) => [24 + 47 * i, y(c.joined)].join(',')).join(' ')}
        />
        {counts.map((c, i) => (
          <circle cx={24 + 47 * i} cy={y(c.joined)} key={c.day} fill="currentColor" r="3" />
        ))}
      </svg>
      <ol>
        {counts.map((c) => (
          <li key={c.day}>
            <time dateTime={new Date(c.day).toISOString()}>
              {new Date(c.day).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}
            </time>
            {c.joined.toLocaleString()}
          </li>
        ))}
      </ol>
    </section>
  );
}
