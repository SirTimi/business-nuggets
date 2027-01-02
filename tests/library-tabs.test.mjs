import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
function load(file) {
  const out = {};
  new Function('exports', ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(out);
  return out;
}

test('every one of the 66 books has a line under its name, and no line is for a book that is not listed', () => {
  const { BIBLE_BOOKS } = load('lib/bible-books.ts');
  const { BIBLE_BOOK_THEMES } = load('lib/bible-book-themes.ts');
  assert.equal(BIBLE_BOOKS.length, 66);
  assert.deepEqual(Object.keys(BIBLE_BOOK_THEMES).sort(), [...BIBLE_BOOKS].sort());
  for (const [book, theme] of Object.entries(BIBLE_BOOK_THEMES)) {
    assert.ok(theme.length >= 8 && theme.length <= 40 && theme.endsWith('.'), `${book}: ${theme}`);
  }
  // The five the owner's picture shows, in his words.
  assert.equal(BIBLE_BOOK_THEMES.Job, 'Faith through suffering.');
  assert.equal(BIBLE_BOOK_THEMES.Proverbs, 'Wisdom for daily decisions.');
});

test('the Library keeps its five tabs, announced as tabs', () => {
  const page = read('app/library/page.tsx');
  assert.match(page, /const tabs = \[\s*"All Nuggets",\s*"Topics Index",\s*"Challenges",\s*"Scripture Matrix",\s*"Collections",\s*\];/);
  assert.match(page, /role="tablist" aria-label="Library sections"/);
});

test('the hero search and "Try a reference" both open All Nuggets with that search', () => {
  const page = read('app/library/page.tsx');
  assert.match(page, /function searchAllNuggets\(text: string\) \{\s*if \(!text\.trim\(\)\) return;\s*setNuggetQuery\(text\.trim\(\)\);\s*changeTab\("All Nuggets"\);/);
  assert.match(page, /onSubmit=\{\(event\) => \{ event\.preventDefault\(\); searchAllNuggets\(heroQuery\); \}\}/);
  assert.match(page, /onSubmit=\{\(event\) => \{ event\.preventDefault\(\); searchAllNuggets\(referenceQuery\); \}\}/);
});

test('challenges are narrowed by topic on the API, not in the browser', () => {
  const page = read('app/library/page.tsx');
  // Both the first page and "Load more" send the chosen topic, and changing it starts the list again.
  assert.equal((page.match(/limit: CHALLENGES_PER_PAGE, topics: challengeTopicNames/g) || []).length, 2);
  assert.match(page, /challengeAsk\.current \+= 1; setChallengeTopic\(event\.target\.value\); setChallengeList\(null\);/);
  // The stored names go to the API, so the name shown never has to be tidied the same way twice.
  assert.match(page, /topicGroups\.find\(group => group\.label === challengeTopic\)\?\.names/);
  assert.match(read('lib/nuggets-api.ts'), /for \(const topic of options\.topics \?\? \[\]\) query\.append\("topic", topic\);/);
  // "Load more" for the topic before a change is dropped, not added to the new topic's list.
  assert.match(page, /const ask = challengeAsk\.current;[\s\S]{0,160}if \(ask !== challengeAsk\.current\) return;/);
});

test('the tab and list buttons answer the site-wide 13px button rule in its own layer', () => {
  const css = read('app/library/library.module.css');
  assert.match(css, /@layer bn-typography-overrides \{\s*\.tabs button \{ font-size: 20px !important; \}\s*\.side button \{ font-size: 21px !important;/);
});

test('the Collections drawing exists', () => {
  assert.ok(fs.existsSync(new URL('../public/images/collections-books.webp', import.meta.url)));
});
