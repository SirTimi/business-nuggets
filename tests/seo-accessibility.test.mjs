import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

function load(file, deps = {}) {
  const out = {};
  const code = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports', 'require', code)(out, (name) => deps[name] ?? {});
  return out;
}

const { pageMetadata, clip } = load('lib/page-metadata.ts');
const { nextTabIndex } = load('lib/tab-keys.ts');

test('a page names its title, description and one address', () => {
  assert.deepEqual(pageMetadata('FAQs', 'Answers.', '/faqs'), {
    title: 'FAQs',
    description: 'Answers.',
    alternates: { canonical: '/faqs' },
  });
});

test('a page never sets its own share card, which would drop the site picture', () => {
  assert.equal('openGraph' in pageMetadata('A', 'B', '/c'), false);
  assert.equal('twitter' in pageMetadata('A', 'B', '/c'), false);
});

test('a long description is cut on a whole word at about 160 characters', () => {
  const long = 'Trust is an asset no balance sheet can fully capture. '.repeat(6);
  const cut = clip(long);
  assert.ok(cut.length <= 160, String(cut.length));
  assert.ok(cut.endsWith('…'));
  assert.doesNotMatch(cut, /\s…$/);
  // The last word before the ellipsis is a whole word from the text.
  const lastWord = cut.slice(0, -1).split(' ').pop();
  assert.ok(long.split(/\s+/).map((word) => word.replace(/[.,]$/, '')).includes(lastWord), lastWord);
});

test('a short description is left alone, with line breaks flattened', () => {
  assert.equal(clip('One line.\n  Two.'), 'One line. Two.');
});

test('the site sets the address base and a share picture for every page', () => {
  const layout = read('app/layout.tsx');
  assert.match(layout, /metadataBase: new URL\(SITE_URL\)/);
  assert.match(layout, /openGraph: \{[^}]*siteName: "Business Nuggets"[^}]*images: \[socialImage\]/);
  assert.match(layout, /twitter: \{[^}]*card: "summary_large_image"/);
  assert.ok(fs.existsSync(new URL('../public/images/social-card.png', import.meta.url)));
  // The root layout covers every page, so it must not name one address for all of them.
  assert.doesNotMatch(layout, /canonical/);
});

test('the Library layout names no address, because member pages sit under it', () => {
  assert.doesNotMatch(read('app/library/layout.tsx'), /canonical|pageMetadata\(/);
});

test('public pages carry a description and their own address', () => {
  const pages = {
    'app/kingdom-principles/page.tsx': '/kingdom-principles',
    'app/terms-of-use/page.tsx': '/terms-of-use',
    'app/privacy-policy/page.tsx': '/privacy-policy',
    'app/philosophy/page.tsx': '/philosophy',
    'app/musicals/page.tsx': '/musicals',
    'app/contact/page.tsx': '/contact',
    'app/faqs/page.tsx': '/faqs',
    'app/authors/page.tsx': '/authors',
    'app/membership/layout.tsx': '/membership',
    'app/register/layout.tsx': '/register',
    'app/login/layout.tsx': '/login',
  };
  for (const [file, path] of Object.entries(pages)) {
    const match = read(file).match(/pageMetadata\("([^"]+)", "([^"]+)", "([^"]+)"\)/);
    assert.ok(match, file);
    assert.equal(match[3], path, file);
    assert.ok(match[2].length >= 40 && match[2].length <= 160, `${file}: ${match[2].length} characters`);
  }
  assert.match(read('app/page.tsx'), /alternates: \{ canonical: "\/" \}/);
});

test('search results are not offered to search engines', () => {
  assert.match(read('app/search/page.tsx'), /robots: \{ index: false, follow: true \}/);
});

test('every view of a Nugget names the reading page as its address', () => {
  const source = read('lib/nugget-metadata.ts');
  assert.match(source, /canonical: `\/nugget\/\$\{nugget\.slug \|\| requested\}`/);
  // A locked Nugget is described from the teaser the gate is already given.
  assert.match(source, /return describe\(error\.teaser, id\)/);
});

test('arrow keys move between tabs and wrap round the ends', () => {
  assert.equal(nextTabIndex('ArrowRight', 0, 5), 1);
  assert.equal(nextTabIndex('ArrowRight', 4, 5), 0);
  assert.equal(nextTabIndex('ArrowLeft', 0, 5), 4);
  assert.equal(nextTabIndex('ArrowLeft', 3, 5), 2);
  assert.equal(nextTabIndex('Home', 3, 5), 0);
  assert.equal(nextTabIndex('End', 1, 5), 4);
});

test('other keys are left to the page', () => {
  for (const key of ['Tab', 'Enter', ' ', 'a', 'ArrowDown', 'Escape']) assert.equal(nextTabIndex(key, 2, 5), null, key);
  assert.equal(nextTabIndex('ArrowRight', 0, 0), null);
});

test('the Library sections are announced as tabs with the open one marked', () => {
  const library = read('app/library/page.tsx');
  assert.match(library, /role="tablist" aria-label="Library sections"/);
  assert.match(library, /role="tab"\s+aria-selected=\{activeTab === tab\}\s+tabIndex=\{activeTab === tab \? 0 : -1\}/);
});

test('every page starts with a skip link', () => {
  const layout = read('app/layout.tsx');
  assert.ok(layout.indexOf('<SkipToContent />') > -1);
  assert.ok(layout.indexOf('<SkipToContent />') < layout.indexOf('<AuthCookieSync />'), 'it must be the first thing in the page');
  const css = read('app/globals.css');
  assert.match(css, /\.bn-skip-link \{[^}]*transform: translateY\(-200%\)/);
  assert.doesNotMatch(css.match(/\.bn-skip-link \{[^}]*\}/)[0], /display: none|visibility: hidden/);
});

test('registration labels are tied to their fields', () => {
  const register = read('app/register/page.tsx');
  for (const id of ['register-name', 'register-email', 'register-password', 'register-confirm-password']) {
    assert.match(register, new RegExp(`htmlFor="${id}"`), id);
    assert.match(register, new RegExp(`\\bid="${id}"`), id);
  }
});

// Copy and naming (QA T4, T5, T10, T15)
const { challengeBlurb, isTemplateTopicDescription } = load('lib/topic-display.ts');

test('a challenge that is a question is not slotted into a sentence', () => {
  const question = 'Which part of my work should I stop when I believe God is leading elsewhere?';
  const blurb = challengeBlurb(question);
  assert.doesNotMatch(blurb, /\?\./);
  assert.doesNotMatch(blurb, /when i believe/);
  assert.equal(challengeBlurb('Cash Flow Crisis'), 'Biblical wisdom and practical principles for: Cash Flow Crisis.');
});

test('the import filing note is not shown as a topic description', () => {
  assert.equal(isTemplateTopicDescription('Thematic part of Called to Business covering business calling and purpose.'), true);
  assert.equal(isTemplateTopicDescription('How to lead a team through change.'), false);
  assert.equal(isTemplateTopicDescription(null), false);
});

test('internal wording does not reach members', () => {
  const files = ['components/AudioBar.tsx', 'components/FullAudioPlayer.tsx', 'components/MusicalView.tsx', 'lib/use-audio-playback.ts',
    'app/membership/page.tsx', 'components/account/PlanSummary.tsx', 'app/workspace/page.tsx', 'app/nugget/[id]/page.tsx',
    'app/nugget/[id]/reader/page.tsx', 'app/login/page.tsx', 'app/register/page.tsx', 'app/forgot-password/page.tsx', 'app/home/page.tsx'];
  for (const file of files) {
    assert.doesNotMatch(read(file), /has been attached|BNB (Member|Premium)|Nugget #\{|kingdomventures|jerusalemcorp|Continue Listening/, file);
  }
});

test('the plan banner is not pinned over the header', () => {
  assert.doesNotMatch(read('components/NuggetAccessExpiryGate.tsx'), /className="sticky top-0/);
});

test('the Reader page is no wider than its text and notes need', () => {
  assert.match(read('app/nugget/[id]/reader/page.tsx'), /<main className="mx-auto w-full max-w-\[1040px\]/);
});
