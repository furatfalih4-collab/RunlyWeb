import { all, one, run, safePath } from './db.js';
// Legacy project API clients keep their original store. The chat UI and its tools always use chat IDs.
export function filesFor(projectId: string, chatId?: string) {
  const table = chatId ? 'chat_files' : 'files',
    column = chatId ? 'chat_id' : 'project_id',
    key = chatId || projectId;
  const source = table + ' WHERE ' + column + '=?';
  return {
    list: () => all('SELECT path,content,updated_at FROM ' + source + ' ORDER BY path', key),
    read: (path: string) =>
      one('SELECT content FROM ' + source + ' AND path=?', key, safePath(path)),
    save(path: string, content: string) {
      safePath(path);
      const usage = one(
        'SELECT COUNT(*) n,COALESCE(SUM(length(content)),0) bytes FROM ' + source + ' AND path<>?',
        key,
        path,
      )!;
      if (usage.n >= 200 || usage.bytes + content.length > 2000000 || content.length > 200000)
        throw Object.assign(new Error('File storage limit reached'), { status: 413 });
      run(
        'INSERT INTO ' +
          table +
          ' VALUES(?,?,?,?) ON CONFLICT DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at',
        key,
        path,
        content,
        Date.now(),
      );
    },
  };
}
