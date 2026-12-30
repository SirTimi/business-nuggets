import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const load = async (file) => {
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
};
const { localSettingsPatch, isAccountSettings, AUDIO_SPEEDS, NOTIFICATION_KINDS } = await load('../lib/account-settings.ts');
const follows = await load('../lib/challenge-follows.ts');

const storage = (values) => ({ getItem: (key) => (key in values ? values[key] : null) });

test('nothing saved in this browser means nothing to move', () => {
  assert.equal(localSettingsPatch(storage({})), null);
  assert.equal(localSettingsPatch(storage({ playbackPreferences: '{broken', downloadPreferences: '[]', notificationPreferences: 'null' })), null);
});

test('this browser\'s old choices become an update the API accepts', () => {
  const patch = localSettingsPatch(storage({
    playbackPreferences: JSON.stringify({ audioSpeed: '1.5x', autoplay: false }),
    downloadPreferences: JSON.stringify({ downloadAudio: false, wifiOnly: true }),
    notificationPreferences: JSON.stringify({ dailyNugget: { email: false, inApp: true }, accountAlerts: { email: true, inApp: false } }),
  }));
  assert.deepEqual(patch, {
    playback: { audioSpeed: '1.5x', autoplay: false },
    downloads: { downloadAudio: false, wifiOnly: true },
    notifications: { dailyNugget: { email: false, inApp: true }, accountAlerts: { email: true, inApp: false } },
  });
});

test('damaged or unknown fields are left out instead of failing the whole update', () => {
  const patch = localSettingsPatch(storage({
    playbackPreferences: JSON.stringify({ audioSpeed: '9x', autoplay: 'yes', extra: 1 }),
    downloadPreferences: JSON.stringify({ wifiOnly: false, path: '/etc' }),
    notificationPreferences: JSON.stringify({ dailyNugget: { email: 'no', inApp: false }, marketing: { email: true, inApp: true }, followedTopics: 'all' }),
  }));
  assert.deepEqual(patch, { downloads: { wifiOnly: false }, notifications: { dailyNugget: { inApp: false } } });
});

test('recognises a full set of settings from the API', () => {
  const full = {
    playback: { audioSpeed: '1.0x (Normal)', autoplay: true },
    downloads: { downloadAudio: true, wifiOnly: true },
    notifications: Object.fromEntries(NOTIFICATION_KINDS.map((kind) => [kind, { email: true, inApp: true }])),
  };
  assert.equal(isAccountSettings(full), true);
  assert.equal(isAccountSettings({ ...full, notifications: { dailyNugget: { email: true, inApp: true } } }), false);
  assert.equal(isAccountSettings({ message: 'Unauthorized' }), false);
  assert.equal(isAccountSettings(null), false);
  assert.equal(AUDIO_SPEEDS.includes('1.0x (Normal)'), true);
});

test('the speeds and notification kinds are the ones the API accepts', () => {
  const api = readFileSync(new URL('../backend/src/users/account-settings.ts', import.meta.url), 'utf8');
  const list = (name) => JSON.parse(api.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))[1]);
  assert.deepEqual([...AUDIO_SPEEDS], list('AUDIO_SPEEDS'));
  assert.deepEqual([...NOTIFICATION_KINDS], list('NOTIFICATION_KINDS'));
});

test('challenge follows: reading the account\'s list', () => {
  assert.deepEqual(follows.followedChallengeNames({ challenges: ['Cash flow', '', 3, 'Hiring'] }), ['Cash flow', 'Hiring']);
  assert.deepEqual(follows.followedChallengeNames({ message: 'Unauthorized' }), []);
  assert.deepEqual(follows.followedChallengeNames(null), []);
  // Names are exact.
  assert.equal(follows.followsChallenge(['Cash flow'], ' Cash flow '), true);
  assert.equal(follows.followsChallenge(['Cash flow'], 'cash flow'), false);
});

test('challenge follows: moving this browser\'s follows to the account', () => {
  const local = follows.readLocalChallengeFollows(storage({ followedChallenges: JSON.stringify(['Cash flow', ' Hiring ', 'Cash flow', 7, '', 'Pricing']) }));
  assert.deepEqual(local, ['Cash flow', 'Hiring', 'Pricing']);
  assert.deepEqual(follows.readLocalChallengeFollows(storage({ followedChallenges: '{broken' })), []);
  assert.deepEqual(follows.readLocalChallengeFollows(storage({})), []);

  // Only what the account lacks is sent, and never more than the cap.
  assert.deepEqual(follows.localChallengesToMove(local, ['Hiring']), ['Cash flow', 'Pricing']);
  assert.equal(follows.localChallengesToMove(Array.from({ length: 50 }, (_, i) => `c${i}`), []).length, 20);
  assert.deepEqual(follows.localChallengesToMove(['x'.repeat(161), 'ok'], []), ['ok']);

  // Accepted or refused-for-good ones are forgotten; a failed one is kept for next time.
  assert.deepEqual(follows.localChallengesLeft(local, ['Hiring'], ['Cash flow']), ['Pricing']);
  assert.deepEqual(follows.localChallengesLeft(local, ['Hiring'], ['Cash flow', 'Pricing']), []);
});
