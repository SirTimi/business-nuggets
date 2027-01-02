import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const lib = {};
new Function('exports', ts.transpileModule(fs.readFileSync(new URL('../lib/opening-question.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(lib);

test('a question that opens the About introduction is set apart, and no text is lost', () => {
  assert.deepEqual(lib.openingQuestion('How do we work? Like this.\n\nAnd this.'), { question: 'How do we work?', rest: 'Like this.\n\nAnd this.' });
  for (const text of ['Timeless wisdom.', 'A statement. A question? More.', 'Only a question?', '']) {
    assert.deepEqual(lib.openingQuestion(text), { question: '', rest: text });
  }
});
