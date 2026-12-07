import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source = fs.readFileSync(new URL('../mobile/src/lib/media-url.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const exports = {};
new Function('exports', js)(exports);
const { resolveImageUri } = exports;
const api = 'https://example-api.test';
test('mobile R2 covers resolve directly to the configured API', () => {
  const key = 'covers/BN 001 + #.webp';
  const query = '?key=' + encodeURIComponent(key);
  for (const value of ['/api/r2-image' + query, 'https://businessnuggets.com.ng/api/r2-image' + query, 'https://www.businessnuggets.com.ng/api/r2-image' + query]) {
    assert.equal(resolveImageUri(value, api + '/'), api + '/r2-images/cover' + query);
  }
  assert.equal(resolveImageUri('/r2-images/cover' + query, api), api + '/r2-images/cover' + query);
});
test('other public media and missing references remain safe', () => {
  assert.equal(resolveImageUri('https://res.cloudinary.com/example/image.jpg', api), 'https://res.cloudinary.com/example/image.jpg');
  assert.equal(resolveImageUri('/images/cover.png', api), 'https://businessnuggets.com.ng/images/cover.png');
  assert.equal(resolveImageUri('/api/r2-image?key=%ZZ', api), undefined);
  assert.equal(resolveImageUri('/api/r2-image?other=1', api), undefined);
  assert.equal(resolveImageUri(null, api), undefined);
});
