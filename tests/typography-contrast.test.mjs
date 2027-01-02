import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

// WCAG contrast ratio between two #rrggbb colours.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const CREAM = '#f5f0e8', WHITE = '#ffffff', AMBER = '#e28906', FOOTER = '#10110f';

test('the colours chosen for text meet 4.5:1 on the surfaces they sit on', () => {
  assert.ok(contrast('#79500a', CREAM) >= 4.5);   // amber labels on cream
  assert.ok(contrast('#79500a', WHITE) >= 4.5);   // amber labels on white cards
  assert.ok(contrast('#6d655b', CREAM) >= 4.5);   // secondary text on cream
  assert.ok(contrast('#9a9a92', FOOTER) >= 4.5);  // footer small print
  assert.ok(contrast('#17140e', AMBER) >= 4.5);   // text on an amber button
  assert.ok(contrast('#7a705e', WHITE) >= 4.5);   // card numerals
  assert.ok(contrast('#b86e00', CREAM) >= 3);     // the 40px counter: large text
  assert.ok(contrast(AMBER, CREAM) < 3, 'plain amber on cream fails even as large text, which is why none of the above is plain amber');
});

test('the landing page no longer uses the colours that failed', () => {
  const css = read('app/visitor-home.module.css');
  for (const colour of ['#af8848', '#756f65', '#aa843f', '#c1b7a5', '#77776f']) {
    assert.ok(!css.toLowerCase().includes(colour), `${colour} is still in the landing page styles`);
  }
  assert.match(css, /\.page a\.btn:not\(\.btnOutline\) \{ color: #17140e; \}/);
});

test('the footer small print is the lighter grey', () => {
  const footer = read('components/Footer.tsx');
  assert.doesNotMatch(footer, /text-\[#77776f\]/);
  assert.match(footer, /text-\[#9a9a92\]/);
});

test('amber-filled links and buttons keep the design system\'s dark text on cream pages', () => {
  const css = read('app/cream-pages.css');
  assert.match(css, /\[class~="text-\[#E28906\]"\]:not\(\[class~="bg-\[#E28906\]"\]\):not\(:is\(a, button\)\[class\*="bg-\[#E28906\]"\]\)/);
});

test('light information pages and the Reader use the darker amber for labels', () => {
  assert.match(read('components/InformationLayout.tsx'), /<PageEyebrow onLight=\{light\}>/);
  assert.match(read('components/PageEyebrow.tsx'), /onLight \? "text-\[#79500A\]" : "text-\[#E28906\]"/);
  assert.doesNotMatch(read('app/nugget/[id]/reader/page.tsx'), /text-\[#E28906\]/);
  assert.doesNotMatch(read('app/not-found.tsx'), /text-amber-300/);
});

test('long-form text is set once, at 18px in a column of about 80 characters, and used on every reading page', () => {
  const css = read('app/globals.css');
  assert.match(css, /\.bn-prose \{\s*font-size: 18px !important;\s*line-height: 1\.65 !important;\s*max-width: 36em;\s*\}/);
  // 0.447em is the average character width measured in DM Sans on the live site.
  const charactersPerLine = 36 / 0.447;
  assert.ok(charactersPerLine >= 60 && charactersPerLine <= 81, `about ${Math.round(charactersPerLine)} characters a line`);
  for (const file of ['app/nugget/[id]/page.tsx', 'app/nugget/[id]/reader/page.tsx', 'components/LegalPage.tsx',
    'components/SitePageBlock.tsx', 'components/InformationLayout.tsx']) {
    assert.match(read(file), /bn-prose/, file);
  }
  // The About page is laid out to the owner's picture: still 18px, in its own narrower columns.
  assert.match(read('app/philosophy/about.module.css'), /\.page p \{[^}]*font-size: 18px/);
  // So are the FAQ and Contact pages: their answers are 18px too.
  assert.match(read('components/help.module.css'), /\.answer \{[^}]*font-size: 18px/);
  assert.doesNotMatch(read('app/nugget/[id]/page.tsx'), /text-\[14px\] leading-7 text-\[#4F4941\]/);
  assert.doesNotMatch(read('app/nugget/[id]/reader/page.tsx'), /text-\[14px\] leading-7 text-\[#4F4941\]/);
});
