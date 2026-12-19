import { Field } from '../design/Field';
import { Traffic } from './Traffic';
import { BetaControl } from './WaitlistRoster';
import { Management } from './Management';
import './management.css';
import { useEffect, useState } from 'react';
import { RefreshCw, Activity, Users, Coins, Clock, Check } from 'lucide-react';
import { api, post } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading, Modal, Status } from '../components';
export default function Operations() {
  const [granting, setGranting] = useState(false);
  const { user, notify, refresh } = useApp();
  const [section, setSection] = useState('Overview');
  const [filter, setFilter] = useState('All');
  const [refreshing, setRefreshing] = useState(false);
  const [version, update] = useState(0);
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(''),
    [trace, setTrace] = useState<any>(null),
    [grant, setGrant] = useState<any>(null);
  const load = async () => {
    setRefreshing(true);
    try {
      const [base, operations] = await Promise.all([api('/admin'), api('/admin/operations')]);
      setError('');
      setData({ ...base, ...operations });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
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
          <h1>Admin dashboard</h1>
          <p>
            {data
              ? 'Updated ' + new Date(data.snapshotAt).toLocaleTimeString()
              : 'Loading activity…'}
          </p>
        </div>
        <button
          className="button"
          disabled={refreshing}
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
          'Workflows',
          'Usage',
          'Waitlist',
          'Accounts & billing',
          'Projects & chats',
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
      ) : !['Overview', 'Usage', 'Workflows'].includes(section) ? (
        <Management key={section + version} section={section} grant={setGrant} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {section === 'Overview' && (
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
                    'Provider cost',
                    money(data.totals.recordedCost),
                    money(data.finances.pending / 1e9) + ' on hold',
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
                <Traffic days={data.daily} />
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
                      <dd>
                        {Math.floor(data.health.uptimeSeconds / 60)}m{' '}
                        {data.health.uptimeSeconds % 60}s
                      </dd>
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
                  <h3>Review</h3>
                  <div className="inbox-actions">
                    <button onClick={() => setSection('Waitlist')}>
                      Waitlist members <b>{data.inbox.waiting}</b>
                    </button>
                    <button onClick={() => setSection('Waitlist')}>
                      Open support requests <b>{data.inbox.unresolved}</b>
                    </button>
                    <button onClick={() => setSection('Accounts & billing')}>
                      Suspended accounts <b>{data.inbox.suspended}</b>
                    </button>
                  </div>
                </section>
              </div>
            </>
          )}
          {section === 'Usage' && <BudgetReport data={data} />}
          {section === 'Overview' && (
            <section className="operations-alert-panel" aria-labelledby="operations-alert-title">
              <h2 id="operations-alert-title">Operational alerts</h2>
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
            </section>
          )}
          {section === 'Usage' && (
            <>
              <div className="section-heading">
                <h2>Provider usage</h2>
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
                        <td>
                          {m.latency_ms === null ? '—' : (m.latency_ms / 1000).toFixed(1) + 's'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.models.length && (
                  <div className="inline-empty">No provider usage recorded</div>
                )}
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
                          <th>Charged</th>
                          <th>Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.byUser.map((u: any) => (
                          <tr key={u.id}>
                            <td>{u.name}</td>
                            <td>{money(u.spent / 1e9)}</td>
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
                      {r.currency.toUpperCase()} {(r.amount_minor / 100).toFixed(2)} received
                      through verified paid invoices
                    </p>
                  ))}
                </div>
              ) : (
                <div className="inline-empty">No paid subscription invoices recorded</div>
              )}
            </>
          )}
          {section === 'Workflows' && (
            <>
              <div className="section-heading">
                <h2>Workflow history</h2>
                <Field label="Filter workflows" value={filter} onChange={(next) => setFilter(next)}>
                  {Array.from(
                    new Set<string>(['All', 'failed', ...data.jobs.map((job: any) => job.status)]),
                  ).map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </Field>
              </div>
              <div className="data-table-wrap">
                <table className="operations-table">
                  <thead>
                    <tr>
                      <th>Workflow</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Trace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!data.jobs.some((j: any) => filter === 'All' || j.status === filter) && (
                      <tr>
                        <td colSpan={4}>No matching workflows in the last 100 runs</td>
                      </tr>
                    )}
                    {data.jobs
                      .filter((j: any) => filter === 'All' || j.status === filter)
                      .map((j: any) => (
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
            </>
          )}
          {section === 'Workflows' && data.errors.length > 0 && (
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
              Bonus credits (100 credits = $1)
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

function BudgetReport({ data }: { data: any }) {
  const f = data.finances;
  const revenue = f.receipts / 100,
    cost = data.totals.recordedCost + f.historical_infra;
  const incomplete = f.missing + f.missing_infra + f.foreign_receipts;
  const dollars = (n: number) =>
    n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
  return (
    <section aria-label="Budget summary">
      <div className="operations-metrics">
        {[
          ['USD receipts', dollars(revenue)],
          ['Provider costs', dollars(cost)],
          ['Budget used', dollars(f.spent / 1e9)],
          [
            'Estimated margin',
            incomplete || !revenue ? '—' : (((revenue - cost) / revenue) * 100).toFixed(1) + '%',
          ],
        ].map(([label, value]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <p className="field-note">
        {incomplete
          ? 'Margin unavailable. Review ' +
            (f.missing + f.missing_infra) +
            ' unpriced entries and ' +
            f.foreign_receipts +
            ' non-USD invoices.'
          : 'Lifetime receipts less recorded provider costs ' + dollars(revenue - cost) + '.'}{' '}
        Costs use server rates and measured usage. Receipts include prepaid periods. Fees, refunds
        and overhead are excluded. Budget used counts settled runs since tracking began.
      </p>
    </section>
  );
}
