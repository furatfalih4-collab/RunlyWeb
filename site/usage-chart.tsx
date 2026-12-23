import { useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { UsageEntry } from './api';
import { dailyUse } from './daily-use';
import { credits } from './ui';

const label = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', options).format(date);

/** The next round number above the busiest day, so the scale reads cleanly. */
function ceiling(value: number) {
  if (!value) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 4, 6, 8, 10].find((step) => step * power >= value) ?? 10) * power;
}
const short = (value: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

/** One bar a day. The headline above shows the total, or the day being pointed at. */
export function UsageChart({
  entries,
  days = 14,
  children,
}: {
  entries: UsageEntry[];
  days?: number;
  children?: ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const data = useMemo(() => dailyUse(entries, days), [entries, days]);
  const total = data.reduce((sum, day) => sum + day.used, 0);
  const top = ceiling(Math.max(...data.map((day) => day.used)));
  const shown = active === null ? null : data[active];
  function move(event: KeyboardEvent) {
    const next = {
      ArrowLeft: Math.max(0, (active ?? days) - 1),
      ArrowRight: Math.min(days - 1, (active ?? -1) + 1),
      Home: 0,
      End: days - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  }
  return (
    <div className="use-chart">
      <div className="use-head">
        <div aria-live="polite">
          <h2 className="panel-label">
            {shown
              ? label(shown.date, { weekday: 'long', month: 'short', day: 'numeric' })
              : `Used in the last ${days} days`}
          </h2>
          <strong>
            {credits(shown ? shown.used : total)} <small>credits</small>
          </strong>
        </div>
        {children}
      </div>
      {top ? (
        <div
          className="use-plot"
          tabIndex={0}
          role="group"
          aria-label={`Credits used each day for ${days} days. Use the arrow keys to read a day.`}
          onKeyDown={move}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          <div className="use-scale" aria-hidden>
            <span>{short(top)}</span>
            <span>{short(top / 2)}</span>
            <span>0</span>
          </div>
          <div className="use-bars" key={days} data-reading={active !== null}>
            {data.map(({ date, used }, i) => (
              <span
                key={date.getTime()}
                data-active={i === active}
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
                style={{ '--i': i, '--used': used / top } as CSSProperties}
              >
                <i />
              </span>
            ))}
          </div>
          <div className="use-dates" aria-hidden>
            <span>{label(data[0].date, { month: 'short', day: 'numeric' })}</span>
            <span>Today</span>
          </div>
        </div>
      ) : (
        <p className="use-none">Nothing used in this time.</p>
      )}
    </div>
  );
}
