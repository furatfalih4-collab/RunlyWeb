import { useState } from 'react';
type Day = { day: string; requests: number; failures: number };
const label = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
export function Traffic({ days }: { days: Day[] }) {
  const [range, setRange] = useState(7),
    [selected, select] = useState('');
  const series = days.slice(-range);
  const hasActivity = series.some((d) => d.requests > 0);
  const peak = Math.max(1, ...series.map((d) => d.requests));
  const focus = series.find((d) => d.day === selected);
  const total =
    focus ??
    series.reduce(
      (a, d) => ({ requests: a.requests + d.requests, failures: a.failures + d.failures }),
      { requests: 0, failures: 0 },
    );
  return (
    <section className="traffic">
      <header>
        <h2>Workflow activity</h2>
        <div>
          {[7, 30].map((n) => (
            <button
              key={n}
              onClick={() => {
                setRange(n);
                select('');
              }}
              aria-pressed={range === n}
            >
              {n} days
            </button>
          ))}
        </div>
      </header>
      <p>
        {focus ? label(focus.day) + ' · ' : ''}
        {total.requests.toLocaleString()} submitted{' '}
        <span>{total.failures.toLocaleString()} failed</span>
      </p>
      {hasActivity ? (
        <>
          <div className="daily-bars" onMouseLeave={() => select('')} onBlur={() => select('')}>
            {series.map((d) => (
              <button
                key={d.day}
                aria-label={
                  label(d.day) + ', ' + d.requests + ' submitted, ' + d.failures + ' failed'
                }
                onFocus={() => select(d.day)}
                onPointerEnter={() => select(d.day)}
                onClick={() => select(d.day)}
                data-current={focus === d}
              >
                <i style={{ height: (100 * d.requests) / peak + '%' }}>
                  <b style={{ height: (100 * d.failures) / Math.max(d.requests, 1) + '%' }} />
                </i>
              </button>
            ))}
          </div>
          <div className="chart-dates">
            <span>{label(series[0].day)}</span>
            <span>UTC</span>
            <span>{label(series[series.length - 1].day)}</span>
          </div>
        </>
      ) : (
        <div className="traffic-empty">No workflows submitted in the last {range} days</div>
      )}
    </section>
  );
}
