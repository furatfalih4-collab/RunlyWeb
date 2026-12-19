import { useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  Search,
  Send,
  Table2,
} from 'lucide-react';

export function PluginArt({ id }: { id: string }) {
  return (
    <div aria-hidden="true" className="tool-scene" data-tool={id}>
      <div className="tool-paper">
        {id === 'data-inspector' ? (
          <>
            <Table2 />
            <div className="tool-bars">
              {[28, 46, 32, 68, 54, 86].map((h) => (
                <i key={h} style={{ height: h + '%' }} />
              ))}
            </div>
          </>
        ) : (
          <>
            <FileText />
            <span />
            <span />
            <span />
          </>
        )}
      </div>
      <div className="tool-object">
        {id === 'project-search' ? <Search /> : id === 'data-inspector' ? <Table2 /> : <Send />}
      </div>
    </div>
  );
}

// Day boundaries follow the browser's timezone, including clock changes.
export function localDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
export function PublishingWeek({
  posts,
  selected,
  onSelect,
}: {
  posts: { scheduled_at: number | null; status: string }[];
  selected: string;
  onSelect: (day: string) => void;
}) {
  const [offset, move] = useState(0);
  const today = new Date();
  const dates = Array.from(
    { length: 7 },
    (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset * 7 + i),
  );
  const counts = new Map<string, number>();
  for (const post of posts) {
    if (!post.scheduled_at || post.status !== 'scheduled') continue;
    const date = localDate(new Date(post.scheduled_at));
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  function shift(weeks: number) {
    move(weeks);
    onSelect('');
  }
  return (
    <section className="publishing-week" aria-label="Publishing calendar">
      <header>
        <CalendarDays />
        <h2 aria-live="polite">
          {new Intl.DateTimeFormat(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }).formatRange(dates[0], dates[6])}
        </h2>
        <button onClick={() => shift(0)}>Today</button>
        <button aria-label="Previous week" onClick={() => shift(offset - 1)}>
          <ChevronLeft />
        </button>
        <button aria-label="Next week" onClick={() => shift(offset + 1)}>
          <ChevronRight />
        </button>
      </header>
      <div key={offset}>
        {dates.map((date) => {
          const day = localDate(date);
          const count = counts.get(day) ?? 0;
          return (
            <button
              key={day}
              aria-label={
                date.toLocaleDateString(undefined, { dateStyle: 'full' }) +
                ', ' +
                count +
                ' scheduled'
              }
              aria-pressed={selected === day}
              aria-current={localDate(today) === day ? 'date' : undefined}
              onClick={() => onSelect(selected === day ? '' : day)}
            >
              <span>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <strong>{date.getDate()}</strong>
              <small>{count || ''}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
