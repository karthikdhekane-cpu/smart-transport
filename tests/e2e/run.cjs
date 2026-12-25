const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { join } = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
require('sucrase/register/ts');

const { firebaseEnvironment } = require('../../lib/firebase-environment');
assert.deepEqual(firebaseEnvironment(process.env), { emulator: true, projectId: 'demo-campbus' });
const { adminAuth, adminFirestore } = require('../../lib/firebase-admin.ts');

async function run() {
  const accounts = {};
  const ids = {};
  for (const role of ['admin', 'driver', 'student', 'parent']) {
    const credentials = { email: randomUUID() + '@example.test', password: randomUUID() };
    const user = await adminAuth.createUser(credentials);
    ids[role] = user.uid;
    await adminFirestore.doc('users/' + user.uid).set({
      role, name: 'Synthetic ' + role,
      ...(role === 'parent' ? { parentId: 'regression-parent' } : {}),
      ...(role === 'student' ? { studentId: 'regression-student' } : {}),
    });
    accounts[role] = credentials;
  }
  for (const [path, record] of Object.entries({
    'drivers/regression-driver': { userId: ids.driver, busId: 'regression-bus', name: 'Synthetic driver' },
    'students/regression-student': { userId: ids.student, busId: 'regression-bus', rollNo: 'SYNTHETIC', name: 'Synthetic student one' },
    'parents/regression-parent': { userId: ids.parent, studentIds: ['regression-student', 'regression-student-two'] },
    'buses/regression-bus': { number: 'Synthetic bus', driverId: 'regression-driver', routeId: 'regression-route' },
    'students/regression-student-two': { busId: 'regression-bus-two', name: 'Synthetic student two' },
    'buses/regression-bus-two': { number: 'Synthetic bus two' },
    'routes/regression-route': { name: 'Synthetic route', busId: 'regression-bus', stops: [
      {id:'regression-stop-one', name:'Synthetic stop one', lat:12.969, lng:77.59, order:1, scheduledTime:'08:00'},
      {id:'regression-stop-two', name:'Synthetic stop two', lat:12.97, lng:77.59, order:2, scheduledTime:'08:05'},
    ] },
  })) await adminFirestore.doc(path).set(record);
  const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3137'],
    { stdio: ['ignore', 'ignore', 'inherit'], env: process.env });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 30 && next.exitCode === null; attempt++) {
      try {
        const response = await fetch('http://127.0.0.1:3137/api/auth/me');
        ready = response.status === 401;
        await response.body?.cancel();
        if (ready) break;
      } catch {}
      await wait(500);
    }
    assert.ok(ready, 'Isolated Next.js instance did not become ready');
    const files = (process.env.CAMPBUS_E2E_FILES || '').split(',').map(name=>name.trim()).filter(Boolean);
    assert.ok(files.every(name=>/^[a-z0-9-]+\.spec\.ts$/.test(name)), 'Invalid local browser-test selection');
    const playwright = spawn(process.execPath, [join(process.cwd(), 'node_modules/@playwright/test/cli.js'), 'test', ...(files.length ? files : process.env.CAMPBUS_E2E_JOURNEY_ONLY === '1' ? ['journey-sync.spec.ts'] : [])], {
      stdio: 'inherit',
      env: {
        ...process.env,
        CAMPBUS_E2E_ISOLATED: '1',
        CAMPBUS_E2E_ACCOUNTS: JSON.stringify(accounts),
      },
    });
    const [code] = await once(playwright, 'exit');
    process.exitCode = code ?? 1;
  } finally {
    next.kill('SIGTERM');
    await require('firebase-admin/app').deleteApp(adminAuth.app);
  }
}

run().catch(() => {
  console.error('Isolated Playwright runner failed');
  process.exitCode = 1;
});
