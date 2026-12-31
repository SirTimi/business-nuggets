import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The scripts Cloud Build runs in the google-cloud-cli image. That image has
// gcloud and bash, and no python3 on its PATH: a step that calls python3
// stops with "command not found" (it has happened twice).
const scripts = ['backend/ops/run-migration-job.sh', 'backend/ops/promote-web.sh'];

test('deploy steps do not call python3, which the build image does not have', () => {
  for (const file of scripts) {
    const code = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
      .split('\n').filter((line) => !line.trim().startsWith('#')).join('\n');
    // python3 as a command: at the start of a line, or after | ; & ( or $(
    assert.doesNotMatch(code, /(^|[|;&(]\s*)python3?\s+[-"$\w]/m, file);
  }
});

test('the website is tried at its own address before visitors are sent to it', () => {
  const build = fs.readFileSync(new URL('../cloudbuild.yaml', import.meta.url), 'utf8');
  const deployWeb = build.slice(build.indexOf('id: deploy-web'));
  // Cloud Build deploys it with no visitors on it...
  assert.match(deployWeb, /--no-traffic/);
  assert.match(deployWeb, /--tag=candidate/);
  assert.doesNotMatch(build, /update-traffic/);

  // ...and the deploy workflow tries it, after Cloud Build, before moving traffic.
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.ok(workflow.indexOf('backend/ops/promote-web.sh') > workflow.indexOf('gcloud builds submit'));

  const promote = fs.readFileSync(new URL('../backend/ops/promote-web.sh', import.meta.url), 'utf8');
  // Traffic moves only after the checks, and a failed check leaves before it.
  assert.ok(promote.indexOf('update-traffic') > promote.indexOf('if [ "$failed" -ne 0 ]'));
  assert.match(promote, /if \[ "\$failed" -ne 0 \]; then[\s\S]*?exit 1\s*\nfi/);
});
