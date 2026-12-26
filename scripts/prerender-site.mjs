import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  missingDetails,
  privatePaths,
  publicPages,
  render,
} from '../dist/site-render/entry-server.js';

const output = fileURLToPath(new URL('../dist/site/', import.meta.url));
const template = await readFile(path.join(output, 'index.html'), 'utf8');
const placeholder = '<div id="root"></div>';
if (!template.includes(placeholder)) throw new Error('Site root placeholder missing');
const encode = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
async function writeRoute(route, html) {
  const directory = path.join(output, route.replace(/^\//, ''));
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'index.html'), html);
  // Vite preview resolves /pricing to pricing.html, and /pricing/ to pricing/index.html.
  if (route !== '/') await writeFile(directory + '.html', html);
}

// A blank, client-rendered application shell for account routes and host fallbacks.
await writeFile(path.join(output, 'spa.html'), template);
await writeFile(path.join(output, '404.html'), template);
for (const route of [...privatePaths, '/account/admin']) await writeRoute(route, template);
for (const page of publicPages) {
  const html = template
    .replace(
      placeholder,
      `<div id="root" data-prerendered="${page.path}">${render(page.path)}</div>`,
    )
    .replace(/<title>.*?<\/title>/, `<title>${encode(page.title)}</title>`)
    .replace(/(name="description" content=")[^"]*(")/, `$1${encode(page.description)}$2`)
    .replace(/(property="og:title" content=")[^"]*(")/, `$1${encode(page.title)}$2`)
    .replace(/(property="og:description" content=")[^"]*(")/, `$1${encode(page.description)}$2`);
  await writeRoute(page.path, html);
  console.log(`Prerendered ${page.path}`);
}
if (missingDetails().length)
  console.warn(
    `Before launch, fill in ${missingDetails().join(', ')} in site/legal.ts. The policies leave them out until then.`,
  );
