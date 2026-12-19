import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Download, FolderOpen, Image, Film } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../App';
import { ErrorNotice, Loading } from '../components';
import { PageHeading } from './Library';
import { VideoPreview } from '../design/VideoPreview';
import { SearchField } from '../design/SearchField';
import { driveStore, filmStore } from './filmLibrary';

type Asset = {
  id: string;
  name: string;
  kind: 'image' | 'video';
  src: string;
  extension: string;
  project_id?: string;
  project_name: string;
};

export default function Assets() {
  const { user, config } = useApp();
  const [assets, setAssets] = useState<Asset[]>();
  const [editorAssets, setEditorAssets] = useState<Asset[]>([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('All media');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const urls: string[] = [];
    const signal = controller.signal;
    api<Asset[]>('/assets', { signal })
      .then(setAssets)
      .catch((e) => {
        if (!signal.aborted) setError(e.message);
      });
    async function loadEditor() {
      const stores: Pick<ReturnType<typeof filmStore>, 'load'>[] = [filmStore(user.id)];
      if (!config.localEditor) {
        const data = await api('/connections', { signal });
        for (const account of data.accounts) {
          if (
            account.provider === 'drive' &&
            account.status === 'connected' &&
            account.scopes.split(' ').includes('https://www.googleapis.com/auth/drive.file')
          )
            stores.push(driveStore(account.id));
        }
      }
      const results = await Promise.allSettled(stores.map((store) => store.load()));
      if (signal.aborted) return;
      const files = results.flatMap((r) => (r.status === 'fulfilled' ? r.value.files : []));
      const unique = [...new Map(files.map((file) => [file.id, file])).values()];
      setEditorAssets(
        unique.map((file) => {
          const src = URL.createObjectURL(file.file);
          urls.push(src);
          return {
            id: file.id,
            name: file.name,
            kind: 'video',
            src,
            extension: 'mp4',
            project_name: 'Video editor library',
          };
        }),
      );
      if (results.some((r) => r.status === 'rejected'))
        setError('Some editor media could not be loaded.');
    }
    void loadEditor().catch((e) => {
      if (!signal.aborted) setError(e.message);
    });
    return () => {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [user.id, config.localEditor]);

  const items = [
    ...(assets ?? []),
    ...editorAssets.filter((item) => !assets?.some((asset) => asset.id === item.id)),
  ];
  const visible = items.filter(
    (a) =>
      (filter === 'All media' || (filter === 'Images' ? a.kind === 'image' : a.kind === 'video')) &&
      `${a.name} ${a.project_name}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className="page asset-page">
      <PageHeading
        title="Library"
        description="Find the images, videos and source footage from across your workspace."
      />
      <div className="asset-toolbar">
        <div className="asset-filters" aria-label="Filter assets">
          {['All media', 'Images', 'Videos'].map((name) => (
            <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
              {name}
            </button>
          ))}
        </div>
        <SearchField label="Search assets" value={query} onChange={setQuery} />
      </div>
      {error && <ErrorNotice message={error} />}
      {!assets && !error && <Loading />}
      {visible.length ? (
        <div className="asset-grid">
          {visible.map((asset) => (
            <article className="asset-card" key={asset.id}>
              <div className="asset-visual">
                {asset.kind === 'image' ? (
                  <img loading="lazy" src={asset.src} alt={asset.name} />
                ) : (
                  <VideoPreview src={asset.src} />
                )}
              </div>
              <div className="asset-card-body">
                <span className="asset-kind">
                  {asset.kind === 'image' ? <Image size={14} /> : <Film size={14} />} {asset.kind}
                </span>
                <h2 title={asset.name}>{asset.name}</h2>
                <p>{asset.project_name}</p>
                <div className="asset-actions">
                  <a
                    className="button"
                    href={asset.src}
                    download={asset.id + '.' + asset.extension}
                  >
                    <Download size={16} /> Download
                  </a>
                  {asset.kind === 'video' ? (
                    <Link
                      className="button"
                      to={asset.project_id ? '/editor?source=' + asset.id : '/editor?view=assets'}
                    >
                      Open editor <ArrowUpRight size={16} />
                    </Link>
                  ) : (
                    asset.project_id && (
                      <Link className="button" to={'/project/' + asset.project_id}>
                        Project <ArrowUpRight size={16} />
                      </Link>
                    )
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        assets && (
          <div className="asset-empty">
            <FolderOpen size={32} />
            <h2>{items.length ? 'No matching assets' : 'Your library is ready'}</h2>
            <p>
              {items.length
                ? 'Try a different search or filter.'
                : 'Create an image or import footage into the video editor to see it here.'}
            </p>
            <div>
              <Link className="button primary" to="/studio">
                Create image
              </Link>
              <Link className="button" to="/editor?view=assets">
                Import video
              </Link>
            </div>
          </div>
        )
      )}
    </div>
  );
}
