import { Field } from '../design/Field';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  LayoutGrid,
  List,
  FileCode2,
  Search,
  Plus,
  Download,
  ChartNoAxesColumn,
  History,
  Workflow,
  ExternalLink,
  Copy,
  Upload,
} from 'lucide-react';
import '../design/studio-panels.css';
import { api } from '../api';
import { ErrorNotice, Modal } from '../components';
import { useApp } from '../App';
import type { ProjectFile } from '../../shared/types';

type LibraryProps = {
  files: ProjectFile[];
  chatId: string;
  open: (file: ProjectFile) => void;
  create?: () => void;
  download: () => void;
};
export function FileLibrary({ files, chatId, open, create, download }: LibraryProps) {
  const { user } = useApp();
  const key = 'runly-stars:' + user?.id + ':' + chatId;
  const [saved, setSaved] = useState<string[]>(() => JSON.parse(localStorage.getItem(key) || '[]'));
  const [query, search] = useState(''),
    [list, toggleList] = useState(false),
    [filter, filterSaved] = useState(false),
    [order, sort] = useState('recent');
  const favorites = files.filter((f) => saved.includes(f.path));
  const shown = (filter ? favorites : files)
    .filter((f) => f.path.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) =>
      order === 'recent' ? b.updated_at - a.updated_at : a.path.localeCompare(b.path),
    );
  return (
    <section className="library">
      <header>
        <h2>Files</h2>
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search files"
            placeholder="Search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {create && (
          <button className="button primary" onClick={create}>
            <Plus />
            New file
          </button>
        )}
      </header>
      <h3>Collections</h3>
      <button className="saved-files" aria-pressed={filter} onClick={() => filterSaved(!filter)}>
        <span>
          <Bookmark fill={filter ? 'currentColor' : 'none'} />
        </span>
        Favorites
        <small>
          {favorites.length} {favorites.length === 1 ? 'file' : 'files'}
        </small>
      </button>
      <nav aria-label="File display">
        <button onClick={() => filterSaved(false)} aria-pressed={!filter}>
          All files · {files.length}
        </button>
        <Field value={order} label="Sort files" onChange={(next) => sort(next)}>
          <option value="recent">Updated</option>
          <option value="name">Name</option>
        </Field>
        <button
          title="Grid"
          aria-label="Grid"
          aria-pressed={!list}
          onClick={() => toggleList(false)}
        >
          <LayoutGrid />
        </button>
        <button title="List" aria-label="List" aria-pressed={list} onClick={() => toggleList(true)}>
          <List />
        </button>
        {files.length > 0 && (
          <button title="Download ZIP" aria-label="Download ZIP" onClick={download}>
            <Download />
          </button>
        )}
      </nav>
      <div className={'library-items' + (list ? ' rows' : '')}>
        {shown.map((file) => (
          <div key={file.path}>
            <button title={file.path} onClick={() => open(file)}>
              <FileCode2 />
              <span>{file.path}</span>
              <small>{new Date(file.updated_at).toLocaleDateString()}</small>
            </button>
            <button
              aria-label={'Favorite ' + file.path}
              aria-pressed={saved.includes(file.path)}
              onClick={() => {
                const next = saved.includes(file.path)
                  ? saved.filter((x) => x !== file.path)
                  : [...saved, file.path];
                localStorage.setItem(key, JSON.stringify(next));
                setSaved(next);
              }}
            >
              <Bookmark fill={saved.includes(file.path) ? 'currentColor' : 'none'} />
            </button>
          </div>
        ))}
      </div>
      {!shown.length && (
        <p>
          {query
            ? 'No matching files.'
            : filter
              ? 'Bookmark a file to keep it here on this device.'
              : 'Files created in this chat will appear here.'}
        </p>
      )}
    </section>
  );
}

type Publication = { id: string; path: string; views: number; published_at: number };
type SiteProps = {
  chatId: string;
  page?: string;
  owner: boolean;
  blocked: boolean;
  close: () => void;
};
function Site({
  chatId,
  page,
  owner,
  blocked,
  close,
  analytics = false,
}: SiteProps & { analytics?: boolean }) {
  const { notify } = useApp();
  const endpoint = '/chats/' + chatId + '/publication';
  const [release, setRelease] = useState<Publication | null>(),
    [error, fail] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    api<Publication | null>(endpoint)
      .then((data) => {
        if (alive) setRelease(data);
      })
      .catch((e) => {
        if (alive) fail(e.message);
      });
    return () => {
      alive = false;
    };
  }, [endpoint]);
  async function update(method: 'PUT' | 'DELETE') {
    setBusy(true);
    fail('');
    try {
      const result = await api<Publication>(endpoint, {
        method,
        body: method === 'PUT' ? JSON.stringify({ path: page }) : undefined,
      });
      setRelease(method === 'PUT' ? result : null);
      notify(method === 'PUT' ? 'Published for project members' : 'Unpublished');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const url = release ? location.origin + '/api/published/' + release.id : '';
  return (
    <section className="studio-release">
      {analytics && <h2>Analytics</h2>}
      {error && <ErrorNotice message={error} />}
      {release === undefined ? (
        !error && <p role="status">Checking publication…</p>
      ) : (
        <>
          {analytics && release && (
            <>
              <strong>{release.views.toLocaleString()}</strong>
              <p>
                Page opens since {new Date(release.published_at).toLocaleString()}, including repeat
                views.
              </p>
            </>
          )}
          {release ? (
            <>
              <b>{release.path}</b>
              <div>
                <input
                  readOnly
                  aria-label="Published link"
                  value={url}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  className="icon-button"
                  aria-label="Copy link"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      notify('Link copied');
                    } catch {
                      fail('Select the link and copy it manually.');
                    }
                  }}
                >
                  <Copy />
                </button>
                <a
                  className="icon-button"
                  aria-label="View published page"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink />
                </a>
              </div>
            </>
          ) : (
            <h3>{analytics ? 'Publish a page to track opens' : 'Not published'}</h3>
          )}
          <p>
            Only approved members of this project can open the link. Publishing saves a copy of one
            HTML page with its inline styles and scripts. Edits stay private until you publish
            again.
          </p>
          {!owner ? (
            <p>Only the project owner can publish.</p>
          ) : (
            <>
              {!page ? (
                <p>Select an HTML page to publish.</p>
              ) : blocked ? (
                <p>Finish the build and save any edits before publishing.</p>
              ) : (
                <p>
                  {release ? 'Replacing this page resets its view count. ' : ''}Selected page ·{' '}
                  {page}
                </p>
              )}
              <footer>
                {release && (
                  <button className="button" disabled={busy} onClick={() => void update('DELETE')}>
                    Unpublish
                  </button>
                )}
                <button
                  className="button primary"
                  disabled={busy || !page || blocked}
                  onClick={() => void update('PUT')}
                >
                  <Upload />
                  {release ? 'Publish changes' : 'Publish'}
                </button>
              </footer>
            </>
          )}
        </>
      )}
      {!analytics && (
        <button className="button" onClick={close}>
          Done
        </button>
      )}
    </section>
  );
}
export function PublishDialog(props: SiteProps) {
  return (
    <Modal title="Publish to project" close={props.close}>
      <Site {...props} />
    </Modal>
  );
}
export function MoreTools({ runs, ...props }: SiteProps & { runs: () => void }) {
  return (
    <div className="more-tools">
      <nav aria-label="Project tools">
        <span aria-current="page" title="Analytics">
          <ChartNoAxesColumn />
        </span>
        <button onClick={runs} aria-label="Runs" title="Runs">
          <History />
        </button>
        <Link to="/connect" aria-label="Connected accounts" title="Connected accounts">
          <Workflow />
        </Link>
      </nav>
      <Site {...props} analytics />
    </div>
  );
}
