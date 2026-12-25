const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { before, after, test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { join } = require('node:path');
require('sucrase/register/ts');

const project = 'demo-campbus';
const { firebaseEnvironment } = require('../../lib/firebase-environment');
assert.deepEqual(firebaseEnvironment(process.env), { emulator: true, projectId: project });
const { adminAuth, adminFirestore: db } = require('../../lib/firebase-admin.ts');
const smoke = process.env.CAMPBUS_PORTAL_SMOKE === '1';
const origin = 'http://127.0.0.1:3137';
const accounts = {};
const ids = {};
const roles = {
  admin: 'admin', a: 'student', b: 'student', pa: 'parent', pb: 'parent',
  da: 'driver', db: 'driver', missing: null, invalid: 'invalid', disabled: 'student', outage: 'admin', expired: 'student', revoked: 'student',
};

async function request(method, path, who, body, extras = {}) {
  const { headers, ...options } = extras;
  return fetch(origin + path, {
    method, redirect: 'manual', ...options,
    headers: {
      ...(who ? { Authorization: 'Bearer ' + accounts[who].token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
}

async function expectStatus(method, path, who, body, status, extras) {
  const response = await request(method, path, who, body, extras);
  assert.equal(response.status, status, method + ' ' + path);
  if (response.headers.get('content-type')?.includes('application/json')) return response.json();
  await response.body?.cancel();
  return null;
}

async function docs(entries) {
  await Promise.all(Object.entries(entries).map(([path, fields]) => db.doc(path).set(fields)));
}

let server;
before(async () => {
  await Promise.all(Object.entries(roles).map(async ([key, role]) => {
    const email = key + '-' + randomUUID() + '@example.test';
    const password = randomUUID();
    const authUser = await adminAuth.createUser({ email, password });
    ids[key] = authUser.uid;
    if (role !== null) await db.doc('users/' + authUser.uid).set({
      role, name: 'Synthetic ' + key, permissions: ['ignored'],
      ...(key === 'pa' || key === 'pb' ? { parentId: key } : {}),
    });
    if (key === 'invalid' || key === 'b') await adminAuth.setCustomUserClaims(authUser.uid, { role: 'admin' });
    const signIn = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(signIn.status, 200);
    accounts[key] = { email, password, token: (await signIn.json()).idToken };
    if (key === 'disabled') await adminAuth.updateUser(authUser.uid, { disabled: true });
  }));
  if (!smoke) {
    // Firebase revocation and token issuance use second-resolution timestamps.
    await delay(1100);
    await adminAuth.revokeRefreshTokens(ids.revoked);
  }
  await docs({
    'buses/ba': { driverId: 'driver-a', routeId: 'ra', number: 'A', studentIds: ['private-fixture'] },
    'buses/bb': { driverId: 'driver-b', routeId: 'rb', number: 'B' },
    'buses/free': { number: 'Free' }, 'drivers/free': { userId: 'free-driver' }, 'routes/free': { name: 'Free' },
    'drivers/driver-a': { userId: ids.da, busId: 'ba', safetyScore: 80 },
    'drivers/driver-b': { userId: ids.db, busId: 'bb', safetyScore: 79 },
    'students/sa': { userId: ids.a, busId: 'ba', name: 'A', rollNo: 'A' },
    'students/sb': { userId: ids.b, busId: 'bb', name: 'B', rollNo: 'B' },
    'parents/pa': { userId: ids.pa, studentIds: ['sa'] },
    'parents/pb': { userId: ids.pb, studentIds: ['sb'] },
    'routes/ra': { busId: 'ba', name: 'A', stops: [{id:'synthetic-stop', name:'Synthetic stop', lat:15.36, lng:75.12, order:1, scheduledTime:'08:00'}] },
    'routes/rb': { busId: 'bb', name: 'B', stops: [] },
    'trips/tb': { driverId: ids.db, busId: 'bb', routeId: 'rb', status: 'active' },
    'trips/deletable': { status: 'scheduled' },
    'attendance/other': { driverId: ids.db, busId: 'bb', tripId: 'tb', studentId: 'sb' },
  });
  server = spawn(process.execPath, [
    join(process.cwd(), 'node_modules/next/dist/bin/next'), smoke ? 'start' : 'dev', ...(smoke ? [] : ['--webpack']), '-H', '127.0.0.1', '-p', '3137',
  ], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_OPTIONS: '--require=' + JSON.stringify(join(__dirname, 'authorization-faults.cjs')),
      CAMPBUS_TEST_OUTAGE_UID: ids.outage,
      CAMPBUS_TEST_EXPIRED_UID: ids.expired,
    },
  });
  for (let attempt = 0; attempt < 45; attempt++) {
    if (server.exitCode !== null) throw new Error('Next.js exited before becoming ready');
    try {
      if ((await request('GET', '/api/auth/me')).status === 401) return;
    } catch {}
    await delay(1000);
  }
  throw new Error('Next.js did not become ready on loopback');
});

after(async () => {
  server?.kill('SIGTERM');
  await require('firebase-admin/app').deleteApp(adminAuth.app);
});

if (!smoke) {
  const handlers = [
    ['/api/auth/me', 'GET'], ['/api/auth/verify', 'POST', { token: 'invalid' }, 401],
    ['/api/auth/logout', 'POST'], ['/api/buses', 'GET'], ['/api/buses', 'POST'], ['/api/buses', 'DELETE'],
    ['/api/buses/ba', 'GET'], ['/api/buses/ba', 'PUT'], ['/api/buses/ba', 'DELETE'],
    ['/api/routes', 'GET'], ['/api/routes', 'POST'], ['/api/routes', 'DELETE'],
    ['/api/routes/ra', 'GET'], ['/api/routes/ra', 'PUT'], ['/api/routes/ra', 'DELETE'],
    ['/api/drivers', 'GET'], ['/api/drivers', 'POST'], ['/api/drivers', 'DELETE'],
    ['/api/drivers/driver-a', 'GET'], ['/api/drivers/driver-a', 'PUT'], ['/api/drivers/driver-a', 'DELETE'],
    ['/api/drivers/me', 'GET'], ['/api/students', 'GET'], ['/api/students', 'POST'], ['/api/students', 'DELETE'],
    ['/api/students/sa', 'GET'], ['/api/students/sa', 'PUT'],
    ['/api/trips', 'GET'], ['/api/trips', 'POST'], ['/api/trips', 'PUT'],
    ['/api/trips/tb', 'GET'], ['/api/trips/tb', 'PUT'], ['/api/trips/tb', 'DELETE'],
    ['/api/assignments/bus', 'POST'], ['/api/assignments/bus', 'DELETE'],
    ['/api/assignments/driver', 'POST'], ['/api/assignments/driver', 'DELETE'],
    ['/api/attendance', 'GET'], ['/api/attendance', 'POST'], ['/api/gps', 'GET'], ['/api/gps', 'POST'], ['/api/journey', 'GET'],
    ['/api/eta', 'GET'], ['/api/eta', 'PUT'], ['/api/eta', 'DELETE'],
    ['/api/notifications', 'GET'], ['/api/notifications', 'PUT'],
    ['/api/lost-found', 'GET'], ['/api/lost-found', 'POST'], ['/api/lost-found', 'PUT'],
    ['/api/safety/incidents', 'GET'], ['/api/safety/incidents', 'POST'], ['/api/safety/incidents', 'PUT'], ['/api/safety/incidents', 'PATCH'],
    ['/api/admin/summary', 'GET'], ['/api/admin/operations', 'GET'], ['/api/admin/operations', 'POST'], ['/api/admin/broadcast','GET'], ['/api/admin/broadcast','POST'],
    ['/api/admin/weather','GET'], ['/api/driver/operations', 'GET'], ['/api/driver/operations','PUT',{status:'idle'}], ['/api/chat','GET'], ['/api/chat','POST'],

  ];
  for (const [path, method, body, status] of handlers) {
    test(method + ' ' + path + ' rejects unauthenticated traffic', () =>
      expectStatus(method, path, null, body, status ?? 401));
  }
  test('every handler rejects valid tokens without a trusted role profile', async () => {
    for (const [path, method] of handlers) {
      const verification = path === '/api/auth/verify';
      await expectStatus(method, path, verification ? null : 'missing',
        verification ? { token: accounts.missing.token } : undefined, 403);
    }
  });
  test('journey projections reject unauthorized scope and omit unrelated records', async () => {
    const student = await expectStatus('GET', '/api/journey', 'a', undefined, 200);
    assert.equal(student.buses[0].busId, 'ba');
    assert.equal(student.students.length, 1);
    assert.equal(student.buses[0].attendance, undefined);
    assert.equal(student.viewerName, 'Synthetic a');
    await db.doc('users/' + ids.a).update({ name: 'Updated synthetic profile' });
    assert.equal((await expectStatus('GET', '/api/journey', 'a', undefined, 200)).viewerName, 'Updated synthetic profile');
    await db.doc('users/' + ids.a).update({ name: 'Synthetic a' });

    const parent = await expectStatus('GET', '/api/journey?studentId=sa', 'pa', undefined, 200);
    assert.equal(parent.buses[0].busId, 'ba');
    assert.equal(parent.buses[0].attendance, undefined);
    await expectStatus('GET', '/api/journey?studentId=sb', 'pa', undefined, 403);
    await expectStatus('GET', '/api/journey?after=ba', 'a', undefined, 403);
    const driver = await expectStatus('GET', '/api/journey', 'da', undefined, 200);
    assert.deepEqual(driver.buses.map(bus => bus.busId), ['ba']);
    await expectStatus('GET', '/api/journey?studentId=sb', 'da', undefined, 403);
    const admin = await expectStatus('GET', '/api/journey', 'admin', undefined, 200);
    assert.ok(admin.buses.some(bus => bus.busId === 'bb'));
    const mapRoute=admin.buses.find(bus=>bus.busId==='ba').mapRoute;
    assert.equal(typeof mapRoute.name,'string');
    assert.ok(mapRoute.stops.length);
    assert.deepEqual(Object.keys(mapRoute.stops[0]).sort(),['lat','lng','name']);
    assert.equal(student.buses[0].mapRoute,undefined);
    assert.equal(parent.buses[0].mapRoute,undefined);
    assert.equal(driver.buses[0].mapRoute,undefined);
    const summary = await expectStatus('GET', '/api/admin/summary', 'admin', undefined, 200);
    assert.deepEqual(summary, { buses: 3, students: 2, routes: 3, activeTrips: 1 });
    for (const who of ['a','pa','da']) await expectStatus('GET', '/api/admin/summary', who, undefined, 403);
    await expectStatus('GET', '/api/eta', 'admin', undefined, 403);
    await expectStatus('GET', '/api/eta', 'da', undefined, 200);
    await expectStatus('GET', '/api/eta?studentId=sa', 'da', undefined, 403);
    await expectStatus('GET', '/api/eta?studentId=sb', 'pa', undefined, 403);
    await expectStatus('GET', '/api/eta', 'a', undefined, 200);
    await expectStatus('PUT', '/api/eta', 'a', {stopId:'unassigned-stop',minutes:5}, 403);


    await expectStatus('PUT', '/api/students/sa', 'admin', { busId: 'bb' }, 409);
    await expectStatus('PUT', '/api/students/sa', 'admin', { busId: 'free' }, 200);
    assert.equal((await expectStatus('GET', '/api/journey', 'a', undefined, 200)).buses[0].busId, 'free');
    assert.equal((await expectStatus('GET', '/api/journey', 'pa', undefined, 200)).buses[0].busId, 'free');
    assert.equal((await expectStatus('GET', '/api/journey', 'da', undefined, 200)).buses[0].assignedCount, 0);
    await expectStatus('PUT', '/api/students/sa', 'admin', { busId: 'ba' }, 200);

  });
  test('malformed, expired and invalid tokens, forged headers, missing and conflicting profiles, disabled account', async () => {
    for (const header of ['Basic invalid', 'Bearer invalid', 'Bearer a.b.c']) {
      await expectStatus('GET', '/api/auth/me', null, undefined, 401, { headers: { Authorization: header } });
    }
    await expectStatus('GET', '/api/auth/me', null, undefined, 401, { headers: { 'x-user-id': ids.admin, 'x-role': 'admin' } });
    for (const key of ['missing', 'invalid', 'b']) await expectStatus('GET', '/api/auth/me', key, undefined, 403);
    await expectStatus('GET', '/api/auth/me', 'disabled', undefined, 401);
    await expectStatus('GET', '/api/auth/me', 'expired', undefined, 401);
    await expectStatus('GET', '/api/auth/me', 'revoked', undefined, 401);
    const portalForgery = await request('GET', '/admin', null, undefined, {
      headers: { Cookie: 'campbus_portal_session=invalid', 'x-role': 'admin', 'x-user-id': ids.admin },
    });
    assert.equal(portalForgery.status, 307);
    assert.equal(new URL(portalForgery.headers.get('location'), origin).pathname, '/login');
    const own = await expectStatus('GET', '/api/auth/me', 'a', undefined, 200);
    assert.equal(own.uid, ids.a);
    assert.deepEqual(own.permissions, []);
    await expectStatus('POST', '/api/auth/verify', null, { token: accounts.a.token }, 200);
    await expectStatus('POST', '/api/auth/logout', 'a', undefined, 200);
  });
  test('legacy login cannot establish a session or provision a privileged profile', async () => {
    const body = { email: randomUUID() + '@example.test', password: randomUUID(), role: 'admin' };
    const before = (await db.collection('users').get()).docs.map(doc => [doc.id, doc.data()]);
    for (const [path, status] of [['/api/auth/login', 404], ['/api/auth/verify', 400]]) {
      const response = await request('POST', path, null, body);
      assert.equal(response.status, status);
      assert.equal(response.headers.get('set-cookie'), null);
      await response.body?.cancel();
    }
    assert.deepEqual((await db.collection('users').get()).docs.map(doc => [doc.id, doc.data()]), before);
    await assert.rejects(adminAuth.getUserByEmail(body.email), { code: 'auth/user-not-found' });
  });
  test('a profile lookup outage returns 503 and leaves data unchanged', async () => {
    const baseline = (await db.doc('buses/ba').get()).data();
    const error = await expectStatus('PUT', '/api/buses/ba', 'outage', { number: 'Denied' }, 503);
    assert.deepEqual(error, { error: 'Authentication service unavailable' });
    assert.deepEqual((await db.doc('buses/ba').get()).data(), baseline);
  });
  test('administrator CRUD and non-admin rejection leave protected data unchanged', async () => {
    for (const [group, field, body, patch] of [
      ['buses', 'busId', { number: 'Temporary', capacity: 10 }, { number: 'Updated' }],
      ['routes', 'routeId', { name: 'Temporary', color: '#123456' }, { name: 'Updated' }],
      ['drivers', 'driverId', { licenseNumber: 'Synthetic' }, { safetyScore: 85 }],
      ['students', 'studentId', { rollNo: 'Synthetic' }, { rollNo: 'Updated' }],
    ]) {
      const item = { buses: 'bus', routes: 'route', drivers: 'driver', students: 'student' }[group];
      const base = '/api/' + group;
      const created = await expectStatus('POST', base, 'admin', body, 201);
      const id = created[item].id;
      await expectStatus('GET', base, 'admin', undefined, 200);
      await expectStatus('GET', base + '/' + id, 'admin', undefined, 200);
      await expectStatus('PUT', base + '/' + id, 'admin', patch, 200);
      const before = (await db.doc(group + '/' + id).get()).data();
      for (const role of ['a', 'pa', 'da']) {
        await expectStatus('POST', base, role, body, 403);
        await expectStatus('PUT', base + '/' + id, role, patch, 403);
        await expectStatus('DELETE', base, role, { [field]: id }, 403);
      }
      assert.deepEqual((await db.doc(group + '/' + id).get()).data(), before);
      await expectStatus('DELETE', base, 'admin', { [field]: id }, 200);
      if (group !== 'students') {
        const second = await expectStatus('POST', base, 'admin', body, 201);
        await expectStatus('DELETE', base + '/' + second[item].id, 'admin', undefined, 200);
      }
    }
  });
  test('student, parent and driver ownership and response projections', async () => {
    for (const who of ['a', 'pa', 'da']) {
      const body = await expectStatus('GET', '/api/students/sa', who, undefined, 200);
      assert.equal(body.student.userId, undefined);
      await expectStatus('GET', '/api/students/sb', who, undefined, 404);
      const transport = await expectStatus('GET', '/api/buses/ba', who, undefined, 200);
      assert.equal(transport.bus.studentIds, undefined);
      await expectStatus('GET', '/api/buses/bb', who, undefined, 404);
      await expectStatus('GET', '/api/routes/ra', who, undefined, 200);
      await expectStatus('GET', '/api/routes/rb', who, undefined, 404);
    }
    await expectStatus('GET', '/api/students', 'a', undefined, 403);
    await expectStatus('GET', '/api/students', 'pa', undefined, 403);
    const originalStudent = (await db.doc('students/sa').get()).data();
    const originalParent = (await db.doc('parents/pa').get()).data();
    await expectStatus('PUT', '/api/students/sa', 'a', { busId: 'bb' }, 403);
    await expectStatus('PUT', '/api/students/sa', 'pa', { studentIds: ['sb'] }, 403);
    assert.deepEqual((await db.doc('students/sa').get()).data(), originalStudent);
    assert.deepEqual((await db.doc('parents/pa').get()).data(), originalParent);
    const roster = await expectStatus('GET', '/api/students', 'da', undefined, 200);
    assert.deepEqual(roster.students.map((student) => student.id), ['sa']);
    const own = await expectStatus('GET', '/api/drivers/me', 'da', undefined, 200);
    assert.equal(own.driver.id, 'driver-a');
    await expectStatus('GET', '/api/drivers/driver-b', 'da', undefined, 403);
  });
  test('assignment transactions preserve both sides and reject partial writes', async () => {
    const path = '/api/assignments/bus';
    const original = (await db.doc('buses/free').get()).data();
    await expectStatus('POST', path, 'da', { busId: 'free', driverId: 'free' }, 403);
    await expectStatus('POST', path, 'admin', { busId: 'free', driverId: 'free', routeId: 'missing' }, 404);
    assert.deepEqual((await db.doc('buses/free').get()).data(), original);
    assert.equal((await db.doc('drivers/free').get()).get('busId'), undefined);
    await expectStatus('POST', path, 'admin', { busId: 'free', driverId: 'free', routeId: 'free' }, 200);
    assert.equal((await db.doc('drivers/free').get()).get('busId'), 'free');
    assert.equal((await db.doc('routes/free').get()).get('busId'), 'free');
    await expectStatus('POST', path, 'admin', { busId: 'ba', driverId: 'free' }, 409);
    await expectStatus('DELETE', path, 'admin', { busId: 'free', driverId: 'free', routeId: 'free' }, 200);
    await expectStatus('POST', '/api/assignments/driver', 'admin', { busId: 'free', driverId: 'free' }, 200);
    await expectStatus('DELETE', '/api/assignments/driver', 'admin', { busId: 'free' }, 200);
    assert.equal((await db.doc('buses/free').get()).get('driverId'), null);
  });
  test('pickup stop is admin-only, scoped to reciprocal route, cleared by move or route unlink',async()=>{
    await expectStatus('PUT','/api/students/sa','a',{pickupStopId:'synthetic-stop',pickupRouteId:'ra'},403);
    await expectStatus('PUT','/api/students/sa','admin',{pickupStopId:'missing',pickupRouteId:'ra'},409);
    await expectStatus('PUT','/api/students/sa','admin',{pickupStopId:'synthetic-stop',pickupRouteId:'rb'},409);
    await expectStatus('PUT','/api/students/sa','admin',{pickupStopId:'synthetic-stop',pickupRouteId:'ra'},200);
    assert.equal((await db.doc('students/sa').get()).get('pickupStopId'),'synthetic-stop');
    assert.equal((await expectStatus('GET','/api/eta','a',undefined,200)).pickupStopId,'synthetic-stop');
    assert.equal((await expectStatus('GET','/api/eta','pa',undefined,200)).pickupStopId,'synthetic-stop');
    assert.equal((await expectStatus('GET','/api/eta','da',undefined,200)).pickupStopId,null);
    await expectStatus('PUT','/api/students/sa','admin',{busId:'free'},200);
    assert.equal((await db.doc('students/sa').get()).get('pickupStopId'),null);
    await expectStatus('PUT','/api/students/sa','admin',{busId:'ba',pickupStopId:'synthetic-stop',pickupRouteId:'ra'},200);
    await expectStatus('DELETE','/api/assignments/bus','admin',{busId:'ba',routeId:'ra'},200);
    assert.equal((await db.doc('students/sa').get()).get('pickupStopId'),null);
    await expectStatus('POST','/api/assignments/bus','admin',{busId:'ba',routeId:'ra'},200);
    await expectStatus('PUT','/api/students/sa','admin',{pickupStopId:'synthetic-stop',pickupRouteId:'ra'},200);
    await expectStatus('POST','/api/admin/operations','admin',{action:'save_route',id:'ra',name:'A',color:'#059669',stops:[{id:'new-stop',name:'New stop',lat:15.37,lng:75.13}]},200);
    assert.equal((await db.doc('students/sa').get()).get('pickupStopId'),null);
    await expectStatus('POST','/api/admin/operations','admin',{action:'save_route',id:'ra',name:'A',color:'#059669',stops:[{id:'synthetic-stop',name:'Synthetic stop',lat:15.36,lng:75.12,scheduledTime:'08:00'}]},200);
  });
  test('driver duty changes are own-assigned-bus scoped and never manufacture an active trip',async()=>{
    const path='/api/driver/operations';
    await expectStatus('PUT',path,'a',{status:'idle'},403);
    await expectStatus('PUT',path,'admin',{availability:'available'},403);
    await expectStatus('PUT',path,'da',{status:'driving'},409);
    await expectStatus('PUT',path,'da',{status:'idle',driverId:'driver-b'},400);
    await expectStatus('PUT',path,'da',{status:'break',availability:'available'},400);
    let state=await expectStatus('PUT',path,'da',{status:'break'},200);
    assert.equal(state.duty.status,'break');assert.equal(state.duty.availability,'unavailable');
    await expectStatus('PUT',path,'da',{availability:'available'},409);
    state=await expectStatus('PUT',path,'da',{status:'idle'},200);assert.equal(state.duty.status,'idle');
    state=await expectStatus('PUT',path,'da',{availability:'available'},200);assert.equal(state.duty.availability,'available');
    assert.equal((await expectStatus('GET',path,'da',undefined,200)).duty.availability,'available');
    assert.equal((await db.doc('drivers/driver-b').get()).get('dutyStatus'),undefined);
    assert.equal((await db.collection('trips').where('driverId','==',ids.da).where('status','==','active').get()).empty,true);
  });
  test('campus weather is admin-only and isolated mode does not query any external provider',async()=>{
    await expectStatus('GET','/api/admin/weather','a',undefined,403);
    await expectStatus('GET','/api/admin/weather','da',undefined,403);
    await expectStatus('GET','/api/admin/weather?lat=1','admin',undefined,400);
    await expectStatus('GET','/api/admin/weather','admin',undefined,503);
  });
  let ownTrip;
  test('trip ownership and concurrent duplicate active trips', async () => {
    const body = { busId: 'ba', routeId: 'ra', driverId: ids.da, status: 'active' };
    await expectStatus('POST', '/api/trips', 'da', { ...body, driverId: ids.db }, 403);
    await expectStatus('POST', '/api/trips', 'da', { ...body, routeId: 'rb' }, 403);
    await expectStatus('PUT', '/api/trips/tb', 'da', { status: 'completed' }, 403);
    assert.equal((await db.doc('trips/tb').get()).get('status'), 'active');
    const results = await Promise.all([request('POST', '/api/trips', 'da', body), request('POST', '/api/trips', 'da', body)]);
    assert.deepEqual(results.map((item) => item.status).sort(), [201, 409]);
    ownTrip = (await results.find((item) => item.status === 201).json()).trip.id;
    const driverDuty=await expectStatus('PUT','/api/driver/operations','da',{status:'driving'},200);
    assert.equal(driverDuty.duty.status,'driving');assert.equal(driverDuty.duty.tripId,ownTrip);assert.equal(driverDuty.duty.availability,'unavailable');
    await expectStatus('PUT','/api/driver/operations','da',{availability:'available'},409);
    await expectStatus('PUT','/api/driver/operations','da',{status:'break'},200);
    assert.equal((await db.doc('trips/'+ownTrip).get()).get('status'),'active');
    await expectStatus('PUT','/api/driver/operations','da',{status:'driving'},200);
    await expectStatus('PUT','/api/students/sa','admin',{pickupStopId:'synthetic-stop',pickupRouteId:'ra'},409);
    const allowed = await expectStatus('GET', '/api/trips', 'da', undefined, 200);
    assert.deepEqual(allowed.trips.map((trip) => trip.id), [ownTrip]);
    await expectStatus('GET', '/api/trips/' + ownTrip, 'da', undefined, 200);
    await expectStatus('GET', '/api/trips/tb', 'da', undefined, 403);
    await expectStatus('PUT', '/api/trips', 'admin', { tripId: ownTrip, status: 'scheduled' }, 409);
    await expectStatus('PUT', '/api/trips', 'admin', { tripId: ownTrip, studentCount: 1 }, 200);
    await expectStatus('DELETE', '/api/trips/deletable', 'admin', undefined, 200);
  });
  test('attendance scans are scoped, validated and atomic', async () => {
    const path = '/api/attendance';
    const body = { studentId: 'sa', status: 'picked_up', method: 'manual', scanId: 'synthetic' };
    const before = await db.collection('attendance').get();
    await expectStatus('POST', path, 'da', { ...body, studentId: 'sb' }, 403);
    await expectStatus('POST', path, 'da', { ...body, method: 'fake' }, 400);
    await expectStatus('POST', path, 'da', { ...body, status: 'fake' }, 400);
    await expectStatus('POST', path, 'da', { ...body, tripId: 'tb' }, 409);
    await expectStatus('POST', path, 'da', { ...body, driverId: ids.db, timestamp: 0 }, 400);
    await expectStatus('POST', path, 'da', { ...body, stopId: 'invalid-stop' }, 400);
    await expectStatus('POST', path, 'da', { ...body, stopId: 'synthetic-stop', stopName: 'Wrong name' }, 400);
    await expectStatus('POST', path, 'da', { ...body, status: 'dropped_off' }, 409);

    await expectStatus('GET', path, 'a', undefined, 403);
    assert.equal((await db.collection('attendance').get()).size, before.size);
    const results = await Promise.all([request('POST', path, 'da', body), request('POST', path, 'da', body)]);
    assert.deepEqual(results.map((response) => response.status).sort(), [201, 409]);
    await expectStatus('POST', path, 'da', body, 409);
    await expectStatus('POST', path, 'da', { ...body, scanId: 'a-different-scan-id' }, 409);
    const response = await expectStatus('GET', path, 'da', undefined, 200);
    assert.equal(response.attendance.length, 1);
    assert.equal(response.attendance[0].tripId, ownTrip);
    assert.equal(response.attendance[0].driverId, ids.da);
    assert.equal((await db.collection('attendance').get()).size, before.size + 1);
    await expectStatus('PUT', '/api/trips/' + ownTrip, 'da', { status: 'completed', endTime: 1 }, 200);
    assert.ok((await db.doc('trips/' + ownTrip).get()).get('endTime') > 1);
  });
  test('live GPS accepts only valid fixes from the assigned driver and scopes student reads', async () => {
    const path = '/api/gps';
    const { trip } = await expectStatus('POST', '/api/trips', 'da',
      { busId: 'ba', routeId: 'ra', driverId: ids.da, status: 'active' }, 201);
    const fix = { tripId: trip.id, lat: 12.34567, lng: 76.54321, accuracy: 8, capturedAt: Date.now() };
    await expectStatus('GET', path + '?tripId=' + trip.id, 'db', undefined, 403);
    await expectStatus('POST', path, 'db', fix, 403);
    await expectStatus('POST', path, 'a', fix, 403);
    await expectStatus('GET', path + '?fleet=1', 'pa', undefined, 403);
    await expectStatus('POST', path, 'admin', fix, 403);
    for (const patch of [{ lat: 91 }, { lng: '12' }, { accuracy: -1 }, { capturedAt: 1.5 }, { busId: 'bb' }]) {
      await expectStatus('POST', path, 'da', { ...fix, ...patch }, 400);
    }
    for (const [capturedAt,code] of [[Date.now()-60_000,'GPS_STALE_FIX'],[Date.now()+60_000,'GPS_FUTURE_FIX'],[trip.startTime-1,'GPS_PRE_TRIP_FIX']]) {
      const error=await expectStatus('POST',path,'da',{...fix,capturedAt},422);
      assert.equal(error.code,code);
    }
    const ref = db.doc('gpsLocations/latest-ba');
    assert.equal((await ref.get()).exists, false);
    const diagnostic=await expectStatus('GET',path+'?tripId='+trip.id,'da',undefined,200);
    assert.equal(diagnostic.active,true);assert.equal(diagnostic.tripStartedAt,trip.startTime);assert.ok(Math.abs(diagnostic.serverNow-Date.now())<5000);
    const unauthorizedDiagnostic=await expectStatus('GET',path+'?tripId='+trip.id,'db',undefined,403);
    assert.equal(unauthorizedDiagnostic.serverNow,undefined);assert.equal(unauthorizedDiagnostic.tripStartedAt,undefined);
    await expectStatus('POST', path, 'da', fix, 200);
    const saved = (await ref.get()).data();
    assert.equal(saved.busId, 'ba');
    assert.equal(saved.tripId, trip.id);
    assert.equal(saved.source, 'driver-browser');
    assert.equal(saved.lat, fix.lat);
    assert.equal(saved.capturedAt, fix.capturedAt);
    const result = await expectStatus('GET', path + '?busId=bb', 'a', undefined, 200);
    assert.ok(result.location.validForMs > 0 && result.location.validForMs <= 20_000);
    delete result.location.validForMs;
    assert.deepEqual(result, { busId: 'ba', location: {
      lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, capturedAt: fix.capturedAt, receivedAt: saved.timestamp,
    } });
    const student = db.doc('students/sa');
    const bus = db.doc('buses/ba');
    try {
      await student.update({ busId: 'bb' });
      assert.deepEqual(await expectStatus('GET', path, 'a', undefined, 200), { busId: 'bb', location: null });
      await student.update({ busId: 'ba' });
      await bus.update({ driverId: null });
      await expectStatus('POST', path, 'da', fix, 403);
      assert.deepEqual(await expectStatus('GET', path, 'a', undefined, 200), { busId: 'ba', location: null });
    } finally {
      await student.update({ busId: 'ba' });
      await bus.update({ driverId: 'driver-a' });
    }
    await expectStatus('POST', path, 'da', fix, 422);
    assert.deepEqual((await ref.get()).data(), saved);
    const now=Date.now();
    await ref.update({lat:fix.lat+0.0004,capturedAt:now,timestamp:now,previousFix:{lat:fix.lat,lng:fix.lng,accuracy:3,capturedAt:now-5000,timestamp:now-5000}});
    const actual=await expectStatus('GET','/api/eta','da',undefined,200);
    assert.equal(actual.location.lat,fix.lat+0.0004);
    assert.equal(actual.location.headingDeg,0);
    const studentHeading=await expectStatus('GET','/api/eta','a',undefined,200);
    const parentHeading=await expectStatus('GET','/api/eta','pa',undefined,200);
    assert.equal(studentHeading.location.headingDeg,0);assert.equal(parentHeading.location.headingDeg,0);
    await ref.update({ capturedAt: Date.now() - 30_000, timestamp: Date.now() - 30_000 });
    assert.deepEqual(await expectStatus('GET', path, 'a', undefined, 200),
      { busId: 'ba', location: null, stale: true });
    await ref.set(saved);
    await expectStatus('PUT', '/api/trips/' + trip.id, 'da', { status: 'completed' }, 200);
    await expectStatus('POST', path, 'da', fix, 409);
    assert.deepEqual(await expectStatus('GET', path, 'a', undefined, 200), { busId: 'ba', location: null });
  });
  test('Parent GPS is scoped to current linked students and bus assignments', async () => {
    const url = '/api/gps';
    const parentRef = db.doc('parents/pa');
    const studentRef = db.doc('students/sa');
    const { trip } = await expectStatus('POST', '/api/trips', 'da',
      { busId: 'ba', routeId: 'ra', driverId: ids.da, status: 'active' }, 201);
    const fix = { tripId: trip.id, lat: 1.23, lng: 2.34, accuracy: 5, capturedAt: Date.now() };
    try {
      await expectStatus('POST', url, 'da', fix, 200);
      await expectStatus('POST', url, 'da', { ...fix, capturedAt: fix.capturedAt + 1 }, 429);
      const response = await request('GET', url + '?studentId=sa', 'pa');
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      const data = await response.json();
      assert.deepEqual(data.students, [{ id: 'sa', name: 'A' }]);
      assert.equal(data.bus.busId, 'ba');
      assert.equal(data.bus.location.lat, fix.lat);
      await expectStatus('GET', url + '?studentId=sb', 'pa', undefined, 403);
      await expectStatus('GET', url + '?studentId=sa&busId=bb', 'pa', undefined, 400);
      await expectStatus('GET', url + '?studentId=sa&studentId=sb', 'pa', undefined, 400);
      await expectStatus('GET', url + '?studentId=sa', 'pb', undefined, 403);
      await parentRef.update({ studentIds: ['sa', 'sb'] });
      const second = await expectStatus('GET', url + '?studentId=sb', 'pa', undefined, 200);
      assert.deepEqual(second.students.map(student => student.id), ['sa', 'sb']);
      assert.equal(second.bus.busId, 'bb');
      assert.equal(second.bus.location, null);
      await expectStatus('GET', url + '?studentId=other', 'pa', undefined, 403);
      await studentRef.update({ busId: null });
      assert.equal((await expectStatus('GET', url + '?studentId=sa', 'pa', undefined, 200)).bus.busId, null);
      await parentRef.update({ studentIds: ['sb'] });
      await expectStatus('GET', url + '?studentId=sa', 'pa', undefined, 403);
      await parentRef.update({ userId: ids.pb });
      const unlinked = await expectStatus('GET', url, 'pa', undefined, 200);
      assert.deepEqual(unlinked.students, []);
      assert.equal(unlinked.bus.location, null);
    } finally {
      await studentRef.update({ busId: 'ba' });
      await parentRef.update({ userId: ids.pa, studentIds: ['sa'] });
      await expectStatus('PUT', '/api/trips/' + trip.id, 'da', { status: 'completed' }, 200);
    }
  });

  test('Administrator GPS fleet is paged, minimized, and distinguishes availability', async () => {
    const url = '/api/gps?fleet=1';
    for (const actor of ['a', 'da', 'pa']) await expectStatus('GET', url, actor, undefined, 403);
    await expectStatus('GET', url, null, undefined, 401);
    const { trip } = await expectStatus('POST', '/api/trips', 'da',
      { busId: 'ba', routeId: 'ra', driverId: ids.da, status: 'active' }, 201);
    const latest = db.doc('gpsLocations/latest-bb');
    const pageDocs = Array.from({ length: 21 }, (_, i) => db.doc('buses/zz-gps-' + i.toString().padStart(2, '0')));
    try {
      const fleet = () => expectStatus('GET', url, 'admin', undefined, 200);
      let current = await fleet();
      assert.equal(current.buses.find(bus => bus.busId === 'bb').location, null);
      assert.equal(current.buses.find(bus => bus.busId === 'bb').active, true);
      const capturedAt = Date.now();
      await expectStatus('POST', '/api/gps', 'da', { tripId: trip.id, lat: 3, lng: 4, accuracy: 6, capturedAt }, 200);
      await expectStatus('POST', '/api/gps', 'db', { tripId: 'tb', lat: 5, lng: 6, accuracy: 7, capturedAt }, 200);
      current = await fleet();
      assert.equal(current.buses.find(bus => bus.busId === 'ba').location.lat, 3);
      const other = current.buses.find(bus => bus.busId === 'bb');
      assert.equal(other.location.lat, 5);
      assert.deepEqual(Object.keys(other).sort(), ['active', 'busId', 'busNumber', 'location']);
      await latest.update({ capturedAt: Date.now() - 30_000, timestamp: Date.now() - 30_000 });
      current = await fleet();
      assert.equal(current.buses.find(bus => bus.busId === 'bb').stale, true);
      assert.equal(current.buses.find(bus => bus.busId === 'bb').location, null);
      assert.equal(current.buses.find(bus => bus.busId === 'free').active, false);
      const batch = db.batch();
      for (const ref of pageDocs) batch.set(ref, { number: 'Synthetic page bus' });
      await batch.commit();
      const first = await fleet();
      assert.equal(first.buses.length, 20);
      const second = await expectStatus('GET', url + '&after=' + first.nextCursor, 'admin', undefined, 200);
      assert.ok(second.buses.length > 0);
      assert.ok(second.buses.every(bus => !first.buses.some(previous => previous.busId === bus.busId)));
      assert.equal(second.nextCursor, null);
    } finally {
      const batch = db.batch();
      for (const ref of [...pageDocs, latest]) batch.delete(ref);
      await batch.commit();
      await expectStatus('PUT', '/api/trips/' + trip.id, 'da', { status: 'completed' }, 200);
    }
  });
  test('legacy QR and RFID scanners use the authenticated attendance API', async () => {
    await expectStatus('POST', '/api/trips', 'da',
      { busId: 'ba', routeId: 'ra', driverId: ids.da, status: 'active' }, 201);
    await db.doc('students/scanner').set({ busId: 'ba', name: 'Synthetic scanner student', rollNo: 'SCAN' });
    const Module = require('node:module');
    const resolve = Module._resolveFilename;
    const originalFetch = globalThis.fetch;
    const source = join(__dirname, '../..');
    let scanner;
    try {
      Module._resolveFilename = function (name, ...rest) {
        return resolve.call(this, name.startsWith('@/') ? join(source, name.slice(2)) : name, ...rest);
      };
      scanner = require('../../features/attendance/services/AttendanceService.ts').attendanceService;
    } finally {
      Module._resolveFilename = resolve;
    }
    const client = require('../../lib/firebase.ts');
    const { signInWithEmailAndPassword, signOut } = require('firebase/auth');
    await signInWithEmailAndPassword(client.auth, accounts.da.email, accounts.da.password);
    try {
      globalThis.fetch = (input, options) => originalFetch(
        typeof input === 'string' && input.startsWith('/api/') ? origin + input : input, options);
      const qr = await scanner.processQRScan('ATTENDANCE:sa:synthetic-stop');
      assert.equal(qr.success, true);
      assert.equal((await scanner.processQRScan('ATTENDANCE:sa:synthetic-stop')).success, false);
      const rfid = await scanner.processRFIDScan('RFID:SCAN');
      assert.equal(rfid.success, true);
      assert.equal((await scanner.processRFIDScan('RFID:UNKNOWN')).success, false);
      assert.equal((await db.doc('attendance/' + qr.recordId).get()).get('scannedBy'), 'qr');
      assert.equal((await db.doc('attendance/' + qr.recordId).get()).get('stopName'), 'Synthetic stop');
      assert.equal((await db.doc('attendance/' + rfid.recordId).get()).get('studentId'), 'scanner');
    } finally {
      globalThis.fetch = originalFetch;
      await signOut(client.auth);
      await require('firebase/app').deleteApp(client.default);
    }
  });
  test('portal session cookies cannot authorize API mutations and protected responses forbid caching', async () => {
    const cross = await request('POST', '/api/auth/verify', null, { token: accounts.a.token },
      { headers: { 'sec-fetch-site': 'cross-site' } });
    assert.equal(cross.status, 200);
    assert.equal(cross.headers.has('set-cookie'), false);
    const same = await request('POST', '/api/auth/verify', null, { token: accounts.a.token },
      { headers: { 'sec-fetch-site': 'same-origin' } });
    const cookie = same.headers.get('set-cookie') || '';
    assert.ok(cookie.includes('HttpOnly') && cookie.includes('SameSite=strict'));
    const maxAge = Number(/Max-Age=(\d+)/.exec(cookie)?.[1]);
    const verification = await same.json();
    assert.ok(maxAge > 0 && Math.abs(maxAge + Math.floor(Date.now() / 1000) - verification.exp) <= 2);
    const session = cookie.split(';')[0];
    const page = await request('GET', '/student', null, undefined, { headers: { Cookie: session } });
    assert.equal(page.status, 200);
    assert.ok(page.headers.get('cache-control')?.includes('no-store'));
    await page.body?.cancel();
    await expectStatus('POST', '/api/trips', null, {}, 401, { headers: { Cookie: session } });
    for (const account of ['revoked', 'disabled']) {
      const denied = await request('GET', '/student', null, undefined,
        { headers: { Cookie: 'campbus_portal_session=' + accounts[account].token } });
      assert.equal(denied.status, 307);
      assert.equal(new URL(denied.headers.get('location'), origin).pathname, '/login');
      await denied.body?.cancel();
    }
    const crossLogout = await request('POST', '/api/auth/logout', null, undefined,
      { headers: { 'sec-fetch-site': 'cross-site', Cookie: session } });
    assert.equal(crossLogout.headers.has('set-cookie'), false);
    const logout = await request('POST', '/api/auth/logout', 'a', undefined,
      { headers: { 'sec-fetch-site': 'same-origin', Cookie: session } });
    assert.ok(logout.headers.get('set-cookie')?.includes('Max-Age=0'));
  });
  test('malformed JSON, invalid IDs and protected fields fail safely', async () => {
    await expectStatus('POST', '/api/buses', 'admin', '{', 400);
    await expectStatus('DELETE', '/api/buses', 'admin', { busId: 'x/y' }, 400);
    await expectStatus('POST', '/api/buses', 'admin', { number: { bad: true }, capacity: 1 }, 400);
    const error = await expectStatus('PUT', '/api/trips', 'admin', { tripId: ownTrip, driverId: ids.db }, 400);
    assert.deepEqual(Object.keys(error), ['error']);
    assert.equal((await db.doc('trips/' + ownTrip).get()).get('driverId'), ids.da);
  });
}

if (smoke) {
  for (const who of ['admin', 'a', 'pa', 'da']) {
    test('browser sign-in and portal isolation for ' + roles[who], async () => {
      const { chromium } = require('@playwright/test');
      const browser = await chromium.launch({ executablePath: process.env.CAMPBUS_BROWSER_PATH });
      try {
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.route('**/*', (route) => {
          const url = new URL(route.request().url());
          return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
        });
        const clientErrors = [];
        page.on('pageerror', (error) => clientErrors.push(error.name));
        const role = roles[who];
        const unauthenticated = await request('GET', '/' + role);
        assert.equal(unauthenticated.status, 307);
        assert.equal(new URL(unauthenticated.headers.get('location'), origin).pathname, '/login');
        await page.goto(origin + '/login');
        const picker = page.getByRole('button', { name: new RegExp('enter as ' + role, 'i') });
        const email = page.locator('input[type=text]');
        for (let attempt = 0; attempt < 10 && !(await email.isVisible()); attempt++) {
          await picker.click({ timeout: 4000 });
          await email.waitFor({ state: 'visible', timeout: 1000 }).catch(() => {});
        }
        assert.ok(await email.isVisible(), 'Login form did not hydrate. Browser errors: ' + clientErrors.join(', '));
        await email.fill(accounts[who].email, { timeout: 5000 });
        await page.locator('input[type=password]').fill(accounts[who].password);
        const journeyResponse = page.waitForResponse((response) =>
          new URL(response.url()).pathname === '/api/journey' && response.status() === 200);
        await page.getByRole('button', { name: /sign in as/i }).click();
        await page.waitForURL(origin + '/' + role, { timeout: 30000, waitUntil: 'commit' });
        const response = await journeyResponse;
        assert.ok((await response.request().allHeaders()).authorization?.startsWith('Bearer '));
        await page.goto(origin + '/' + (role === 'admin' ? 'driver' : 'admin'));
        await page.waitForURL(origin + '/' + role);
        const logout = page.getByRole('button', { name: 'Sign out' });
        await logout.first().click();
        await page.waitForURL('**/login', { waitUntil: 'commit' });
        await page.goto(origin + '/' + role);
        await page.waitForURL('**/login', { waitUntil: 'commit' });
      } finally {
        await browser.close();
      }
    });
  }
}
