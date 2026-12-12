import { BetaControl } from './WaitlistRoster';
import { Management } from './Management';
import './management.css';
import { useEffect, useState } from 'react';
import { RefreshCw, Activity, Users, Coins, Clock, ShieldCheck, Check } from 'lucide-react';
import { api, post } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading, Modal, Status, Empty } from '../components';
export default function Operations() {
  const [granting, setGranting] = useState(false);
  const { user, notify, refresh } = useApp();
  const [section, setSection] = useState('Overview');
  const [version, update] = useState(0);
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(''),
    [trace, setTrace] = useState<any>(null),
    [grant, setGrant] = useState<any>(null);
  const load = async () => {
    try {
      const [base, operations] = await Promise.all([api('/admin'), api('/admin/operations')]);
      setError('');
      setData({ ...base, ...operations });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (user.role === 'admin') {
      void load();
      const t = setInterval(() => void load(), 30000);
      return () => clearInterval(t);
    }
  }, [user.role]);
  if (user.role !== 'admin')
    return (
      <div className="hub-page">
        <ErrorNotice message="Administrator access required" />
      </div>
    );
  const money = (n: number | null) => (n === null ? 'Unpriced' : '$' + n.toFixed(4));
  return (
    <div className="hub-page operations-page">
      <header className="hub-heading">
        <div>
          <p className="section-overline">
            <ShieldCheck size={14} />
            Administration
          </p>
          <h1>Admin dashboard</h1>
          <p>Usage, account access and platform controls.</p>
        </div>
        <button
          className="button"
          onClick={() => {
            update((v) => v + 1);
            void load();
          }}
        >
          <RefreshCw />
          Refresh data
        </button>
      </header>
      <nav className="admin-nav" aria-label="Administration">
        {[
          'Overview',
          'Waitlist',
          'Accounts & billing',
          'Projects & chats',
          'Models & keys',
          'System',
          'Activity log',
        ].map((label) => (
          <button key={label} aria-pressed={section === label} onClick={() => setSection(label)}>
            {label}
          </button>
        ))}
      </nav>
      {error && <ErrorNotice message={error} />}{' '}
      {section === 'Waitlist' ? (
        <BetaControl key={version} />
      ) : section !== 'Overview' ? (
        <Management key={section + version} section={section} grant={setGrant} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="operations-metrics">
            {[
              [
                Users,
                'Registered users',
                data.totals.users,
                data.totals.activeUsers + ' active in 30 days',
              ],
              [
                Activity,
                'AI workflows',
                data.totals.requests,
                data.totals.tokens.toLocaleString() + ' tokens recorded',
              ],
              [
                Coins,
                'Recorded AI cost',
                money(data.totals.recordedCost),
                data.totals.reservedCredits.toLocaleString() + ' credits reserved',
              ],
              [
                Clock,
                'Mean workflow time',
                data.totals.responseMs === null
                  ? '—'
                  : (data.totals.responseMs / 1000).toFixed(1) + 's',
                data.totals.responseMs === null
                  ? 'No completed runs'
                  : 'From worker start to completion',
              ],
            ].map(([Icon, label, value, note]: any) => (
              <article key={label}>
                <div>
                  <span>{label}</span>
                  <Icon />
                </div>
                <strong>{value}</strong>
                <small>{note}</small>
              </article>
            ))}
          </div>
          <div className="operations-grid">
            <section className="operations-chart">
              <h2>Workflow traffic</h2>
              <p>Daily workflow submissions over the last 30 days</p>
              {data.daily.length ? (
                <>
                  <svg viewBox="0 0 600 160" role="img" aria-label="Daily workflow request counts">
                    <line x1="8" y1="140" x2="592" y2="140" stroke="currentColor" opacity=".15" />
                    {data.daily.map((d: any, i: number) => {
                      const width = 560 / data.daily.length;
                      return (
                        <g key={d.day}>
                          <rect
                            x={20 + i * width}
                            y={
                              140 -
                              (d.requests / Math.max(...data.daily.map((v: any) => v.requests))) *
                                110
                            }
                            width={Math.max(2, width - 8)}
                            height={
                              (d.requests / Math.max(...data.daily.map((v: any) => v.requests))) *
                              110
                            }
                            fill="var(--app-accent)"
                          >
                            <title>
                              {d.day +
                                ': ' +
                                d.requests +
                                ' workflows, ' +
                                d.failures +
                                ' failures'}
                            </title>
                          </rect>
                        </g>
                      );
                    })}
                  </svg>
                  <div className="chart-dates">
                    <span>{data.daily[0].day}</span>
                    <span>{data.daily.at(-1).day}</span>
                  </div>
                </>
              ) : (
                <Empty title="No workflow traffic yet">
                  The chart fills from actual submissions.
                </Empty>
              )}
            </section>
            <section className="operations-health">
              <h2>System health</h2>
              <dl>
                <div>
                  <dt>Database</dt>
                  <dd>{data.health.database ? 'Responding' : 'Unavailable'}</dd>
                </div>
                <div>
                  <dt>Queued workflows</dt>
                  <dd>{data.health.queue}</dd>
                </div>
                <div>
                  <dt>Process uptime</dt>
                  <dd>{Math.floor(data.health.uptimeSeconds / 60)} minutes</dd>
                </div>
                <div>
                  <dt>Sandbox sessions</dt>
                  <dd>{data.sandbox.sessions}</dd>
                </div>
                <div>
                  <dt>Sandbox time</dt>
                  <dd>{((data.sandbox.duration_ms || 0) / 1000).toFixed(0)}s</dd>
                </div>
              </dl>
              <h3>Telemetry exporters</h3>
              {Object.entries(data.telemetry).map(([name, active]) => (
                <div className="telemetry-state" key={name}>
                  <span className={active ? 'healthy' : 'inactive'} />
                  <strong>{name}</strong>
                  <small>{active ? 'Enabled' : 'Not reporting'}</small>
                </div>
              ))}
            </section>
          </div>
          <p className="field-note">
            Recorded text costs are estimates from model rates. Unpriced requests and infrastructure
            charges require invoice reconciliation. Credits charged are separate from provider
            expenditure. Estimated margins are unavailable until complete costs are reconciled.
          </p>
          <div className="section-heading">
            <h2>Operational alerts</h2>
          </div>
          {data.alerts.length ? (
            <div className="operations-alerts">
              {data.alerts.map((a: any) => (
                <article key={a.id}>
                  <Status status={a.severity} />
                  <div>
                    <strong>{a.message}</strong>
                    <small>
                      {a.kind} · {a.resource}
                    </small>
                  </div>
                  <button
                    className="button small"
                    onClick={async () => {
                      try {
                        await post('/admin/alerts/' + a.id + '/acknowledge');
                        await load();
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    <Check />
                    Acknowledge
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="inline-empty">No open alerts</div>
          )}
          <div className="section-heading">
            <h2>Provider and model performance</h2>
          </div>
          <div className="data-table-wrap">
            <table className="operations-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Requests</th>
                  <th>Tokens</th>
                  <th>Cost recorded</th>
                  <th>Mean workflow time</th>
                </tr>
              </thead>
              <tbody>
                {data.models.map((m: any) => (
                  <tr key={m.provider + m.model}>
                    <td>
                      {m.provider}
                      <small>{m.model}</small>
                    </td>
                    <td>{m.requests}</td>
                    <td>{m.tokens.toLocaleString()}</td>
                    <td>{money(m.cost_usd)}</td>
                    <td>{m.latency_ms === null ? '—' : (m.latency_ms / 1000).toFixed(1) + 's'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.models.length && <div className="inline-empty">No provider usage recorded</div>}
          </div>
          <div className="operations-grid">
            <section>
              <div className="section-heading">
                <h2>Account consumption</h2>
              </div>
              <div className="data-table-wrap">
                <table className="operations-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Tokens</th>
                      <th>Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byUser.map((u: any) => (
                      <tr key={u.id}>
                        <td>{u.name}</td>
                        <td>{u.tokens}</td>
                        <td>{money(u.cost_usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <div className="section-heading">
                <h2>Project consumption</h2>
              </div>
              <div className="data-table-wrap">
                <table className="operations-table">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th>Tokens</th>
                      <th>Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byProject.map((p: any) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td>{p.tokens}</td>
                        <td>{money(p.cost_usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
          <div className="section-heading">
            <h2>Subscription receipts</h2>
          </div>
          {data.revenue.length ? (
            <div className="receipt-list">
              {data.revenue.map((r: any) => (
                <p key={r.currency}>
                  {r.currency.toUpperCase()} {(r.amount_minor / 100).toFixed(2)} received through
                  verified paid invoices
                </p>
              ))}
            </div>
          ) : (
            <div className="inline-empty">No paid subscription invoices recorded</div>
          )}
          <div className="section-heading">
            <h2>Workflow history</h2>
          </div>
          <div className="data-table-wrap">
            <table className="operations-table">
              <thead>
                <tr>
                  <th>Workflow</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Trace</th>
                </tr>
              </thead>
              <tbody>
                {data.jobs.map((j: any) => (
                  <tr key={j.id}>
                    <td>
                      {j.kind}
                      <small>{j.id}</small>
                    </td>
                    <td>
                      <Status status={j.status} />
                      {j.error && <small>{j.error}</small>}
                    </td>
                    <td>{new Date(j.created_at).toLocaleString()}</td>
                    <td>
                      <button
                        className="button small"
                        onClick={async () => {
                          try {
                            setTrace({
                              job: j,
                              events: await api('/admin/jobs/' + j.id + '/activity'),
                            });
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.errors.length > 0 && (
            <>
              <div className="section-heading">
                <h2>Recent exceptions</h2>
              </div>
              {data.errors.map((e: any) => (
                <details className="operation-error" key={e.id}>
                  <summary>{e.message}</summary>
                  <pre>{JSON.stringify(e, null, 2)}</pre>
                </details>
              ))}
            </>
          )}
        </>
      )}
      {trace && (
        <Modal title="Workflow trace" close={() => setTrace(null)}>
          <p className="mono">{trace.job.id}</p>
          {trace.events
            .filter((e: any) => e.type !== 'delta')
            .map((e: any) => (
              <details className="operation-error" key={e.id}>
                <summary>
                  {e.type} · {new Date(e.created_at).toLocaleTimeString()}
                </summary>
                <pre>{JSON.stringify(JSON.parse(e.payload), null, 2)}</pre>
              </details>
            ))}
        </Modal>
      )}
      {grant && (
        <Modal title={'Grant credits to ' + grant.name} close={() => setGrant(null)}>
          {error && <ErrorNotice message={error} />}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (granting) return;
              setGranting(true);
              const f = new FormData(e.currentTarget);
              try {
                await post('/admin/credits', {
                  userId: grant.id,
                  amount: Number(f.get('amount')),
                  reason: f.get('reason'),
                });
                setGrant(null);
                update((v) => v + 1);
                await Promise.all([load(), refresh()]);
                notify('Credits granted and recorded');
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setGranting(false);
              }
            }}
          >
            <label>
              Credits
              <input name="amount" type="number" min="1" max="100000" required />
            </label>
            <label>
              Reason
              <input name="reason" minLength={3} maxLength={200} required />
            </label>
            <button disabled={granting} className="button primary">
              Grant credits
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
