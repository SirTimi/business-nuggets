import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const pages = {};
new Function('exports', ts.transpileModule(fs.readFileSync(new URL('../lib/card-pages.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(pages);

const items = Array.from({ length: 238 }, (_, index) => index + 1);

test('cards are cut into pages of 24', () => {
  const first = pages.cardPage(items, undefined);
  assert.deepEqual([first.page, first.pages, first.items.length, first.items[0]], [1, 10, 24, 1]);
  const last = pages.cardPage(items, '10');
  assert.deepEqual([last.page, last.items.length, last.items[0], last.items.at(-1)], [10, 22, 217, 238]);
});

test('every card appears on exactly one page', () => {
  const seen = [];
  for (let page = 1; page <= 10; page += 1) seen.push(...pages.cardPage(items, String(page)).items);
  assert.deepEqual(seen, items);
});

test('a page number that is missing, nonsense or out of range is pulled into range', () => {
  for (const value of [undefined, '', 'abc', '0', '-4', ['2', '3']]) assert.equal(pages.cardPage(items, value).page, 1, String(value));
  assert.equal(pages.cardPage(items, '999').page, 10);
  assert.deepEqual(pages.cardPage([], '3'), { items: [], page: 1, pages: 1 });
});

test('page links keep the other filters and drop page=1', () => {
  assert.equal(pages.cardPageHref('/topics/planning', 1), '/topics/planning');
  assert.equal(pages.cardPageHref('/topics/planning', 3, { segment: 'cash flow' }, 'topic-nuggets'), '/topics/planning?segment=cash+flow&page=3#topic-nuggets');
  assert.equal(pages.cardPageHref('/topics/planning', 1, { segment: '' }, 'topic-nuggets'), '/topics/planning#topic-nuggets');
});
