import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const follows = {};
new Function('exports', ts.transpileModule(fs.readFileSync(new URL('../lib/topic-follows.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(follows);

const account = [{ id: 1, userId: 9, topic: 'Leadership' }, { id: 2, userId: 9, topic: 'Money & Stewardship' }];

test('a topic counts as followed whatever its capitals or spacing', () => {
  assert.equal(follows.isFollowing(account, 'Leadership'), true);
  assert.equal(follows.isFollowing(account, '  leadership '), true);
  assert.equal(follows.isFollowing(account, 'Money & Stewardship'), true);
  assert.equal(follows.isFollowing(account, 'Strategy'), false);
});

test('an unexpected answer from the API is treated as no follows', () => {
  for (const answer of [null, undefined, {}, 'Leadership', { message: 'error' }, [null, 5, {}, { topic: 7 }]])
    assert.equal(follows.isFollowing(answer, 'Leadership'), false);
});

test('follows stored only in this browser are read, and a damaged list is ignored', () => {
  const storage = value => ({ getItem: () => value });
  assert.deepEqual(follows.readLocalFollows(storage('["Leadership","Strategy"]')), ['Leadership', 'Strategy']);
  assert.deepEqual(follows.readLocalFollows(storage(null)), []);
  assert.deepEqual(follows.readLocalFollows(storage('not json')), []);
  assert.deepEqual(follows.readLocalFollows(storage('{"a":1}')), []);
  assert.deepEqual(follows.readLocalFollows(storage('["Leadership", 5, "", null]')), ['Leadership']);
});

test('only browser follows the account does not already have are moved, once each', () => {
  assert.deepEqual(
    follows.localFollowsToMove(['leadership', 'Strategy', ' strategy ', 'Growth'], account),
    ['Strategy', 'Growth'],
  );
  assert.deepEqual(follows.localFollowsToMove([], account), []);
});

test('moving browser follows is capped', () => {
  const many = Array.from({ length: 500 }, (_, index) => `Topic ${index}`);
  assert.equal(follows.localFollowsToMove(many, []).length, 20);
  assert.equal(follows.localFollowsToMove(['x'.repeat(5000)], [])[0].length, 160);
});

test('unfollowing uses the name exactly as the account stores it', () => {
  const stored = [{ topic: ' leadership ' }, { topic: 'Money & Stewardship' }];
  assert.equal(follows.storedFollowName(stored, 'Leadership'), ' leadership ');
  assert.equal(follows.storedFollowName(stored, 'money & stewardship'), 'Money & Stewardship');
  assert.equal(follows.storedFollowName(stored, 'Strategy'), null);
  assert.equal(follows.storedFollowName(null, 'Strategy'), null);
});

test('a browser follow is forgotten only once the account has it', () => {
  const local = ['Leadership', 'Strategy', 'Growth', 'Character'];
  // The account already had Leadership; Strategy was accepted; Growth failed; Character was not tried.
  assert.deepEqual(follows.localFollowsLeft(local, account, ['Strategy']), ['Growth', 'Character']);
  // Everything accepted: nothing is left behind.
  assert.deepEqual(follows.localFollowsLeft(local, account, ['Strategy', 'Growth', 'Character']), []);
  // Nothing accepted (offline): every unsaved follow is kept.
  assert.deepEqual(follows.localFollowsLeft(local, account, []), ['Strategy', 'Growth', 'Character']);
});

test('follows past the cap are kept for a later visit, not dropped', () => {
  const many = Array.from({ length: 50 }, (_, index) => `Topic ${index}`);
  const tried = follows.localFollowsToMove(many, []);
  const left = follows.localFollowsLeft(many, [], tried);
  assert.equal(tried.length, 20);
  assert.equal(left.length, 30);
  assert.equal(left[0], 'Topic 20');
});

test('the Follow button saves to the account, not only to the browser', () => {
  const button = fs.readFileSync(new URL('../components/FollowTopicButton.tsx', import.meta.url), 'utf8');
  assert.match(button, /FOLLOWS_PATH/);
  assert.match(button, /method: "POST"/);
  assert.match(button, /method: "DELETE"/);
  // It unfollows with the account's own spelling and only forgets accepted follows.
  assert.match(button, /storedName \?\? topic/);
  assert.match(button, /localFollowsLeft\(local, saved, moved\)/);
});
