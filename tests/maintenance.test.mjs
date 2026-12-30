import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const maintenance = {};
new Function('exports', ts.transpileModule(fs.readFileSync(new URL('../lib/maintenance.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(maintenance);

test('the admin panel and the site\'s own API routes keep working during maintenance', () => {
  for (const path of ['/admin', '/admin/login', '/admin/settings', '/Admin/Login', '/api/admin/proxy/settings/maintenance', '/api/site-branding'])
    assert.equal(maintenance.exemptFromMaintenance(path), true, path);
});

test('a customer returning from Paystack still sees their payment confirmed', () => {
  for (const path of ['/payment/callback', '/Payment/Callback', '/payment/callback/'])
    assert.equal(maintenance.exemptFromMaintenance(path), true, path);
});

test('every visitor and member page shows the maintenance screen', () => {
  for (const path of ['/', '/home', '/library', '/login', '/register', '/membership', '/payment', '/payment/callbacks', '/nugget/some-slug', '/pages/about', '/administrator', '/apiary'])
    assert.equal(maintenance.exemptFromMaintenance(path), false, path);
});

test('maintenance is on only when the settings answer says so plainly', () => {
  assert.equal(maintenance.maintenanceIsOn({ maintenanceMode: true }), true);
  for (const answer of [{ maintenanceMode: false }, { maintenanceMode: 'true' }, { maintenanceMode: 1 }, {}, null, undefined, 'true', []])
    assert.equal(maintenance.maintenanceIsOn(answer), false, JSON.stringify(answer));
});

test('the maintenance screen stands alone and tells search engines not to index it', () => {
  const page = maintenance.MAINTENANCE_PAGE;
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /down for maintenance/);
  // No scripts, and nothing loaded from another site.
  assert.doesNotMatch(page, /<script/i);
  assert.doesNotMatch(page, /https?:\/\//);
  // The one file it loads exists.
  const logo = page.match(/src="([^"]+)"/)[1];
  assert.ok(fs.existsSync(new URL(`../public${logo}`, import.meta.url)), logo);
});

test('the page matcher leaves the admin panel, API routes, build assets and files alone', () => {
  const source = fs.readFileSync(new URL('../proxy.ts', import.meta.url), 'utf8');
  const pattern = JSON.parse(source.match(/matcher: \[(".*")\]/)[1]);
  const matcher = new RegExp(`^${pattern}$`);
  for (const path of ['/', '/home', '/library', '/nugget/a-b', '/login', '/administrator'])
    assert.equal(matcher.test(path), true, path);
  for (const path of ['/admin', '/admin/login', '/api/site-pages', '/_next/static/chunks/a.js', '/images/business-nuggets-logo-336.webp', '/favicon.ico', '/media-placeholder.svg', '/robots.txt'])
    assert.equal(matcher.test(path), false, path);
});
