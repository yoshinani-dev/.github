import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const refs = 'refs/heads/test ' + 'a'.repeat(40) + ' refs/heads/test ' + '0'.repeat(40) + '\n';

function run(t, url, legacyStatus = 0, useLegacy = true) {
  const cwd = mkdtempSync(join(tmpdir(), 'notion-pre-push-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env, HOME: cwd, GIT_CONFIG_NOSYSTEM: '1' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE']) delete env[k];
  const opts = { cwd, env, encoding: 'utf8' };
  assert.equal(spawnSync('git', ['init', '-q'], opts).status, 0);
  assert.equal(spawnSync('git', ['remote', 'add', 'origin', url], opts).status, 0);
  copyFileSync(new URL('./pre-push.mjs', import.meta.url), join(cwd, 'pre-push.mjs'));
  writeFileSync(join(cwd, 'legacy'), '#!/bin/sh\ncat > refs-in\nexit ' + legacyStatus + '\n', { mode: 0o700 });
  writeFileSync(join(cwd, 'notion-flow.mjs'), "import {writeFileSync} from 'node:fs'; writeFileSync('called', 'yes'); process.exit(17);");
  const result = spawnSync(process.execPath, ['pre-push.mjs', useLegacy ? 'legacy' : '', 'origin', url], { ...opts, input: refs });
  if (useLegacy) assert.equal(readFileSync(join(cwd, 'refs-in'), 'utf8'), refs);
  return [result.status, existsSync(join(cwd, 'called'))];
}

test('CP keeps the existing check without calling Notion', t => {
  assert.deepEqual(run(t, 'git@github.com:yoshinani-dev/yoshinani-cp.git'), [0, false]);
});
test('Jarvis works with or without an existing check', t => {
  assert.deepEqual(run(t, 'https://github.com/yoshinani-dev/jarvis', 0, false), [0, false]);
  assert.deepEqual(run(t, 'git@github.com:yoshinani-dev/jarvis.git'), [0, false]);
});
test('failed checks still block both repositories', t => {
  for (const name of ['jarvis', 'yoshinani-cp', 'omd-cp']) {
    assert.deepEqual(run(t, 'git@github.com:yoshinani-dev/' + name + '.git', 9), [9, false]);
  }
});
test('all repositories push without Notion, including clients', t => {
  for (const path of ['other/jarvis', 'yoshinani-dev/jarvis-test', 'yoshinani-dev/yoshinani-brick']) {
    assert.deepEqual(run(t, 'git@github.com:' + path + '.git'), [0, false]);
  }
});

test('obsolete pre-push verifier exits without any repository or credentials', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'offline-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync(new URL('./notion-flow.mjs', import.meta.url), join(cwd, 'notion-flow.mjs'));
  const result = spawnSync(process.execPath, ['notion-flow.mjs', 'verify', '--pre-push'],
    { cwd, env: { PATH: '' }, input: refs, timeout: 3000 });
  assert.equal(result.status, 0);
});
