import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const out = {};
new Function('exports', ts.transpileModule(fs.readFileSync(new URL('../lib/faq-topics.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(out);
const { topicOf, faqTopics, contactAnswers } = out;

// The 24 questions on the live FAQ page on 2 January 2027, in Admin order.
const live = [
  ['What is Business Nuggets from the Bible, and who is it for?', 'Getting started'],
  ['Can I try the library for free?', 'Getting started'],
  ['What do I get with the Reader plan?', 'Membership & billing'],
  ['Can I unlock all 60 nuggets in one day?', 'Unlocks & top-ups'],
  ['If I reread a nugget, does it count again?', 'Unlocks & top-ups'],
  ['Can I top up if I want to read more?', 'Unlocks & top-ups'],
  ['Where should I start?', 'Getting started'],
  ['How do I find a nugget on a particular subject or Bible passage?', 'Using the library'],
  ['Do I have to read the nuggets in order?', 'Getting started'],
  ['What does it mean to unlock a nugget?', 'Unlocks & top-ups'],
  ['How do I find something I have already read?', 'Using the library'],
  ['How much does each membership plan cost?', 'Membership & billing'],
  ['When does my monthly allowance refresh?', 'Unlocks & top-ups'],
  ['Do unused monthly unlocks carry over?', 'Unlocks & top-ups'],
  ['If I pay annually, do I receive all my unlocks at once?', 'Unlocks & top-ups'],
  ['Who can buy top-ups, and do I have to wait until my balance reaches zero?', 'Unlocks & top-ups'],
  ['When do top-ups expire, and which credits are used first?', 'Unlocks & top-ups'],
  ['How do I renew or cancel, and what happens to my reading history?', 'Membership & billing'],
  ['I have paid, but my subscription or top-up is missing. What should I do?', 'Account support'],
  ['What if I cannot sign in or need help with my account?', 'Account support'],
  ['Can I listen to the nuggets as audio?', 'Audio & books'],
  ['Does my membership include an audio edition of every nugget?', 'Audio & books'],
  ['How does the 20-volume book series relate to the digital library?', 'Audio & books'],
  ['Do you offer a plan for teams or organisations?', 'Membership & billing'],
];
const questions = live.map(([title], index) => ({ id: `question-${index + 1}`, title, body: 'Answer.' }));

test('each live question is filed under the topic a reader would look in', () => {
  for (const [title, topic] of live) assert.equal(topicOf(title), topic, title);
});

test('topics appear in the page order and no question is lost or filed twice', () => {
  const topics = faqTopics(questions);
  assert.deepEqual(topics.map(topic => topic.name),
    ['Getting started', 'Using the library', 'Membership & billing', 'Unlocks & top-ups', 'Account support', 'Audio & books']);
  assert.equal(topics.reduce((sum, topic) => sum + topic.questions.length, 0), 24);
  assert.equal(new Set(topics.flatMap(topic => topic.questions.map(question => question.id))).size, 24);
  // Within a topic the Admin order is kept.
  assert.deepEqual(topics[0].questions.map(question => question.id), ['question-1', 'question-2', 'question-7', 'question-9']);
});

test('a topic with no questions is not shown', () => {
  assert.deepEqual(faqTopics(questions.slice(0, 2)).map(topic => topic.name), ['Getting started']);
});

test('the Contact page offers the sign-in question, then how to find things', () => {
  assert.deepEqual(contactAnswers(questions).map(question => question.id), ['question-20', 'question-8', 'question-11']);
});

test('with few questions the Contact page shows what there is', () => {
  assert.deepEqual(contactAnswers(questions.slice(0, 2)).map(question => question.id), ['question-1', 'question-2']);
  assert.deepEqual(contactAnswers([]), []);
});

test('the header offers Membership between Library and About Us', () => {
  const navbar = fs.readFileSync(new URL('../components/navbar.tsx', import.meta.url), 'utf8');
  assert.match(navbar, /label: "Library" \},\s*\{ href: "\/membership", label: "Membership" \},\s*\{ href: "\/philosophy", label: "About Us" \}/);
});

test('the FAQ and Contact pages use only pictures that exist', () => {
  const css = fs.readFileSync(new URL('../components/help.module.css', import.meta.url), 'utf8');
  for (const [, file] of css.matchAll(/url\("(\/images\/[^"]+)"\)/g)) {
    assert.ok(fs.existsSync(new URL(`../public${file}`, import.meta.url)), file);
  }
});

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('Membership is in the header menu, after Library', () => {
  const links = [...read('components/navbar.tsx').match(/const landingLinks = \[([\s\S]*?)\];/)[1].matchAll(/label: "([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, ['Home', 'Library', 'Membership', 'About Us', 'Contact', 'FAQs']);
});

test('every question is in the FAQ page from the start, so search engines and find-in-page have every answer', () => {
  const browser = read('components/FaqBrowser.tsx');
  // The other topics are hidden, not left out.
  assert.match(browser, /<section key=\{topic\.name\} hidden=\{index !== open\}>/);
  assert.match(read('app/faqs/page.tsx'), /topics=\{faqTopics\(questions\)\}/);
});

test('the topic list answers the site-wide 13px button rule in that rule\'s own layer', () => {
  assert.match(read('components/help.module.css'), /@layer bn-typography-overrides \{\s*\.topics button \{ font-size: 21px !important;/);
});

test('the Contact page shows the address from Settings, a way to copy it, and the safety line', () => {
  const page = read('app/contact/page.tsx');
  assert.match(page, /href=\{`mailto:\$\{email\}`\}/);
  assert.match(page, /<CopyText text=\{email\}/);
  assert.match(page, /Never share your password or verification codes\./);
  assert.match(page, /contactAnswers\(/);
  // No address is written into the page itself.
  assert.doesNotMatch(page, /support@/);
});

test('the Terms name who operates the site', () => {
  const terms = JSON.parse(read('lib/legal-defaults.json'))['terms-of-use'];
  assert.match(terms.introduction, /operated by Gospel Shop, Novare Central, Wuse Zone 5/);
});
