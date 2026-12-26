import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { anchorOf, docs, searchDocs } from '../site/docs-content';

const pages = [
  '/download',
  '/pricing',
  '/privacy',
  '/refunds',
  '/support',
  '/account/billing',
  '/account/devices',
  '/account/settings',
  '/account/usage',
  ...docs.map((doc) => '/docs/' + doc.slug),
];
test('every link, picture and heading in the docs works', () => {
  assert.equal(new Set(docs.map((doc) => doc.slug)).size, docs.length);
  for (const doc of docs) {
    const anchors = doc.sections.map((section) => anchorOf(section.title));
    assert.equal(new Set(anchors).size, anchors.length, doc.slug);
    const text = JSON.stringify(doc);
    for (const [, path] of text.matchAll(/\]\(([^)#]+)[^)]*\)/g))
      assert(pages.includes(path), `${doc.slug} links to ${path}`);
    for (const [, shot] of text.matchAll(/"shot":"([^"]+)"/g))
      for (const size of ['', '-small'])
        assert(
          existsSync(new URL(`../public/studios/app-${shot}-dark${size}.webp`, import.meta.url)),
          shot,
        );
  }
});
test('search finds a section by its words, in any order', () => {
  assert.equal(searchDocs('blend layer')[0].path, '/docs/prism#work-in-layers');
  assert(searchDocs('refund').some((found) => found.path.startsWith('/docs/plans-and-credits')));
  assert.deepEqual(searchDocs('   '), []);
  assert.deepEqual(searchDocs('zebra'), []);
});
