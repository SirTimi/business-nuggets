import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const session = {};
new Function('exports', 'process', ts.transpileModule(fs.readFileSync(new URL('../lib/member-session.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(session, { env: { NODE_ENV: 'production' } });

function jar() {
  const cookies = {};
  return { cookies, set: (name, value, options) => { cookies[name] = { value, ...options }; } };
}
const THIRTY_DAYS = 30 * 24 * 60 * 60;

test('"Remember me" keeps the login for 30 days and marks it for renewal', () => {
  const browser = jar();
  session.setMemberSessionCookies(browser, 'token-abc', true);
  assert.equal(browser.cookies.bn_member_token.value, 'token-abc');
  assert.equal(browser.cookies.bn_member_token.maxAge, THIRTY_DAYS);
  assert.equal(browser.cookies.bn_member_remember.value, '1');
  assert.equal(browser.cookies.bn_member_remember.maxAge, THIRTY_DAYS);
});

test('without "Remember me" the login ends with the browser and is not marked for renewal', () => {
  const browser = jar();
  session.setMemberSessionCookies(browser, 'token-abc', false);
  assert.equal(browser.cookies.bn_member_token.value, 'token-abc');
  assert.equal('maxAge' in browser.cookies.bn_member_token, false);
  assert.equal(browser.cookies.bn_member_remember.maxAge, 0);
});

test('signing out removes both cookies', () => {
  const browser = jar();
  session.clearMemberSessionCookies(browser);
  for (const name of ['bn_member_token', 'bn_member_remember']) {
    assert.equal(browser.cookies[name].value, '');
    assert.equal(browser.cookies[name].maxAge, 0);
  }
});

test('neither cookie can be read by page scripts, and both are HTTPS-only in production', () => {
  const browser = jar();
  session.setMemberSessionCookies(browser, 'token-abc', true);
  for (const cookie of Object.values(browser.cookies)) {
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.secure, true);
    assert.equal(cookie.sameSite, 'lax');
    assert.equal(cookie.path, '/');
  }
});

test('every member auth route uses the shared cookie helpers', () => {
  for (const route of ['login', 'register', 'migrate', 'logout', 'session']) {
    const source = fs.readFileSync(new URL(`../app/api/member/auth/${route}/route.ts`, import.meta.url), 'utf8');
    assert.match(source, /setMemberSessionCookies|clearMemberSessionCookies/, route);
    assert.doesNotMatch(source, /maxAge:\s*MEMBER_SESSION_MAX_AGE_SECONDS/, route);
  }
});
