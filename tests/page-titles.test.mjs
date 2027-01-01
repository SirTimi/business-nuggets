import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(root, file));

function pages(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'api' || entry.name === 'admin' ? [] : pages(file);
    return entry.name === 'page.tsx' ? [file] : [];
  });
}

const namesItself = (file) => /export const metadata\b|export async function generateMetadata\b/.test(read(file));

// A page is named by itself or by a layout in its own folder or one above it (not the root layout,
// which only supplies the site-wide default).
function titleSource(page) {
  if (namesItself(page)) return page;
  for (let dir = path.dirname(page); dir !== 'app'; dir = path.dirname(dir)) {
    const layout = path.join(dir, 'layout.tsx');
    if (exists(layout) && namesItself(layout)) return layout;
  }
  return null;
}

test('the site adds its name after each page title', () => {
  assert.match(read('app/layout.tsx'), /title: \{ default: "[^"]+", template: "%s \| Business Nuggets" \}/);
});

test('every public page has its own browser title', () => {
  // Pages that only send the visitor somewhere else have no tab of their own to name.
  const redirectsOnly = (file) => /redirect\(|permanentRedirect\(/.test(read(file)) && read(file).split('\n').length < 40;
  const unnamed = pages('app').filter((page) => page !== 'app/page.tsx' && !redirectsOnly(page) && !titleSource(page));
  assert.deepEqual(unnamed, []);
});

test('a page that runs in the browser is named by a server layout beside it', () => {
  for (const page of pages('app')) {
    if (!read(page).trimStart().startsWith('"use client"')) continue;
    assert.ok(!namesItself(page), `${page} is a browser page and cannot export a title`);
  }
});

test('the Library keeps the site name on the pages beneath it', () => {
  assert.match(read('app/library/layout.tsx'), /template: "%s \| Business Nuggets"/);
});

test('a Nugget is named by its title, using the same request as the page', () => {
  const helper = read('lib/nugget-metadata.ts');
  assert.match(helper, /getNuggetBySlugFromApi\(id, await getServerMemberToken\(\), await getServerVisitorHeaders\(\)\)/);
  // A Nugget the visitor may not open is named from the teaser its refusal carries.
  assert.match(helper, /error\.teaser\?\.title\) \{\s+return describe\(error\.teaser, id\);/);
  for (const view of ['page', 'audio/page', 'musical/page']) {
    assert.match(read(`app/nugget/[id]/${view}.tsx`), /return nuggetMetadata\(\(await params\)\.id\);/, view);
  }
});

test('naming a tab never opens a Nugget the page itself would not open', () => {
  // Asking the API for a Nugget opens it and, for a free member, spends a monthly selection.
  // A layout would ask on behalf of every view under it, including ones that only show a gate.
  assert.ok(!exists('app/nugget/[id]/layout.tsx'), 'a layout here would ask for the Nugget on the Reader gate');

  // The Reader shows non-Premium members a gate without asking. Its title must make the same check first.
  const reader = read('app/nugget/[id]/reader/page.tsx');
  const metadata = reader.slice(reader.indexOf('export async function generateMetadata'), reader.indexOf('export default async function'));
  const check = metadata.indexOf('hasPremiumNuggetAccess');
  const ask = metadata.indexOf('nuggetMetadata(id)');
  assert.ok(check > 0 && ask > check, 'the Reader title must check Premium before asking for the Nugget');
  assert.match(metadata, /return \{ title: "Reader" \};/);
});

test('no page repeats the site name the template already adds', () => {
  for (const page of pages('app')) {
    assert.doesNotMatch(read(page), /title: [^\n]*\| Business Nuggets/, page);
  }
});
