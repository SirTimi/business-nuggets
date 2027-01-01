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
  const layout = read('app/nugget/[id]/layout.tsx');
  assert.match(layout, /getNuggetBySlugFromApi\(id, await getServerMemberToken\(\), await getServerVisitorHeaders\(\)\)/);
  assert.match(layout, /error\.teaser\.title/);
});

test('no page repeats the site name the template already adds', () => {
  for (const page of pages('app')) {
    assert.doesNotMatch(read(page), /title: [^\n]*\| Business Nuggets/, page);
  }
});
