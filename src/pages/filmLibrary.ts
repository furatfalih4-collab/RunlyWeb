import {
  initial,
  fps,
  maxSeconds,
  timelineSchema,
  type Timeline,
  type LibraryItem,
} from '../../shared/edit';

export type Footage = LibraryItem & {
  src: string;
  file: Blob;
  width: number;
  height: number;
  id: string;
};
type Stored = Omit<Footage, 'src'>;
export type Draft = {
  id: string;
  name: string;
  updated: number;
  timeline: Timeline;
  ids: string[];
};
export const emptyDraft = (t: Timeline): Timeline => ({ ...t, clips: [] });
const limit = 63 * 1024 * 1024;
export function validateMedia(t: Timeline, library: Footage[]) {
  const used = new Set(t.clips.map((c) => c.source ?? 0));
  const files = library.filter((v) => used.has(v.source));
  if (files.length !== used.size)
    throw Error('This timeline needs media that is no longer in your library.');
  if (files.reduce((sum, v) => sum + v.file.size, 0) > limit)
    throw Error('An edit can use up to 63 MB of source media. Choose smaller MP4s.');
}
export async function metadata(
  file: Blob,
  name: string,
  source: number,
  id = crypto.randomUUID() as string,
): Promise<Footage> {
  if (!file.size || file.size > limit) throw Error('Choose an MP4 up to 63 MB.');
  if ((await file.slice(4, 8).text()) !== 'ftyp') throw Error('Choose a playable MP4.');
  const src = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onerror = () => {
      URL.revokeObjectURL(src);
      reject(Error('Choose a playable MP4 up to 3 minutes and 4K.'));
    };
    video.onloadedmetadata = () => {
      const { videoWidth: width, videoHeight: height, duration } = video;
      if (
        !(duration >= 0.1 && duration <= maxSeconds) ||
        !width ||
        !height ||
        width * height > 9000000
      )
        return video.dispatchEvent(new Event('error'));
      resolve({
        id,
        source,
        file,
        name: name.slice(0, 255),
        frames: Math.floor(duration * fps),
        src,
        width,
        height,
      });
    };
    video.src = src;
  });
}

// Keep blobs out of React history. Only compact frame data is written on edits.
export function filmStore(owner: string) {
  async function request<T>(operation: (s: IDBObjectStore) => IDBRequest<T>, read = false) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('runly-film-' + owner, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('media');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction('media', read ? 'readonly' : 'readwrite');
        const r = operation(tx.objectStore('media'));
        tx.oncomplete = () => resolve(r.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }
  return {
    async load() {
      const [media, draft] = await Promise.all([
        request((s) => s.getAll(IDBKeyRange.bound('video:', 'video;')), true) as Promise<Stored[]>,
        request((s) => s.getAll(IDBKeyRange.bound('edit:', 'edit;')), true) as Promise<Draft[]>,
      ]);
      const files = media.sort((a, b) => a.source - b.source);
      const recent = draft.sort((a, b) => b.updated - a.updated);
      const parsed = timelineSchema.safeParse(recent[0]?.timeline);
      const timeline =
        parsed.success &&
        parsed.data.clips.every((c) =>
          files.some(
            (f) => f.source === c.source && f.id === recent[0].ids[f.source] && c.end <= f.frames,
          ),
        )
          ? parsed.data
          : undefined;
      return { files, timeline, recent };
    },
    add(item: Footage) {
      const { id, source, name, frames, file, width, height } = item;
      return request((s) =>
        s.add({ id, source, name, frames, file, width, height }, 'video:' + source),
      );
    },
    remove(item: Footage) {
      return request((s) => s.delete('video:' + item.source));
    },
    forget(id: string) {
      return request((s) => s.delete('edit:' + id));
    },
    save(t: Timeline, files: Footage[], id: string, name: string) {
      const ids: string[] = [];
      for (const f of files) ids[f.source] = f.id;
      const draft = { ids, timeline: t, id, name, updated: Date.now() };
      return request((s) => s.put(draft, 'edit:' + id)).then(() => draft);
    },
  };
}

import { z } from 'zod';
const draftSchema = z.object({
  id: z.uuid(),
  name: z.string().max(255),
  updated: z.number().int(),
  ids: z.array(z.uuid().nullable()).max(12),
  timeline: timelineSchema,
});
export function driveStore(account: string) {
  const refs = new Map<string, string>();
  let sequence = Promise.resolve();
  async function send(path: string, method = 'GET', body?: Blob) {
    const res = await fetch('/api/film-drive' + path, {
      method,
      headers: {
        'X-Runly-Drive': account,
        ...(body ? { 'Content-Type': 'application/octet-stream' } : {}),
      },
      body,
      cache: 'no-store',
    });
    if (!res.ok) throw Error((await res.json()).error || 'Reconnect Google Drive.');
    return res;
  }
  async function upload(key: string, kind: string, name: string, blob: Blob, source?: number) {
    const params = new URLSearchParams({ key, name, kind });
    if (source !== undefined) params.set('source', String(source));
    if (refs.has(key)) params.set('update', refs.get(key)!);
    const res = await (await send('?' + params, 'POST', blob)).json();
    refs.set(key, res.id);
  }
  async function trash(key: string) {
    await sequence;
    if (!refs.has(key)) throw Error('File not found in Drive.');
    await send('/' + refs.get(key), 'DELETE');
    refs.delete(key);
  }
  return {
    async load() {
      const records = await (await send('')).json();
      const files: Stored[] = [],
        recent: Draft[] = [];
      for (const r of records) {
        const { key, kind, source } = r.appProperties;
        if (!z.uuid().safeParse(key).success || refs.has(key)) continue;
        refs.set(key, r.id);
        if (kind === 'draft') {
          const raw = await (await send('/' + r.id)).json();
          const empty = raw.timeline?.clips?.length === 0;
          if (empty) raw.timeline = initial(300);
          const d = draftSchema.safeParse(raw);
          if (d.success && d.data.id === key) {
            const t = d.data.timeline;
            if (empty) t.clips = [];
            recent.push({ ...d.data, ids: d.data.ids.map((id) => id || ''), timeline: t });
          }
        } else if (kind === 'source' && files.length < 12 && /^(?:[0-9]|1[01])$/.test(source)) {
          if (files.some((f) => f.source === +source))
            throw Error('Two Drive library items use the same slot. Check Drive before editing.');
          const f = await metadata(await (await send('/' + r.id)).blob(), r.name, +source, key);
          URL.revokeObjectURL(f.src);
          files.push(f);
        }
      }
      recent.sort((a, b) => b.updated - a.updated);
      files.sort((a, b) => a.source - b.source);
      const latest = recent[0];
      if (
        latest?.timeline.clips.some(
          (c) =>
            !files.some(
              (f) => f.source === c.source && latest.ids[f.source] === f.id && c.end <= f.frames,
            ),
        )
      )
        throw Error(
          'A source file for the latest draft is missing. Restore it in Drive and retry.',
        );
      return { files, recent, timeline: latest?.timeline };
    },
    add: (f: Footage) => upload(f.id, 'source', f.name, f.file, f.source),
    remove: (f: Footage) => trash(f.id),
    forget: trash,
    save(timeline: Timeline, files: Footage[], id: string, name: string) {
      const ids: string[] = [];
      for (const f of files) ids[f.source] = f.id;
      const draft = { ids, timeline, id, name, updated: Date.now() };
      const task = sequence.then(() =>
        upload(id, 'draft', name, new Blob([JSON.stringify(draft)])),
      );
      sequence = task.catch(() => {});
      return task.then(() => draft);
    },
  };
}
