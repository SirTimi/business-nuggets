import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const load = (file, deps = {}) => {
  const exports = {};
  new Function('exports', 'require', ts.transpileModule(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(exports, name => deps[name]);
  return exports;
};
const bible = load('lib/bible-books.ts');
const { libraryListFilter } = load('lib/library-filter.ts', { '@/lib/bible-books': bible });

const catalog = {
  categories: [{ id: 1, slug: 'money' }, { id: 2, slug: 'people' }, { id: 3, slug: 'empty' }],
  topics: [
    { name: 'Stewardship', categoryId: 1 },
    { name: 'Pricing ', categoryId: 1 },
    { name: 'Leadership', categoryId: 2 },
    { name: 'Uncategorised', categoryId: null },
  ],
};
const none = { query: '', categories: [], topics: [], sections: [], challenge: '', book: '', sort: 'newest' };

test('no filters asks for everything, newest first', () => {
  assert.deepEqual(libraryListFilter(none, catalog), { sort: 'published-newest' });
});

test('search, challenge and sort pass straight through', () => {
  assert.deepEqual(
    libraryListFilter({ ...none, query: '  honest scales ', challenge: 'Cash flow', sort: 'az' }, catalog),
    { sort: 'title-asc', search: 'honest scales', challenge: 'Cash flow' },
  );
  assert.equal(libraryListFilter({ ...none, sort: 'oldest' }, catalog).sort, 'published-oldest');
  assert.equal(libraryListFilter({ ...none, sort: 'nonsense' }, catalog).sort, 'published-newest');
});

test('a category becomes the topics inside it', () => {
  assert.deepEqual(libraryListFilter({ ...none, categories: ['money'] }, catalog).topics, ['Stewardship', 'Pricing']);
  assert.deepEqual(libraryListFilter({ ...none, categories: ['money', 'people'] }, catalog).topics, ['Stewardship', 'Pricing', 'Leadership']);
});

test('a category and a topic together keep only topics in both', () => {
  assert.deepEqual(libraryListFilter({ ...none, categories: ['money'], topics: ['stewardship', 'Leadership'] }, catalog).topics, ['stewardship']);
});

test('a selection that cannot match anything asks for nothing', () => {
  assert.equal(libraryListFilter({ ...none, categories: ['empty'] }, catalog), null);
  assert.equal(libraryListFilter({ ...none, categories: ['no-such-category'] }, catalog), null);
  assert.equal(libraryListFilter({ ...none, categories: ['money'], topics: ['Leadership'] }, catalog), null);
  assert.equal(libraryListFilter({ ...none, sections: ['Gospels'], book: 'Proverbs' }, catalog), null);
});

test('a Bible section becomes its books, and a book inside it narrows further', () => {
  assert.deepEqual(libraryListFilter({ ...none, sections: ['Gospels'] }, catalog).books, ['Matthew', 'Mark', 'Luke', 'John']);
  assert.deepEqual(libraryListFilter({ ...none, sections: ['Gospels', 'Acts & Early Church'] }, catalog).books, ['Matthew', 'Mark', 'Luke', 'John', 'Acts']);
  assert.deepEqual(libraryListFilter({ ...none, sections: ['Wisdom Literature'], book: 'Proverbs' }, catalog).books, ['Proverbs']);
  assert.deepEqual(libraryListFilter({ ...none, book: 'Proverbs' }, catalog).books, ['Proverbs']);
});

test('the API and the website read Bible books with the same rules', () => {
  const web = fs.readFileSync(new URL('../lib/bible-books.ts', import.meta.url), 'utf8');
  const api = fs.readFileSync(new URL('../backend/src/nuggets/bible-books.ts', import.meta.url), 'utf8');
  assert.equal(api, web, 'backend/src/nuggets/bible-books.ts must be a copy of lib/bible-books.ts');
});

test('the Library no longer downloads the catalogue', () => {
  const page = fs.readFileSync(new URL('../app/library/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /getPublishedNuggetsWithAccess|getPublishedNuggets\(/);
  assert.match(page, /getNuggetPage\(/);
});
