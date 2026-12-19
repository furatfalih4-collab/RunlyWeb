import { VideoPreview } from '../design/VideoPreview';
import { useState, useEffect, useCallback } from 'react';
import { api, post } from '../api';
import { Modal, Select, ErrorNotice } from '../components';
import { ArrowUpFromLine, FolderOpen } from 'lucide-react';
import './delivery.css';
type Account = { id: string; provider: string; account_name: string; status: string };
type Delivery = {
  id: string;
  provider: string;
  account_name: string;
  status: string;
  title: string;
  job_id?: string;
  remote_id?: string;
};
type FileItem = { id: string; kind: string; created_at: number };
type DriveFile = { id: string; name: string; webViewLink: string };
export function PersonalConnection({
  reload,
  linked,
}: {
  reload: () => Promise<unknown>;
  linked: boolean;
}) {
  const [open, show] = useState(false),
    [busy, wait] = useState(false),
    [error, report] = useState('');
  return (
    <>
      <button className="button" onClick={() => show(true)}>
        {linked ? 'Reconnect' : 'Connect Higgsfield'}
      </button>
      {open && (
        <Modal title="Connect Higgsfield" close={() => show(false)}>
          <form
            className="delivery-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              wait(true);
              report('');
              const credential = new FormData(form).get('credential');
              form.reset();
              try {
                await post('/connections/higgsfield/link', { credential });
                await reload();
                show(false);
              } catch (err) {
                report((err as Error).message);
              } finally {
                wait(false);
              }
            }}
          >
            <p>
              Use your own{' '}
              <a href="https://open.higgsfield.ai/api-keys" target="_blank" rel="noreferrer">
                Higgsfield API credential
              </a>
              . Your Higgsfield account pays for each generation. Runly encrypts the credential and
              removes it when you disconnect.
            </p>
            <label>
              Key ID and secret
              <input
                required
                type="password"
                placeholder="Key ID:Secret"
                autoComplete="off"
                name="credential"
                maxLength={1024}
              />
            </label>
            {error && <ErrorNotice message={error} />}
            <button disabled={busy} className="button primary">
              {busy ? 'Verifying…' : 'Verify and connect'}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function DeliveryDesk({ accounts }: { accounts: Account[] }) {
  const [data, setData] = useState<{ media: FileItem[]; requests: Delivery[] }>({
      media: [],
      requests: [],
    }),
    [error, report] = useState(''),
    [busy, wait] = useState(false);
  const [open, show] = useState<Delivery | 'new' | 'drive' | null>(null),
    [dest, pick] = useState(''),
    [file, select] = useState(''),
    [title, name] = useState(''),
    [files, list] = useState<DriveFile[]>([]),
    [chats, setChats] = useState<{ id: string; name: string }[]>([]);
  const load = useCallback(
    () =>
      api('/transfers')
        .then(setData)
        .catch((e) => report(e.message)),
    [],
  );
  useEffect(() => {
    if (accounts.length) void load();
  }, [accounts, load]);
  const targets = accounts.filter(
    (a) => a.status === 'connected' && ['youtube', 'drive'].includes(a.provider),
  );
  const drive = targets.find((a) => a.provider === 'drive');
  const draft = typeof open === 'object' ? open : null;
  const provider = draft?.provider || targets.find((a) => a.id === dest)?.provider;
  const selection = draft?.job_id || file;
  const pending = data.requests.filter((r) => r.status === 'pending');
  async function act(work: () => Promise<unknown>, close = true) {
    wait(true);
    report('');
    try {
      await work();
      if (close) {
        show(null);
        await load();
      }
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const browse = (a: string) => api('/drive/' + a + '/files').then((d) => list(d.files || []));
  function review(d: Delivery | 'new') {
    show(d);
    pick(targets[0]?.id || '');
    const asset = new URLSearchParams(window.location.search).get('media');
    select(
      d === 'new' &&
        data.media.some(
          (m) => m.id === asset && (m.kind === 'video' || targets[0]?.provider === 'drive'),
        )
        ? asset || ''
        : '',
    );
    name('');
    report('');
    if (d !== 'new' && d.provider === 'higgsfield')
      void act(() => api('/chats').then(setChats), false);
  }
  if (!targets.length && !data.requests.length && !error) return null;
  return (
    <section className="delivery-desk">
      {targets.length > 0 && (
        <button className="button" onClick={() => review('new')}>
          <ArrowUpFromLine />
          Send media
        </button>
      )}
      {drive && (
        <button
          className="button"
          onClick={() => {
            show('drive');
            pick(drive.id);
            list([]);
            void act(() => browse(drive.id), false);
          }}
        >
          <FolderOpen />
          Drive files
        </button>
      )}
      {error && !open && <ErrorNotice message={error} />}
      {pending.map((r) => (
        <div className="delivery-line" key={r.id}>
          <span>
            {r.provider} · {r.title}
          </span>
          <button className="button" onClick={() => review(r)}>
            Review
          </button>
        </div>
      ))}
      {data.requests
        .filter((r) => r.status !== 'pending')
        .slice(0, 5)
        .map((r) => (
          <p key={r.id}>
            {r.title} · {r.account_name} ·{' '}
            {r.status === 'review' ? 'Check the destination before retrying' : r.status}
          </p>
        ))}
      {open && (
        <Modal
          title={open === 'drive' ? 'Google Drive' : draft ? 'Review delivery' : 'Send media'}
          close={() => !busy && show(null)}
          scrollBody
        >
          {error && <ErrorNotice message={error} />}
          {open === 'drive' ? (
            <div className="delivery-form">
              <Select
                label="Drive account"
                value={dest}
                onChange={(v) => {
                  pick(v);
                  list([]);
                  void act(() => browse(v), false);
                }}
              >
                {targets
                  .filter((a) => a.provider === 'drive')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
              </Select>
              <p>
                {busy
                  ? 'Checking Drive…'
                  : files.length
                    ? 'Recent files available to Runly'
                    : 'No files shared with Runly yet.'}
              </p>
              {files.map((f) => (
                <form
                  className="delivery-line"
                  key={f.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = new FormData(e.currentTarget).get('name');
                    void act(async () => {
                      await post('/drive/' + dest + '/rename', { file: f.id, name });
                      await browse(dest);
                    }, false);
                  }}
                >
                  <a href={f.webViewLink} target="_blank" rel="noreferrer">
                    Open
                  </a>
                  <input name="name" aria-label="File name" defaultValue={f.name} required />
                  <button className="button" disabled={busy}>
                    Rename
                  </button>
                </form>
              ))}
            </div>
          ) : (
            <form
              className="delivery-form"
              onSubmit={(e) => {
                e.preventDefault();
                void act(() =>
                  draft
                    ? post('/transfers/' + draft.id + '/confirm', {
                        confirmed: true,
                        ...(provider === 'higgsfield' ? { chatId: file } : { jobId: selection }),
                      })
                    : post('/transfers', { provider, connectionId: dest, title, jobId: file }),
                );
              }}
            >
              {draft ? (
                <>
                  <strong>{draft.title}</strong>
                  <p>
                    {draft.provider} · {draft.account_name}
                  </p>
                </>
              ) : (
                <>
                  <Select
                    label="Destination"
                    value={dest}
                    onChange={(v) => {
                      pick(v);
                      select('');
                    }}
                  >
                    {targets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.provider} · {a.account_name}
                      </option>
                    ))}
                  </Select>
                  <label>
                    {provider === 'drive' ? 'File name' : 'Video title'}
                    <input
                      required
                      value={title}
                      maxLength={100}
                      onChange={(e) => name(e.target.value)}
                    />
                  </label>
                </>
              )}
              {provider === 'higgsfield' ? (
                <>
                  <p>Generate one 720p Soul Standard image using your own Higgsfield balance.</p>
                  <Select label="Save in chat" value={file} onChange={select}>
                    <option value="">Choose a chat</option>
                    {chats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </>
              ) : (
                <>
                  {!draft?.job_id && (
                    <Select label="Media" value={file} onChange={select}>
                      <option value="">Choose a saved result</option>
                      {data.media
                        .filter((m) => provider !== 'youtube' || m.kind === 'video')
                        .map((m, i) => (
                          <option value={m.id} key={m.id}>
                            {m.kind} {i + 1} · {new Date(m.created_at).toLocaleString()}
                          </option>
                        ))}
                    </Select>
                  )}
                  {selection &&
                    (provider === 'youtube' ||
                    data.media.find((m) => m.id === selection)?.kind === 'video' ? (
                      <VideoPreview src={'/api/media/' + selection} />
                    ) : (
                      <img alt="Selected media" src={'/api/media/' + selection} />
                    ))}
                  {provider === 'youtube' && (
                    <p>This upload will be private. You control visibility in YouTube Studio.</p>
                  )}
                </>
              )}
              <button disabled={busy || !selection} className="button primary">
                {busy
                  ? 'Working…'
                  : !draft
                    ? 'Prepare for review'
                    : provider === 'higgsfield'
                      ? 'Confirm generation'
                      : provider === 'drive'
                        ? 'Confirm save to Drive'
                        : 'Confirm private upload'}
              </button>
              {draft && (
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() =>
                    void act(() => api('/transfers/' + draft.id, { method: 'DELETE' }))
                  }
                >
                  Discard draft
                </button>
              )}
            </form>
          )}
        </Modal>
      )}
    </section>
  );
}
