#!/usr/bin/env node
// Preserve the original checks, stdin and remote arguments. Notion sync is
// performed after delivery, separately from Git, even for older installations.
import { spawnSync } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { resolve } from 'node:path';

const [legacy, ...remoteArgs] = process.argv.slice(2);
if (legacy) {
  const hook = resolve(legacy);
  try {
    accessSync(hook, constants.X_OK);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EACCES') process.exit(0);
    throw error;
  }
  const result = spawnSync(hook, remoteArgs, { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
