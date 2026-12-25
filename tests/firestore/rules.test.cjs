const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { join } = require('node:path');
const { before, after, test } = require('node:test');
const { assertSucceeds, initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { collection, doc, getDocFromServer, getDocsFromServer, query, setDoc, updateDoc, where } =
  require('firebase/firestore');
const { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } = require('firebase/auth');
const { deleteApp } = require('firebase-admin/app');
require('sucrase/register/ts');

const projectId = 'demo-campbus';
const host = '127.0.0.1';
const { firebaseEnvironment } = require('../../lib/firebase-environment');
assert.deepEqual(firebaseEnvironment(process.env), { emulator: true, projectId });
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');

const fixtures = {
  'users/admin': { role: 'admin', name: 'Admin' },
  'users/student-a': { role: 'student', name: 'Student A', studentId: 's-a' },
  'users/student-b': { role: 'student', name: 'Student B', studentId: 's-b' },
  'users/parent-a': { role: 'parent', parentId: 'p-a' },
  'users/parent-b': { role: 'parent', parentId: 'p-b' },
  'users/driver-a': { role: 'driver' },
  'users/driver-b': { role: 'driver' },
  'users/bad-role': { role: false },
  'users/bad-link': { role: 'parent', parentId: 'p-a' },
  'users/bad-list': { role: 'parent', parentId: 'p-bad' },
  'users/unassigned': { role: 'driver' },
  'students/s-a': { userId: 'student-a', busId: 'b-a', name: 'Student A' },
  'students/s-b': { userId: 'student-b', busId: 'b-b', name: 'Student B' },
  'parents/p-a': { userId: 'parent-a', studentIds: ['s-a'] },
  'parents/p-b': { userId: 'parent-b', studentIds: ['s-b'] },
  'parents/p-bad': { userId: 'bad-list', studentIds: { 's-a': true } },
  'drivers/d-a': { userId: 'driver-a', busId: 'b-a', safetyScore: 80 },
  'drivers/d-b': { userId: 'driver-b', busId: 'b-b', safetyScore: 80 },
  'buses/b-a': { driverId: 'd-a', routeId: 'r-a' },
  'buses/b-b': { driverId: 'd-b', routeId: 'r-b' },
  'routes/r-a': { busId: 'b-a' },
  'routes/r-b': { busId: 'b-b' },
  'routes/stale': { busId: 'b-a' },
  'trips/t-a': { driverId: 'driver-a', busId: 'b-a', routeId: 'r-a', status: 'active' },
  'trips/t-b': { driverId: 'driver-b', busId: 'b-b', routeId: 'r-b', status: 'active' },
  'attendance/a-a': { studentId: 's-a', busId: 'b-a' },
  'attendance/a-b': { studentId: 's-b', busId: 'b-b' },
  'seats/seat-a': { studentId: 's-a', busId: 'b-a' },
  'seats/seat-b': { studentId: 's-b', busId: 'b-b' },
  'notifications/n-a': { userId: 'student-a' },
  'alerts/alert-a': { busId: 'b-a' },
  'sosAlerts/sos-a': { userId: 'student-a', busId: 'b-a' },
  'chatMessages/m-a': { senderId: 'student-a', recipientId: 'parent-a' },
  'chatThreads/c-a': { participantIds: ['student-a', 'parent-a'] },
  'chatThreads/legacy': { participantId: 'student-a' },
  'broadcasts/broadcast-a': { title: 'Synthetic broadcast' },
  'maintenances/maintenance-a': { busId: 'b-a' },
  'activityLogs/log-a': { event: 'synthetic' },
  'busSeatAvailability/b-a': { available: 1 },
  'gpsLocations/g-a': { studentId: 's-a', busId: 'b-a' },
  'gpsLocations/g-b': { studentId: 's-b', busId: 'b-b' },
  'gpsLocations/latest-b-a': { busId: 'b-a', source: 'driver-browser' },
  'gpsLocations/bus-only': { busId: 'b-a' },
  'gpsLocations/mismatched': { studentId: 's-a', busId: 'b-b' },
  'unknown/private': { fixture: true },
};

let environment;
let admin;
let client;
let syntheticUid;
let emulatorIdToken;
const contexts = new Map();
function database(uid) {
  if (!contexts.has(uid)) {
    contexts.set(uid, (uid ? environment.authenticatedContext(uid) : environment.unauthenticatedContext()).firestore());
  }
  return contexts.get(uid);
}
const ref = (uid, path) => doc(database(uid), path);
const read = async (uid, path) => {
  const snapshot = await assertSucceeds(getDocFromServer(ref(uid, path)));
  assert.ok(snapshot.exists(), 'Expected a populated fixture: ' + path);
};
const denied = (operation) => assert.rejects(operation, { code: 'permission-denied' });
const denyRead = (uid, path) => denied(getDocFromServer(ref(uid, path)));
const write = (uid, path, data) => setDoc(ref(uid, path), data);
const update = (uid, path, data) => updateDoc(ref(uid, path), data);

before(async () => {
  admin = require('../../lib/firebase-admin.ts');
  client = require('../../lib/firebase.ts');
  // The CLI loads the configured rules. Passing rules here would replace that source.
  environment = await initializeTestEnvironment({ projectId, firestore: { host, port: 8080 } });
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all(Object.entries(fixtures).map(([path, data]) => setDoc(doc(db, path), data)));
  });
});

after(async () => {
  if (syntheticUid) await admin.adminAuth.deleteUser(syntheticUid);
  if (client) {
    await signOut(client.auth);
    await require('firebase/app').deleteApp(client.default);
  }
  if (admin) await deleteApp(admin.adminAuth.app);
  if (environment) await environment.cleanup();
});

test('01 configured rules compile and both allow and deny fixture reads', async () => {
  await read('admin', 'users/student-a');
  await denyRead(null, 'users/student-a');
});
test('02 demo emulators are reachable and UI responds', async () => {
  const response = await fetch('http://127.0.0.1:4000/');
  assert.equal(response.status, 200);
  await response.body.cancel();
  await admin.adminAuth.listUsers(1);
  await read('admin', 'buses/b-a');
});
test('03 application Admin uses demo without explicit credential settings', () => {
  assert.equal(admin.adminAuth.app.options.projectId, projectId);
  for (const key of ['GOOGLE_APPLICATION_CREDENTIALS', 'FIREBASE_ADMIN_SDK_JSON', 'FIREBASE_PRIVATE_KEY']) {
    assert.equal(process.env[key], undefined);
  }
});
test('04 application Admin writes a synthetic record', async () => {
  await admin.adminFirestore.doc('integrationChecks/task-01d').set({ fixture: true });
});
test('05 application Admin reads that synthetic record', async () => {
  assert.deepEqual((await admin.adminFirestore.doc('integrationChecks/task-01d').get()).data(), { fixture: true });
});
test('06 application SDK connects, signs in and uses real client rules', async () => {
  assert.equal(client.auth.app.options.projectId, projectId);
  assert.equal(client.db.app.options.projectId, projectId);
  assert.equal(client.auth.emulatorConfig.host, host);
  assert.equal(client.auth.emulatorConfig.port, 9099);
  const email = randomUUID() + '@example.test';
  const password = randomUUID();
  const { user } = await createUserWithEmailAndPassword(client.auth, email, password);
  syntheticUid = user.uid;
  await admin.adminFirestore.doc('users/' + user.uid).set({ role: 'student', name: 'Synthetic SDK user' });
  await signOut(client.auth);
  const authenticated = await signInWithEmailAndPassword(client.auth, email, password);
  emulatorIdToken = await authenticated.user.getIdToken();
  assert.equal((await admin.verifyIdToken(emulatorIdToken)).uid, user.uid);
  assert.ok((await getDocFromServer(doc(client.db, 'users', user.uid))).exists());
  await denied(getDocFromServer(doc(client.db, 'users', 'student-a')));
});
test('07 anonymous private reads are denied', () => denyRead(null, 'students/s-a'));
test('08 anonymous protected writes are denied', () => denied(update(null, 'users/student-a', { name: 'Denied' })));
test('09 user reads own profile', () => read('student-a', 'users/student-a'));
test('10 approved profile fields succeed and invalid types and deletion fail', async () => {
  await assertSucceeds(update('student-a', 'users/student-a', { name: 'Updated name', phone: '000' }));
  await denied(update('student-a', 'users/student-a', { phone: 123 }));
  await denied(update('student-a', 'users/student-a', { name: require('firebase/firestore').deleteField() }));
});
test('11 role and protected profile fields are immutable to the owner', async () => {
  for (const [key, value] of Object.entries({ role: 'admin', permissions: ['admin'], studentId: 's-b',
    uid: 'admin', userId: 'admin', email: 'new@example.test', verified: true, status: 'approved' })) {
    await denied(update('student-a', 'users/student-a', { [key]: value }));
  }
});
test('12 users cannot create an administrator profile', () => denied(write('missing', 'users/missing', { role: 'admin' })));
test('13 missing and invalid role records and claimed administrator role fail closed', async () => {
  await denyRead('missing', 'broadcasts/broadcast-a');
  await denyRead('bad-role', 'broadcasts/broadcast-a');
  const claimed = environment.authenticatedContext('missing', { role: 'admin' }).firestore();
  await denied(getDocFromServer(doc(claimed, 'broadcasts/broadcast-a')));
});
test('14 student reads own internal-ID record and assigned transportation', async () => {
  await read('student-a', 'students/s-a');
  await read('student-a', 'buses/b-a');
  await read('student-a', 'routes/r-a');
});
test('15 student cannot read an unrelated record', () => denyRead('student-a', 'students/s-b'));
test('16 student cannot change transportation assignment', () =>
  denied(update('student-a', 'students/s-a', { busId: 'b-b', routeId: 'r-b' })));
test('17 parent reads legitimately linked student and can change approved profile fields', async () => {
  await read('parent-a', 'parents/p-a');
  await read('parent-a', 'students/s-a');
  await assertSucceeds(update('parent-a', 'parents/p-a', { phone: '000' }));
});
test('18 parent cannot read unrelated records or use malformed or unowned links', async () => {
  await denyRead('parent-a', 'students/s-b');
  await denyRead('bad-link', 'students/s-a');
  await denyRead('bad-list', 'students/s-a');
});
test('19 parent cannot change authorization relationships', async () => {
  await denied(update('parent-a', 'parents/p-a', { studentIds: ['s-b'] }));
  await denied(update('parent-a', 'users/parent-a', { parentId: 'p-b' }));
  await denied(update('parent-a', 'parents/p-a', { userId: 'parent-b' }));
});
test('20 parent attendance and seat reads follow linked students', async () => {
  await read('parent-a', 'attendance/a-a');
  await read('parent-a', 'seats/seat-a');
  await denyRead('parent-a', 'attendance/a-b');
  await denyRead('parent-a', 'seats/seat-b');
});
test('21 parent GPS access requires an explicit linked student ID', async () => {
  await read('parent-a', 'gpsLocations/g-a');
  await denyRead('parent-a', 'gpsLocations/g-b');
  await denyRead('parent-a', 'gpsLocations/bus-only');
  await denyRead('parent-a', 'gpsLocations/mismatched');
});
test('22 assigned driver accesses their bus, route, roster, trip and maintenance', async () => {
  for (const path of ['drivers/d-a', 'buses/b-a', 'routes/r-a', 'students/s-a', 'trips/t-a',
    'maintenances/maintenance-a', 'seats/seat-a', 'busSeatAvailability/b-a', 'gpsLocations/bus-only']) {
    await read('driver-a', path);
  }
});
test('23 driver cannot access another assignment and missing assignment fails closed', async () => {
  for (const path of ['drivers/d-b', 'buses/b-b', 'routes/r-b', 'students/s-b', 'trips/t-b', 'attendance/a-b']) {
    await denyRead('driver-a', path);
  }
  await denyRead('unassigned', 'buses/b-a');
  await denyRead('driver-a', 'routes/stale');
});
test('24 driver cannot change own bus assignment', () => denied(update('driver-a', 'drivers/d-a', { busId: 'b-b' })));
test('25 driver cannot change safety score', () => denied(update('driver-a', 'drivers/d-a', { safetyScore: 100 })));
test('26 all client trip creates are denied, including correctly assigned drivers and admins', async () => {
  const trip = { driverId: 'driver-a', busId: 'b-a', routeId: 'r-a', status: 'active', studentCount: 0, startTime: 1 };
  await Promise.all([
    denied(write('driver-a', 'trips/new', trip)),
    denied(write('driver-a', 'trips/concurrent', trip)),
    denied(write('admin', 'trips/admin-create', trip)),
  ]);
  assert.equal((await admin.adminFirestore.collection('trips').get()).size, 2);
  await denied(write('driver-a', 'trips/foreign-driver', { ...trip, driverId: 'driver-b' }));
  await denied(write('driver-a', 'trips/foreign-bus', { ...trip, busId: 'b-b', routeId: 'r-b' }));
  await denied(write('driver-a', 'trips/foreign-route', { ...trip, routeId: 'r-b' }));
  await denied(write('driver-a', 'trips/forged-id', { ...trip, id: 't-b' }));
});
test('27 all client attendance writes are denied without changing stored records', async () => {
  const record = { driverId: 'driver-a', studentId: 's-a', busId: 'b-a',
    routeId: 'r-a', tripId: 't-a', status: 'picked_up', scannedBy: 'manual', scanId: 'scan-a', timestamp: 1 };
  await Promise.all([
    denied(write('driver-a', 'attendance/new', record)),
    denied(write('driver-a', 'attendance/duplicate', record)),
    denied(write('admin', 'attendance/admin-create', record)),
  ]);
  assert.equal((await admin.adminFirestore.collection('attendance').get()).size, 2);
  await denied(write('driver-a', 'attendance/foreign-student', { ...record, studentId: 's-b' }));
  await denied(write('driver-a', 'attendance/foreign-trip', { ...record, tripId: 't-b' }));
  await denied(write('driver-a', 'attendance/foreign-bus', { ...record, busId: 'b-b' }));
});
test('28 driver cannot forge notifications or publish privileged alerts', async () => {
  await denied(write('driver-a', 'notifications/forged', { userId: 'student-a', type: 'admin' }));
  await denied(write('driver-a', 'alerts/forged', { busId: 'b-a' }));
  await denied(write('driver-a', 'sosAlerts/forged', { userId: 'student-a', busId: 'b-a' }));
});
test('29 client admin can manage unrelated profiles and broadcasts but cannot edit assignments', async () => {
  await assertSucceeds(write('admin', 'users/new-student', { role: 'student', name: 'New' }));
  for (const [path, patch] of [
    ['buses/b-a', { driverId: 'd-b' }], ['routes/r-a', { busId: 'b-b' }],
    ['drivers/d-a', { busId: 'b-b' }], ['students/s-a', { busId: 'b-b' }],
    ['parents/p-a', { studentIds: ['s-b'] }], ['users/student-a', { studentId: 's-b' }],
    ['trips/t-a', { status: 'completed' }], ['attendance/a-a', { studentId: 's-b' }],
  ]) {
    const target = admin.adminFirestore.doc(path);
    const before = (await target.get()).data();
    await denied(update('admin', path, patch));
    assert.deepEqual((await target.get()).data(), before);
  }
  await assertSucceeds(write('admin', 'broadcasts/new', { title: 'Synthetic' }));
});
test('30 ordinary authenticated user cannot perform administrator operations', async () => {
  await denied(update('student-a', 'buses/b-a', { routeId: 'r-b' }));
  await denied(write('student-a', 'broadcasts/forged', { title: 'Denied' }));
});
test('31 unknown collections are denied even to a client administrator', async () => {
  await denyRead('admin', 'unknown/private');
  await denied(write('admin', 'unknown/new', { fixture: true }));
});
test('32 anonymous bus, route and seat aggregate reads are denied', async () => {
  for (const path of ['buses/b-a', 'routes/r-a', 'busSeatAvailability/b-a']) await denyRead(null, path);
});
test('33 constrained student roster, profile, and parent attendance queries succeed', async () => {
  for (const [uid, name, field, value] of [
    ['student-a', 'students', 'userId', 'student-a'],
    ['driver-a', 'students', 'busId', 'b-a'],
    ['parent-a', 'attendance', 'studentId', 's-a'],
  ]) {
    const snapshot = await assertSucceeds(getDocsFromServer(query(collection(database(uid), name), where(field, '==', value))));
    assert.ok(!snapshot.empty);
  }
});
test('34 broad roster and attendance queries are rejected', async () => {
  await denied(getDocsFromServer(collection(database('student-a'), 'students')));
  await denied(getDocsFromServer(collection(database('driver-a'), 'students')));
  await denied(getDocsFromServer(collection(database('parent-a'), 'attendance')));
});
test('35 configuration safeguards and production rejection of an unsigned emulator ID token', () => {
  for (const overrides of [
    { FIRESTORE_EMULATOR_HOST: undefined },
    { FIREBASE_AUTH_EMULATOR_HOST: '192.0.2.1:9099' },
    { NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST: '127.0.0.1:8081' },
    { GCLOUD_PROJECT: 'other-project' },
    { NEXT_PUBLIC_FIREBASE_EMULATOR_MODE: 'false' },
    { FIREBASE_PRIVATE_KEY: 'synthetic-placeholder' },
  ]) assert.throws(() => firebaseEnvironment({ ...process.env, ...overrides }));
  assert.ok(emulatorIdToken, 'Expected the local sign-in test to produce a token');
  const rejection = spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const { readFileSync } = require('node:fs');
    const disabled = () => { throw new Error('Network is disabled for token rejection'); };
    for (const protocol of ['node:http', 'node:https']) {
      require(protocol).get = disabled;
      require(protocol).request = disabled;
    }
    globalThis.fetch = disabled;
    require('sucrase/register/ts');
    const { verifyIdToken } = require('./lib/firebase-admin.ts');
    assert.rejects(verifyIdToken(readFileSync(0, 'utf8')),
      (error) => error.code === 'auth/argument-error' && /no "kid" claim/.test(error.message))
      .catch(() => { process.exitCode = 1; });
  `], {
    cwd: join(__dirname, '../..'),
    input: emulatorIdToken,
    timeout: 5000,
    env: { HOME: process.env.HOME, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'campbus-synthetic-production' },
    stdio: ['pipe', 'ignore', 'ignore'],
  });
  assert.equal(rejection.status, 0, 'Expected signature preflight to reject the emulator ID token');
});
test('36 alerts, SOS and notifications are scoped to their recipient or bus', async () => {
  await read('student-a', 'notifications/n-a');
  await denyRead('student-b', 'notifications/n-a');
  await read('driver-a', 'alerts/alert-a');
  await denyRead('driver-b', 'alerts/alert-a');
  await read('student-a', 'sosAlerts/sos-a');
  await denyRead('student-b', 'sosAlerts/sos-a');
});
test('37 chat participants can read, while forged or ambiguous records are denied', async () => {
  await read('student-a', 'chatMessages/m-a');
  await read('parent-a', 'chatMessages/m-a');
  await read('parent-a', 'chatThreads/c-a');
  await denyRead('student-b', 'chatThreads/c-a');
  await denyRead('student-b', 'chatMessages/m-a');
  await denyRead('student-a', 'chatThreads/legacy');
  await denied(write('student-a', 'chatMessages/forged', { senderId: 'student-a', senderRole: 'admin' }));
});
test('38 system logs, GPS writes and maintenance have appropriate restrictions', async () => {
  await read('admin', 'activityLogs/log-a');
  await denyRead('driver-a', 'activityLogs/log-a');
  await denied(write('admin', 'activityLogs/new', { event: 'synthetic' }));
  await denied(write('admin', 'gpsLocations/new', { busId: 'b-a' }));
  for (const user of [null, 'admin', 'driver-a', 'student-a', 'student-b', 'parent-a']) {
    await denyRead(user, 'gpsLocations/latest-b-a');
    await denied(write(user, 'gpsLocations/forged', { busId: 'b-a', source: 'driver-browser' }));
    await denied(update(user, 'gpsLocations/latest-b-a', { lat: 1 }));
  }
  await denyRead('driver-b', 'maintenances/maintenance-a');
});

test('39 new server-mediated portal records deny direct SDK access and tampering', async () => {
  const records = ['etaPreferences/student-a', 'lostFoundReports/item-a', 'portalNotifications/notice-a',
    'notificationReceipts/receipt-a', 'safetyIncidents/incident-a', 'supportThreads/student-a',
    'supportThreads/student-a/messages/message-a', 'maintenanceRecords/record-a', 'routeSchedules/schedule-a'];
  for (const user of [null, 'admin', 'driver-a', 'student-a', 'parent-a']) {
    for (const path of records) {
      await denyRead(user, path);
      await denied(write(user, path, { ownerUid: 'student-a', fabricated: true }));
    }
  }
});
