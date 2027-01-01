import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function loadConfig() {
  const out = {};
  const code = ts.transpileModule(fs.readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports', 'require', 'process', code)(out, () => ({}), { env: { NODE_ENV: 'production' } });
  return out.default;
}

test('the site does not advertise its framework', () => {
  assert.equal(loadConfig().poweredByHeader, false);
});

test('every page is sent with the security headers', async () => {
  const [rule] = await loadConfig().headers();
  assert.equal(rule.source, '/:path*');
  const sent = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
  assert.equal(sent['X-Frame-Options'], 'DENY');
  assert.equal(sent['X-Content-Type-Options'], 'nosniff');
  assert.match(sent['Strict-Transport-Security'], /max-age=\d{8}/);
  assert.match(sent['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.match(sent['Content-Security-Policy'], /object-src 'none'/);
  // Production must not allow eval; only the development server needs it.
  assert.doesNotMatch(sent['Content-Security-Policy'], /unsafe-eval/);
});

test('the framework is past the versions with known remote-code-execution advisories', () => {
  const { dependencies } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const [major, minor, patch] = dependencies.next.replace(/^[^\d]*/, '').split('.').map(Number);
  // Advisories against 16.0.0 to 16.4.4 were open on 1 January 2027.
  assert.ok(major > 16 || (major === 16 && (minor > 4 || (minor === 4 && patch >= 5))), `next ${dependencies.next}`);
});

test('the website reaches the API on the site\'s own domain', () => {
  const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  for (const file of ['next.config.ts', 'proxy.ts', 'lib/api.ts', 'cloudbuild.yaml', 'cloudbuild.web.yaml']) {
    assert.match(read(file), /https:\/\/api\.businessnuggets\.com\.ng/, file);
    assert.doesNotMatch(read(file), /business-nuggets-api-[a-z0-9-]+\.a\.run\.app/, file);
  }
});
