import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL("../lib/library-pagination.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
new Function("exports", "require", js)(exports, require);
const { libraryPageNumbers, isNeighbourPage } = exports;

const E = "ellipsis";

test("first page, last page, the current page and one each side", () => {
  assert.deepEqual(libraryPageNumbers(80, 40), [1, E, 39, 40, 41, E, 80]);
});
test("near the start and the end the strip keeps its length", () => {
  assert.deepEqual(libraryPageNumbers(80, 1), [1, 2, 3, 4, E, 80]);
  assert.deepEqual(libraryPageNumbers(80, 2), [1, 2, 3, 4, E, 80]);
  assert.deepEqual(libraryPageNumbers(80, 3), [1, 2, 3, 4, E, 80]);
  assert.deepEqual(libraryPageNumbers(80, 4), [1, 2, 3, 4, 5, E, 80]);
  assert.deepEqual(libraryPageNumbers(80, 5), [1, E, 4, 5, 6, E, 80]);
  assert.deepEqual(libraryPageNumbers(80, 77), [1, E, 76, 77, 78, 79, 80]);
  assert.deepEqual(libraryPageNumbers(80, 80), [1, E, 77, 78, 79, 80]);
});
test("never more than seven entries, so the arrows stay on the same row", () => {
  for (const total of [8, 9, 17, 40, 80, 500]) {
    for (let page = 1; page <= total; page += 1) {
      const visible = libraryPageNumbers(total, page);
      const numbers = visible.filter(value => typeof value === "number");
      assert.ok(visible.length <= 7, `${total}/${page}: ${visible.length} entries`);
      assert.ok(numbers.includes(page), `${total}/${page}: current page shown`);
      assert.equal(numbers.length, new Set(numbers).size);
      assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
      assert.equal(visible[0], 1);
      assert.equal(visible.at(-1), total);
    }
  }
});
test("a single hidden page is shown rather than replaced by an ellipsis", () => {
  for (const total of [8, 9, 40]) {
    for (let page = 1; page <= total; page += 1) {
      const visible = libraryPageNumbers(total, page);
      visible.forEach((value, index) => {
        if (value !== E) return;
        assert.ok(visible[index + 1] - visible[index - 1] > 2, `${total}/${page}: ellipsis hides one page`);
      });
    }
  }
});
test("small result sets show all pages with no ellipsis", () => {
  assert.deepEqual(libraryPageNumbers(6, 1), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(libraryPageNumbers(7, 4), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(libraryPageNumbers(1, 1), [1]);
});
test("current page input is clamped to valid bounds", () => {
  assert.deepEqual(libraryPageNumbers(80, -9), libraryPageNumbers(80, 1));
  assert.ok(libraryPageNumbers(80, 999).includes(80));
});
test("narrow screens drop the neighbours, never the first, last or current page", () => {
  assert.equal(isNeighbourPage(39, 80, 40), true);
  assert.equal(isNeighbourPage(40, 80, 40), false);
  assert.equal(isNeighbourPage(1, 80, 40), false);
  assert.equal(isNeighbourPage(80, 80, 40), false);
});
