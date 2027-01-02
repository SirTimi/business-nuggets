import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
function load(file) {
  const out = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('exports', 'require', code)(out, () => ({}));
  return out;
}

const { annualSaving, isRecommendedPlan } = load('lib/plan-saving.ts');
const { groupTopicsByDisplayName } = load('lib/topic-display.ts');

const reader = { name: 'Reader', billingCycle: 'monthly', priceCents: 250000, currency: 'NGN', maxNuggets: 10 };
const premium = { name: 'Premium Reader', billingCycle: 'monthly', priceCents: 500000, currency: 'NGN', maxNuggets: 25 };
const readerYear = { name: 'Reader', billingCycle: 'annual', priceCents: 2500000, currency: 'NGN', maxNuggets: 10 };

test('annual saving: twelve months of the same plan against the annual price', () => {
  assert.deepEqual(annualSaving(readerYear, [reader, premium, readerYear]), { saving: 500000, monthlyYear: 3000000 });
});

test('no saving is claimed without a like-for-like monthly plan', () => {
  assert.equal(annualSaving(readerYear, [premium, readerYear]).saving, 0);
  assert.equal(annualSaving(readerYear, [{ ...reader, maxNuggets: 5 }, readerYear]).saving, 0);
  assert.equal(annualSaving(readerYear, [{ ...reader, currency: 'USD' }, readerYear]).saving, 0);
  assert.equal(annualSaving(reader, [reader, readerYear]).saving, 0);
  assert.equal(annualSaving({ ...readerYear, priceCents: 3200000 }, [reader]).saving, 0);
});

test('a topic that sits under two categories is offered once and covers both coded names', () => {
  const groups = groupTopicsByDisplayName([
    'B01T03 Discernment in Business', 'B01T04 Goals & Execution', 'B05T02 Discernment in Business', 'B01T04 Goals & Execution',
  ]);
  assert.deepEqual(groups, [
    { label: 'Discernment in Business', names: ['B01T03 Discernment in Business', 'B05T02 Discernment in Business'] },
    { label: 'Goals & Execution', names: ['B01T04 Goals & Execution'] },
  ]);
});

test('card lists scroll with the page, not inside a box of their own', () => {
  const css = read('app/topic-cards.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /max-height|overflow-y/);
  const picker = read('components/BusinessCategoryPreferences.tsx');
  assert.doesNotMatch(picker, /max-h-\[|overflow-y-auto/);
});

test('the Library filters fold away below the desktop layout and say how many are on', () => {
  const page = read('app/library/page.tsx');
  assert.match(page, /aria-expanded=\{filtersOpen\}/);
  assert.match(page, /aria-controls="library-filters"/);
  assert.match(page, /id="library-filters" className=\{`\$\{filtersOpen \? "mt-6" : "hidden"\} lg:mt-0 lg:block`\}/);
});

test('the Library prompt names the step it leads to', () => {
  const page = read('app/library/page.tsx');
  assert.doesNotMatch(page, /Sign up for Premium/);
  assert.match(page, /See plans/);
});

test('cards name the topic on every page', () => {
  assert.match(read('app/library/page.tsx'), /displayTopicName\(nugget\.topic \|\| nugget\.tag\)/);
  assert.match(read('components/NuggetCard.tsx'), /displayTopicName\(nugget\.topic \|\| nugget\.tag\)/);
  assert.match(read('app/topics/[slug]/page.tsx'), /displayTopicName\(nugget\.topic \|\| nugget\.tag\)/);
  assert.match(read('components/VisitorHomeLibrary.tsx'), /displayTopicName\(nugget\.topic \|\| nugget\.tag\)/);
});

test('the scripture book page is headed by its Bible section, not a developer label', () => {
  const page = read('app/scripture-index/[slug]/page.tsx');
  assert.doesNotMatch(page, /Scripture Index Detail/);
  assert.match(page, /bibleGroupForBook\(book\)/);
});

test('only Premium Reader is marked as the recommended plan', () => {
  assert.equal(isRecommendedPlan({ name: 'Premium Reader' }), true);
  assert.equal(isRecommendedPlan({ name: ' premium reader ' }), true);
  assert.equal(isRecommendedPlan({ name: 'Reader' }), false);
});
