import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(fs.readFileSync(new URL('../lib/nugget-card.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const card = {};
new Function('exports', code)(card);

test('a locked Nugget is worded by its lock, never as something to listen to', () => {
  assert.equal(card.nuggetCardLabel({ accessLocked: true, accessReason: 'ACCOUNT_REQUIRED', nuggetAudioUrl: null }), 'Free account');
  assert.equal(card.nuggetCardLabel({ accessLocked: true, accessReason: 'PREMIUM_REQUIRED', isGold: true }), 'Premium');
  assert.equal(card.nuggetCardLabel({ locked: true, isGold: true }), 'Premium');
  assert.equal(card.nuggetCardLabel({ accessLocked: true, accessAvailable: false, accessReason: 'NUGGET_QUOTA_REACHED' }), 'Plan limit reached');
});

test('an open Nugget says Listen only when it has a track', () => {
  assert.equal(card.nuggetCardLabel({ publicPreview: true }), 'Read');
  assert.equal(card.nuggetCardLabel({ nuggetAudioUrl: '' , audioUrl: null }), 'Read');
  assert.equal(card.nuggetCardLabel({ nuggetAudioUrl: 'https://media/track.mp3' }), 'Listen & Read');
  assert.equal(card.nuggetCardLabel({ musicalAudioUrl: 'https://media/song.mp3' }), 'Listen & Read');
  // A member's unopened Nugget is still theirs to open.
  assert.equal(card.nuggetCardLock({ accessLocked: true, accessAvailable: true, accessReason: 'OPEN_TO_START' }), 'open');
});

test("a paying member's Gold Nugget follows the API's decision, not the Gold flag", () => {
  const gold = { isGold: true, locked: true, accessLocked: true };
  assert.equal(card.nuggetCardLabel({ ...gold, accessAvailable: true, accessReason: 'OPEN_TO_START' }), 'Read');
  assert.equal(card.nuggetCardLabel({ ...gold, accessAvailable: false, accessReason: 'NUGGET_QUOTA_REACHED' }), 'Plan limit reached');
  assert.equal(card.nuggetCardLabel({ ...gold, accessAvailable: false, accessReason: 'SUBSCRIPTION_GRACE' }), 'Renew to open');
  assert.equal(card.nuggetCardLabel({ ...gold, accessAvailable: false, accessReason: 'PREMIUM_REQUIRED' }), 'Premium');
});
