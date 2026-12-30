import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const cover = {};
new Function('exports', ts.transpileModule(fs.readFileSync(new URL('../lib/cover-image.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(cover);

test('a cover address gets the width the browser asked for', () => {
  assert.equal(cover.sizedCoverUrl('/api/r2-image?key=BN-0002.webp', 640), '/api/r2-image?key=BN-0002.webp&w=640');
  assert.equal(cover.sizedCoverUrl('/api/r2-image?key=covers/a%20b.png', 383.6), '/api/r2-image?key=covers/a%20b.png&w=384');
});

test('every other image address is left exactly as it is', () => {
  for (const src of [
    '/images/business-nuggets-logo-336.webp',
    '/media-placeholder.svg',
    'https://res.cloudinary.com/demo/image/upload/sample.jpg',
    'data:image/png;base64,AAAA',
    '/api/r2-image?key=BN-0002.webp&w=256',
    '',
  ]) assert.equal(cover.sizedCoverUrl(src, 640), src);
});

test('a requested width is rounded up to the nearest allowed size', () => {
  assert.equal(cover.coverWidthFor('1'), 96);
  assert.equal(cover.coverWidthFor('96'), 96);
  assert.equal(cover.coverWidthFor('97'), 256);
  assert.equal(cover.coverWidthFor('396'), 640);
  assert.equal(cover.coverWidthFor('640'), 640);
  assert.equal(cover.coverWidthFor('829'), 1080);
  assert.equal(cover.coverWidthFor('1080'), 1080);
});

test('no width, a nonsense width or a very large width means the original is sent', () => {
  for (const value of [null, undefined, '', '0', '-5', '12.5', 'abc', '640px', '1081', '1376', '999999', '1e3'])
    assert.equal(cover.coverWidthFor(value), null, String(value));
});

test('the sizes the site asks for are sizes the cover address serves', () => {
  const config = fs.readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
  const list = name => JSON.parse(config.match(new RegExp(`${name}: (\\[[^\\]]+\\])`))[1]);
  for (const width of [...list('deviceSizes'), ...list('imageSizes')]) {
    const served = cover.coverWidthFor(String(width));
    // Either scaled to exactly that width, or (above the largest size) sent as uploaded.
    assert.ok(served === width || (served === null && width > cover.COVER_MAX_RESIZED_WIDTH), String(width));
  }
});
