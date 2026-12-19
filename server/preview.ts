import { parse, serialize, type DefaultTreeAdapterMap } from 'parse5';
import { posix } from 'node:path';
import { all } from './db.js';

type Element = DefaultTreeAdapterMap['element'];
const mime: Record<string, string> = {
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
};
export function assemblePage(chat: string, path: string, content: string, interactive: boolean) {
  if (!/<(?:script|link|img|a)\b/i.test(content)) return content;
  const files = new Map(
    all<{ path: string; content: string }>(
      'SELECT path,content FROM chat_files WHERE chat_id=?',
      chat,
    ).map((f) => [f.path, f.content]),
  );
  const document = parse(content);
  let changed = false,
    navigation = false;
  // Resolve only files in this conversation. The sandbox never fetches assets with session cookies.
  function local(raw: string, relative = path) {
    if (!raw || /^(?:[a-z]+:|\/\/|#)/i.test(raw)) return;
    try {
      const file = posix
        .resolve('/', posix.dirname(relative), decodeURIComponent(raw.split(/[?#]/)[0]))
        .slice(1);
      return [file, file + '/index.html', file + '.html', file || 'index.html'].find((p) =>
        files.has(p),
      );
    } catch {
      return;
    }
  }
  const embedded = new Map<string, string>();
  let size = 0;
  function data(file: string) {
    const type = mime[posix.extname(file)];
    if (!type) return;
    if (!embedded.has(file)) {
      let body = files.get(file)!;
      if (type === 'text/css')
        body = body.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, (full, ref) => {
          const asset = local(ref, file);
          return asset?.endsWith('.svg') ? 'url(' + data(asset) + ')' : full;
        });
      embedded.set(file, 'data:' + type + ';base64,' + Buffer.from(body).toString('base64'));
    }
    const value = embedded.get(file)!;
    size += value.length;
    if (size > 12_000_000)
      throw Object.assign(new Error('Preview assets exceed 12 MB'), { status: 413 });
    return value;
  }
  const walk = (node: DefaultTreeAdapterMap['node']) => {
    if ('tagName' in node) {
      const el: Element = node;
      const attr = el.attrs.find(
        (a) => a.name === (['a', 'link'].includes(el.tagName) ? 'href' : 'src'),
      );
      const file = attr && local(attr.value);
      if (file && attr) {
        if (el.tagName === 'a' && interactive && /\.html$/i.test(file)) {
          attr.value =
            '/api/chats/' + encodeURIComponent(chat) + '/preview?path=' + encodeURIComponent(file);
          el.attrs.push({ name: 'data-runly-path', value: file });
          changed = navigation = true;
        } else if (
          (el.tagName === 'script' && /\.m?js$/.test(file)) ||
          (el.tagName === 'link' && file.endsWith('.css')) ||
          (el.tagName === 'img' && file.endsWith('.svg'))
        ) {
          attr.value = data(file)!;
          changed = true;
        }
      }
    }
    if ('childNodes' in node) node.childNodes.forEach(walk);
  };
  walk(document);
  if (!changed) return content;
  // In an embedded preview the host picks the page so the address, editor and refresh stay in sync.
  return (
    serialize(document) +
    (navigation
      ? `<script>if(window.parent!==window)addEventListener('click',function(event){
 const a=event.target.closest('a[data-runly-path]');if(!a||event.defaultPrevented)return;
 event.preventDefault();parent.postMessage({type:'runly:page',path:a.dataset.runlyPath},'*');
 });</script>`
      : '')
  );
}
