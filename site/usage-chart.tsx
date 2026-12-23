import { useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { UsageEntry } from './api';
import { dailyUse } from './daily-use';
import { credits } from './ui';

const day = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', options).format(date);

/** The next round number above the tallest bar, so the scale reads cleanly. */
function ceiling(value: number) {
  if (!value) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 4, 6, 8, 10].find((step) => step * power >= value) ?? 10) * power;
}
const short = (value: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

/**
 * One series over time. The headline shows the total, or the bar being pointed
 * at. The arrow keys read it bar by bar.
 */
export function BarChart({
  data,
  title,
  unit,
  first,
  last,
  empty,
  children,
}: {
  data: Array<{ key: string; label: string; value: number }>;
  title: string;
  unit: string;
  first: string;
  last: string;
  empty: string;
  children?: ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const count = data.length;
  const total = data.reduce((sum, bar) => sum + bar.value, 0);
  const top = ceiling(Math.max(0, ...data.map((bar) => bar.value)));
  const shown = active === null ? null : data[active];
  function move(event: KeyboardEvent) {
    const next = {
      ArrowLeft: Math.max(0, (active ?? count) - 1),
      ArrowRight: Math.min(count - 1, (active ?? -1) + 1),
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  }
  return (
    <div className="use-chart">
      <div className="use-head">
        <div aria-live={active === null ? 'off' : 'polite'}>
          <h2 className="panel-label">{shown ? shown.label : title}</h2>
          <strong>
            {credits(shown ? shown.value : total)} <small>{unit}</small>
          </strong>
        </div>
        {children}
      </div>
      {top ? (
        <div
          className="use-plot"
          tabIndex={0}
          role="group"
          aria-label={`${title}, in ${unit}. Use the arrow keys to read each bar.`}
          onKeyDown={move}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
        >
          <div className="use-scale" aria-hidden>
            <span>{short(top)}</span>
            <span>{short(top / 2)}</span>
            <span>0</span>
          </div>
          <div className="use-bars" key={count} data-reading={active !== null}>
            {data.map(({ key, value }, i) => (
              <span
                key={key}
                data-active={i === active}
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
                style={{ '--i': i, '--used': value / top } as CSSProperties}
              >
                <i />
              </span>
            ))}
          </div>
          <div className="use-dates" aria-hidden>
            <span>{first}</span>
            <span>{last}</span>
          </div>
        </div>
      ) : (
        <p className="use-none">{empty}</p>
      )}
    </div>
  );
}

/** Credits used, one bar a day. */
export function UsageChart({
  entries,
  days = 14,
  children,
}: {
  entries: UsageEntry[];
  days?: number;
  children?: ReactNode;
}) {
  const data = useMemo(() => dailyUse(entries, days), [entries, days]);
  return (
    <BarChart
      title={`Used in the last ${days} days`}
      unit="credits"
      first={day(data[0].date, { month: 'short', day: 'numeric' })}
      last="Today"
      empty="Nothing used in this time."
      data={data.map(({ date, used }) => ({
        key: String(date.getTime()),
        label: day(date, { weekday: 'long', month: 'short', day: 'numeric' }),
        value: used,
      }))}
    >
      {children}
    </BarChart>
  );
}
