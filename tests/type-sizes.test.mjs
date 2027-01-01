import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function files(dir, keep) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(file, keep);
    return keep(file) ? [file] : [];
  });
}

// The admin area keeps its compact scale: dense tables, used by staff on a desktop.
const publicFile = (file) => !file.startsWith('app/admin') && !file.startsWith('components/admin') && !file.startsWith('app/api');

test('nothing a visitor or member reads is set below 13px', () => {
  const small = /(?<![\w-])text-(?:\[(?:[1-9]|1[0-2])(?:\.\d+)?px\]|xs)!?(?![\w-])/;
  for (const file of [...files('app', (f) => f.endsWith('.tsx')), ...files('components', (f) => f.endsWith('.tsx'))].filter(publicFile)) {
    const hit = read(file).match(small);
    assert.equal(hit, null, `${file} sets ${hit?.[0]}`);
  }
  for (const file of ['app/visitor-home.module.css', 'components/Footer.module.css']) {
    assert.doesNotMatch(read(file), /font-size: ?(?:[1-9]|1[0-2])px/, file);
  }
});

test('a Nugget card title is one size, set in one place', () => {
  const css = read('app/globals.css');
  const rule = css.match(/\.bn-nugget-card-title(?:\.bn-nugget-card-title){3} \{([^}]*)\}/);
  assert.ok(rule, 'the card title rule is missing');
  assert.match(rule[1], /font-size: 20px !important/);
  assert.match(rule[1], /line-height: 1\.3 !important/);
  // It must sit inside the overrides layer, or the older heading rules there outrank it.
  const layerStart = css.indexOf('@layer bn-typography-overrides {');
  let depth = 0, layerEnd = -1;
  for (let i = layerStart; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}' && (depth -= 1) === 0) { layerEnd = i; break; }
  }
  assert.ok(rule.index > layerStart && rule.index < layerEnd, 'the card title rule is outside the overrides layer');
  assert.doesNotMatch(css, /\.visitor-nugget-card h3 \{\s*font-size: 25px/);
});

test('every page that lists Nuggets as cards uses the shared title class', () => {
  for (const file of ['components/VisitorHomeLibrary.tsx', 'components/NuggetCard.tsx', 'app/library/page.tsx', 'app/home/page.tsx',
    'app/topics/[slug]/page.tsx', 'app/challenges/[slug]/page.tsx', 'app/scripture-index/[slug]/page.tsx',
    'app/library/history/page.tsx', 'app/library/saved-nuggets/page.tsx', 'app/library/saved-nuggets/folder/[id]/page.tsx',
    'app/recommendations/page.tsx']) {
    assert.match(read(file), /bn-nugget-card-title/, file);
  }
});

test('the Library filter list is 16px, the size for something scanned and tapped', () => {
  const page = read('app/library/page.tsx');
  assert.equal((page.match(/flex cursor-pointer items-(?:center|start) gap-2 text-\[16px\] leading-6/g) ?? []).length, 2);
});
