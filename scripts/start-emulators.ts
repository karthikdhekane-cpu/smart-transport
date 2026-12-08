#!/usr/bin/env -S node --experimental-strip-types

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.versions.node.split('.')[0] !== '22') {
  throw new Error('Activate Node.js 22 before starting the Firebase emulators');
}

const localState = mkdtempSync(join(tmpdir(), 'campbus-firebase-'));
const child = spawn('firebase', ['emulators:start', '--only', 'auth,firestore', '--project', 'demo-campbus'], {
  stdio: 'inherit',
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  env: {
    PATH: process.env.PATH,
    HOME: localState,
    XDG_CONFIG_HOME: localState,
    FIREBASE_EMULATORS_PATH: process.env.FIREBASE_EMULATORS_PATH ??
      join(homedir(), '.cache', 'firebase', 'emulators'),
    CI: 'true',
    NODE_ENV: 'development',
  },
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => child.kill(signal));
}
child.on('error', () => {
  console.error('Unable to start the Firebase CLI');
  process.exitCode = 1;
});
child.on('close', (code) => {
  process.exitCode = code ?? 1;
});
