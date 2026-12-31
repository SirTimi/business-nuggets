import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// Loads app/robots.ts or app/sitemap.ts with the site address filled in.
function load(file) {
  const out = {};
  const code = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports', 'require', code)(out, () => ({ SITE_URL: 'https://businessnuggets.com.ng' }));
  return out.default;
}

const robots = load('../app/robots.ts')();
const sitemap = load('../app/sitemap.ts')();
const blocked = (path) => robots.rules.disallow.some((rule) => path === rule || path.startsWith(rule.endsWith('/') ? rule : `${rule}/`) || path.startsWith(rule) && rule.endsWith('/'));

test('robots.txt lets search engines read the public pages and names the sitemap', () => {
  assert.equal(robots.rules.userAgent, '*');
  assert.equal(robots.rules.allow, '/');
  assert.equal(robots.sitemap, 'https://businessnuggets.com.ng/sitemap.xml');
  for (const path of ['/', '/library', '/membership', '/philosophy', '/faqs', '/contact', '/nugget/some-slug', '/topics/leadership', '/library/scripture-index'])
    assert.equal(blocked(path), false, path);
});

test('robots.txt keeps the admin panel, the API routes and member-only pages out', () => {
  for (const path of ['/admin', '/admin/login', '/api/member/proxy/x', '/workspace', '/payment/callback', '/library/account', '/library/playlist/4', '/library/saved-nuggets', '/shared-playlist/abc', '/reset-password'])
    assert.equal(blocked(path), true, path);
});

test('the sitemap lists public pages only, each once, with full addresses', () => {
  const urls = sitemap.map((entry) => entry.url);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.includes('https://businessnuggets.com.ng'));
  assert.ok(urls.includes('https://businessnuggets.com.ng/library'));
  for (const url of urls) {
    assert.match(url, /^https:\/\/businessnuggets\.com\.ng(\/[a-z-]+)?$/);
    assert.equal(blocked(new URL(url).pathname), false, url);
  }
});

test('the visitor homepage is in the HTML the server sends, not held back until scripts run', () => {
  const source = fs.readFileSync(new URL('../components/VisitorOnly.tsx', import.meta.url), 'utf8');
  // No "not ready yet" state that renders an empty screen first.
  assert.doesNotMatch(source, /setReady|if \(!ready\)/);
  assert.match(source, /\{children\}/);
});

test('no page calls a developer machine', () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);
  const root = new URL('..', import.meta.url).pathname;
  const offenders = ['app', 'components'].flatMap((dir) => walk(`${root}${dir}`))
    .filter((file) => /\.(tsx?|mjs)$/.test(file))
    .filter((file) => /fetch\(\s*[`"']http:\/\/localhost/.test(fs.readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, []);
});
