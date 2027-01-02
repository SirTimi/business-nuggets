import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const out = {};
new Function('exports', ts.transpileModule(read('lib/about-page.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(out);
const { topicsNamedIn, closingLink } = out;

test('the topics named in the section become its list', () => {
  const body = 'Some days, the most helpful starting point is the issue in front of you. Explore themes such as leadership, integrity, stewardship, planning and diligence. If you are preparing for a difficult conversation, begin with leadership.';
  assert.deepEqual(topicsNamedIn(body), ['Leadership', 'Integrity', 'Stewardship', 'Planning', 'Diligence']);
});

test('an Oxford comma and two-word topics are read the same way', () => {
  assert.deepEqual(topicsNamedIn('Themes such as cash flow, hiring, and pricing.'), ['Cash flow', 'Hiring', 'Pricing']);
});

test('a section that names no topics has no list', () => {
  assert.deepEqual(topicsNamedIn('Browse the library by subject.'), []);
  assert.deepEqual(topicsNamedIn(''), []);
});

test('a short last line on its own is the link, not part of the paragraph', () => {
  assert.deepEqual(closingLink('Think of one decision. It may be a plan you need to reconsider.\nExplore Library'), {
    text: 'Think of one decision. It may be a plan you need to reconsider.',
    link: 'Explore Library',
  });
});

test('a last line that is a sentence stays in the paragraph', () => {
  const body = 'First paragraph.\nSecond paragraph ends here.';
  assert.deepEqual(closingLink(body), { text: body, link: '' });
  assert.deepEqual(closingLink('One paragraph only.'), { text: 'One paragraph only.', link: '' });
});

test('the About page uses only pictures that exist', () => {
  const css = read('app/philosophy/about.module.css');
  for (const [, file] of css.matchAll(/url\("(\/images\/[^"]+)"\)/g)) {
    assert.ok(fs.existsSync(new URL(`../public${file}`, import.meta.url)), file);
  }
});
