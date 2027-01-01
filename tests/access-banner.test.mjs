import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function load(file) {
  const out = {};
  const code = ts.transpileModule(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports', 'require', code)(out, () => ({}));
  return out;
}

const { accessBanner } = load('lib/access-banner.ts');
const day = 24 * 60 * 60 * 1000;
const now = Date.parse('2027-01-01T00:13:00Z');
const GRACE = 3 * day;

test('a one-month plan bought minutes ago shows the date it ends, not 33 days of seconds', () => {
  const planEndsAt = '2027-02-01T00:08:00Z';
  const banner = accessBanner({ now, expiresAt: Date.parse(planEndsAt) + GRACE, planEndsAt });
  assert.deepEqual(banner, { kind: 'plan-date', label: 'Your plan runs until', date: '1 February 2027' });
});

test('in the last three days it counts down to the plan end, not the lock time, and offers Renew', () => {
  const planEnd = now + 2 * day;
  const banner = accessBanner({ now, expiresAt: planEnd + GRACE, planEndsAt: new Date(planEnd).toISOString() });
  assert.deepEqual(banner, { kind: 'countdown', label: 'Your plan ends in', until: planEnd, renew: true });
});

test('after the plan ends, the three days are named for what they are', () => {
  const lock = now + 2 * day;
  assert.deepEqual(accessBanner({ now, expiresAt: lock, grace: true }),
    { kind: 'countdown', label: 'Your plan has ended. You can reread this for', until: lock, renew: true });
});

test('a page left open through the end of the plan switches to the same message', () => {
  const planEnd = now - 60 * 1000;
  const banner = accessBanner({ now, expiresAt: planEnd + GRACE, planEndsAt: new Date(planEnd).toISOString() });
  assert.equal(banner.label, 'Your plan has ended. You can reread this for');
  assert.equal(banner.until, planEnd + GRACE);
});

test('paid reading with no plan end date means the plan is over, however the API flagged it', () => {
  const lock = now + 2 * day;
  assert.equal(accessBanner({ now, expiresAt: lock, restored: true }).label, 'Your plan has ended. You can reread this for');
  assert.equal(accessBanner({ now, expiresAt: lock, restored: true, planEndsAt: new Date(now + 20 * day).toISOString() }).label, 'Your plan runs until');
});

test('a free member still sees when this month\'s selection ends', () => {
  const end = now + 12 * day;
  assert.deepEqual(accessBanner({ now, expiresAt: end }), { kind: 'countdown', label: 'Your access ends in', until: end, renew: false });
  assert.deepEqual(accessBanner({ now, expiresAt: end, planEndsAt: null }), { kind: 'countdown', label: 'Your access ends in', until: end, renew: false });
});

test('every Nugget page hands the plan end to the bar', () => {
  for (const page of ['page', 'reader/page', 'audio/page', 'musical/page']) {
    const source = fs.readFileSync(new URL(`../app/nugget/[id]/${page}.tsx`, import.meta.url), 'utf8');
    assert.match(source, /planEndsAt=\{nugget\.planEndsAt\}/, page);
  }
});

test('the Reader bar plays the music when there is no commentary, and is not drawn when there is neither', () => {
  const bar = fs.readFileSync(new URL('../components/ReaderAudioBar.tsx', import.meta.url), 'utf8');
  assert.match(bar, /const audioSrc = commentarySrc \|\| musicSrc \|\| null;/);
  assert.match(bar, /if \(!audioSrc\) return null;/);
  assert.doesNotMatch(bar, /No commentary audio has been attached/);
  const reader = fs.readFileSync(new URL('../app/nugget/[id]/reader/page.tsx', import.meta.url), 'utf8');
  assert.match(reader, /musicSrc=\{nugget\.musicalAudioUrl \|\| nugget\.audioUrl \|\| null\}/);
});
