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
    return keep(entry.name) ? [file] : [];
  });
}

test('the site loads two font families, once, in the root layout', () => {
  const layout = read('app/layout.tsx');
  assert.match(layout, /import \{ DM_Sans, Newsreader \} from "next\/font\/google";/);
  const loaders = [...files('app', (n) => /\.tsx?$/.test(n)), ...files('components', (n) => /\.tsx?$/.test(n))]
    .filter((file) => read(file).includes('next/font'));
  assert.deepEqual(loaders, ['app/layout.tsx']);
});

test('the italic is a real one and the optical-size axis is left out', () => {
  const layout = read('app/layout.tsx');
  assert.match(layout, /Newsreader\(\{[^}]*style: \["normal", "italic"\]/s);
  assert.doesNotMatch(layout, /axes:/);
});

test('no stylesheet asks for a font the site no longer loads', () => {
  for (const file of [...files('app', (n) => n.endsWith('.css')), ...files('components', (n) => n.endsWith('.css'))]) {
    const css = read(file);
    for (const gone of ['--font-playfair', '--font-manrope', '--font-geist-mono', '--visitor-playfair', '--visitor-manrope', '--visitor-dm', 'Playfair', 'Manrope']) {
      assert.ok(!css.includes(gone), `${file} still refers to ${gone}`);
    }
  }
});

test('headings are 500 and other serif text 400; Nugget section headings are in sentence case', () => {
  const css = read('app/reference-design-system.css');
  assert.match(css, /h6,\s*\.bnb-display \{\s*font-weight: 500 !important;\s*\}/);
  assert.match(css, /\.font-serif:not\(h1, h2, h3, h4, h5, h6, \.bnb-display\) \{\s*font-weight: 400 !important;/);
  const globals = read('app/globals.css');
  const rule = globals.slice(globals.indexOf('.bn-nugget-section-title {'), globals.indexOf('}', globals.indexOf('.bn-nugget-section-title {')));
  assert.match(rule, /font-size: 24px !important/);
  assert.doesNotMatch(rule, /uppercase/);
});
