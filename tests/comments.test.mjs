import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/comments.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } });
const { parseCommentDate, commentDateLabel, isCommentPage, appendComments, commentError, commentsUrl, ownCommentsPath } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('reads the date format the API sends, and standard ones', () => {
  // The database's own text form: a space, and a short offset.
  assert.equal(parseCommentDate('2026-12-31 00:25:38.226535+01').toISOString(), '2026-12-30T23:25:38.226Z');
  assert.equal(parseCommentDate('2026-12-31 00:25:38+0130').toISOString(), '2026-12-30T22:55:38.000Z');
  assert.equal(parseCommentDate('2026-12-31 10:00:00-05').toISOString(), '2026-12-31T15:00:00.000Z');
  assert.equal(parseCommentDate('2026-12-31T09:00:00.000Z').toISOString(), '2026-12-31T09:00:00.000Z');
  assert.equal(parseCommentDate('2026-12-31T09:00:00+01:00').toISOString(), '2026-12-31T08:00:00.000Z');
});

test('an unreadable date gives no label instead of "Invalid Date"', () => {
  assert.equal(parseCommentDate('soon'), null);
  assert.equal(parseCommentDate(''), null);
  assert.equal(parseCommentDate(undefined), null);
  assert.equal(commentDateLabel('soon'), '');
  assert.equal(commentDateLabel('2026-12-31 09:00:00+00'), '31 Dec 2026');
});

test('recognises a page of comments', () => {
  assert.equal(isCommentPage({ comments: [], total: 0, page: 1, limit: 20, hasMore: false }), true);
  assert.equal(isCommentPage([]), false);
  assert.equal(isCommentPage(null), false);
  assert.equal(isCommentPage({ message: 'Too many requests' }), false);
});

test('a further page never repeats a comment already shown', () => {
  const shown = [{ id: 9 }, { id: 8 }, { id: 7 }];
  // A new comment was approved meanwhile, so page two starts with one already shown.
  assert.deepEqual(appendComments(shown, [{ id: 7 }, { id: 6 }, { id: 5 }]).map((comment) => comment.id), [9, 8, 7, 6, 5]);
  assert.deepEqual(appendComments([], [{ id: 2 }, { id: 1 }]).map((comment) => comment.id), [2, 1]);
});

test('failed requests get a plain message', () => {
  assert.match(commentError(401, null, 'x'), /log in again/);
  assert.match(commentError(429, { message: 'ThrottlerException: Too Many Requests' }, 'x'), /too quickly/);
  assert.equal(commentError(400, { message: ['body should not be empty', 'body must be a string'] }, 'x'), 'body should not be empty, body must be a string');
  assert.equal(commentError(404, { message: 'Nugget not found' }, 'x'), 'Nugget not found');
  assert.equal(commentError(500, null, 'Could not post your comment.'), 'Could not post your comment.');
});

test('addresses: public list straight from the API, own comments through the member proxy', () => {
  assert.equal(commentsUrl('https://api.example.com/', 'n 1/2', 3), 'https://api.example.com/comments/nugget/n%201%2F2?page=3');
  assert.equal(commentsUrl('https://api.example.com', 'abc'), 'https://api.example.com/comments/nugget/abc?page=1');
  assert.equal(ownCommentsPath('n 1/2'), '/api/member/proxy/comments/nugget/n%201%2F2/mine');
});
