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

const { sentFromThisSite } = load('lib/same-origin.ts', {
  '@/lib/site-url': { SITE_URL: 'https://businessnuggets.com.ng' },
});

// What the server sees in the production container: started with -H 0.0.0.0 -p 8080.
const inContainer = { origin: 'https://0.0.0.0:8080', protocol: 'https:' };

function request(headers, nextUrl = inContainer) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { headers: { get: (name) => lower[name.toLowerCase()] ?? null }, nextUrl };
}

test('a page on the live domain may post to the live domain', () => {
  assert.equal(sentFromThisSite(request({
    host: 'businessnuggets.com.ng', 'x-forwarded-proto': 'https', origin: 'https://businessnuggets.com.ng',
  })), true);
});

test('the service address and the candidate address work for their own pages', () => {
  for (const host of ['business-nuggets-web-r2625lsipq-ew.a.run.app', 'candidate---business-nuggets-web-r2625lsipq-ew.a.run.app']) {
    assert.equal(sentFromThisSite(request({ host, 'x-forwarded-proto': 'https', origin: `https://${host}` })), true);
  }
});

test('another site is refused, whatever host it addressed', () => {
  for (const host of ['businessnuggets.com.ng', 'business-nuggets-web-r2625lsipq-ew.a.run.app']) {
    assert.equal(sentFromThisSite(request({ host, 'x-forwarded-proto': 'https', origin: 'https://evil.example' })), false);
  }
});

test('a look-alike host is refused', () => {
  for (const origin of ['https://businessnuggets.com.ng.evil.example', 'https://evil-businessnuggets.com.ng', 'https://businessnuggets.com.ng:8443']) {
    assert.equal(sentFromThisSite(request({ host: 'businessnuggets.com.ng', 'x-forwarded-proto': 'https', origin })), false);
  }
});

test('an unencrypted page is not the same origin as the https site', () => {
  assert.equal(sentFromThisSite(request({
    host: 'business-nuggets-web-r2625lsipq-ew.a.run.app', 'x-forwarded-proto': 'https',
    origin: 'http://business-nuggets-web-r2625lsipq-ew.a.run.app',
  })), false);
});

test('a proxy in front that passes the visitor\'s host along is understood', () => {
  assert.equal(sentFromThisSite(request({
    host: 'internal-name', 'x-forwarded-host': 'members.example.org', 'x-forwarded-proto': 'https',
    origin: 'https://members.example.org',
  })), true);
});

test('local development still works', () => {
  assert.equal(sentFromThisSite(request(
    { host: 'localhost:3000', origin: 'http://localhost:3000' },
    { origin: 'http://localhost:3000', protocol: 'http:' },
  )), true);
});

test('no Origin header: allowed, as before', () => {
  assert.equal(sentFromThisSite(request({ host: 'businessnuggets.com.ng' })), true);
});

test('every route that checks the sender uses the shared check', () => {
  const routes = [
    'app/api/member/proxy/[...path]/route.ts', 'app/api/admin/proxy/[...path]/route.ts',
    'app/api/member/auth/login/route.ts', 'app/api/member/auth/register/route.ts',
    'app/api/member/auth/logout/route.ts', 'app/api/member/auth/migrate/route.ts',
    'app/api/admin/auth/login/route.ts', 'app/api/admin/auth/logout/route.ts',
  ];
  for (const file of routes) {
    const source = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(source, /sentFromThisSite\(request\)/, file);
    assert.doesNotMatch(source, /nextUrl\.origin/, `${file} compares against the server's own bind address`);
  }
});
