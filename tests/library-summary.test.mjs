import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function load(file, deps = {}) {
  const out = {};
  const code = ts.transpileModule(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports', 'require', code)(out, (name) => deps[name] ?? {});
  return out;
}

const { libraryResultContext } = load('lib/library-filter.ts', { '@/lib/bible-books': { BIBLE_GROUPS: {} } });
const none = { categories: [], topics: [], sections: [], challenge: '', book: '', query: '' };

test('no filters: the whole archive', () => {
  assert.equal(libraryResultContext(none), 'across the Wisdom Archive');
});

test('one filter of each kind is named', () => {
  assert.equal(libraryResultContext({ ...none, categories: ['Money'] }), 'in Money');
  assert.equal(libraryResultContext({ ...none, topics: ['Leadership'] }), 'in Leadership');
  assert.equal(libraryResultContext({ ...none, book: 'Proverbs' }), 'from Proverbs');
  assert.equal(libraryResultContext({ ...none, sections: ['The Pentateuch'] }), 'from The Pentateuch');
  assert.equal(libraryResultContext({ ...none, challenge: 'Cash flow' }), 'for Cash flow');
  assert.equal(libraryResultContext({ ...none, query: ' debt ' }), 'matching “debt”');
});

test('the QA cases: two categories and a Bible section, and one category with a section', () => {
  assert.equal(
    libraryResultContext({ ...none, categories: ['Money', 'People'], sections: ['The Pentateuch'] }),
    'in Money and People, from The Pentateuch',
  );
  assert.equal(
    libraryResultContext({ ...none, categories: ['Money'], sections: ['Gospels'] }),
    'in Money, from Gospels',
  );
});

test('everything at once reads as one phrase', () => {
  assert.equal(
    libraryResultContext({ categories: ['Money'], topics: ['Debt', 'Saving', 'Giving'], sections: ['Gospels', 'Wisdom Literature'], challenge: '', book: '', query: 'lend' }),
    'in Money, under Debt, Saving and Giving, from Gospels and Wisdom Literature, matching “lend”',
  );
});

test('the homepage theme chips open the Library, they do not filter nine cards', () => {
  const source = fs.readFileSync(new URL('../components/VisitorHomeLibrary.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /matchesFilter\(nugget, filter\)|setFilter\(/);
  assert.match(source, /href: "\/library\?q=leadership"/);
});

test('sign-in and registration pages carry the site header and footer; consent links to the documents', () => {
  for (const page of ['app/login/page.tsx', 'app/register/page.tsx']) {
    const source = fs.readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    assert.match(source, /<Navbar \/>/, page);
    assert.match(source, /<Footer \/>/, page);
    assert.match(source, /href="\/" aria-label="Business Nuggets home"/, page);
  }
  const register = fs.readFileSync(new URL('../app/register/page.tsx', import.meta.url), 'utf8');
  assert.match(register, /href="\/terms-of-use"/);
  assert.match(register, /href="\/privacy-policy"/);
  assert.match(register, /At least 8 characters\./);
});

test('the Library summary describes the search being applied, not the one in the address', () => {
  const source = fs.readFileSync(new URL('../app/library/page.tsx', import.meta.url), 'utf8');
  const call = source.slice(source.indexOf('libraryResultContext({'), source.indexOf('});', source.indexOf('libraryResultContext({')));
  assert.match(call, /query: searchText/);
  assert.doesNotMatch(call, /query: urlQuery/);
});
