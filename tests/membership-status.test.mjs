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

const { membershipState, longDate, GRACE_MS } = load('lib/membership-status.ts');
const now = Date.parse('2027-01-10T12:00:00Z');
const at = (ms) => new Date(now + ms).toISOString();
const paid = { membershipTier: 'premium', subscriptionPlan: 'premium-monthly', subscriptionStatus: 'active' };
const hour = 60 * 60 * 1000;

test('a free member is on free access', () => {
  assert.equal(membershipState({ membershipTier: 'free', subscriptionPlan: 'free' }, now), 'free');
  assert.equal(membershipState(null, now), 'free');
});

test('a paid plan that has not ended is paid', () => {
  assert.equal(membershipState({ ...paid, subscriptionExpiresAt: at(hour) }, now), 'paid');
  assert.equal(membershipState({ ...paid, membershipTier: 'Premium', subscriptionExpiresAt: at(hour) }, now), 'paid');
});

test('for three days after it ends the member is in grace, then free', () => {
  assert.equal(membershipState({ ...paid, subscriptionExpiresAt: at(-hour) }, now), 'grace');
  assert.equal(membershipState({ ...paid, subscriptionExpiresAt: at(-GRACE_MS + hour) }, now), 'grace');
  assert.equal(membershipState({ ...paid, subscriptionExpiresAt: at(-GRACE_MS - hour) }, now), 'free');
});

test('a cancelled or revoked plan, or one with no end date, is not shown as paid', () => {
  assert.equal(membershipState({ ...paid, subscriptionStatus: 'cancelled', subscriptionExpiresAt: at(hour) }, now), 'free');
  assert.equal(membershipState({ ...paid, subscriptionStatus: 'revoked', subscriptionExpiresAt: at(hour) }, now), 'free');
  assert.equal(membershipState({ ...paid, subscriptionExpiresAt: null }, now), 'free');
});

test('the Membership page applies the same rule', () => {
  const page = fs.readFileSync(new URL('../app/membership/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /membershipTier\?\.toLowerCase\(\) === "premium"/);
  assert.match(page, /subscriptionStatus !== "cancelled"/);
  assert.match(page, /subscriptionStatus !== "revoked"/);
  assert.match(page, /expiry \+ 72 \* 60 \* 60 \* 1000/);
});

test('dates are written out', () => {
  assert.equal(longDate('2027-02-03T10:00:00Z'), '3 February 2027');
  assert.equal(longDate(null), '');
  assert.equal(longDate('not a date'), '');
});
