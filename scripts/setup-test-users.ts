#!/usr/bin/env tsx
/**
 * Test User Provisioning Script
 *
 * Creates development-only test accounts with proper custom claims
 * for role-based access testing.
 *
 * Usage: npm run demo:start
 *
 * This script provisions synthetic users in the demo emulators.
 */

import { deleteApp } from 'firebase-admin/app';
import { FieldValue } from 'firebase-admin/firestore';
import { firebaseEnvironment } from '../lib/firebase-environment';

if (!firebaseEnvironment(process.env).emulator) {
  throw new Error('Test user provisioning requires Firebase emulator mode');
}

const { adminFirestore: db, adminAuth: auth } =
  require('../lib/firebase-admin') as typeof import('../lib/firebase-admin');

// Test user data
interface TestUser {
  email: string;
  password: string;
  role: 'student' | 'driver' | 'admin' | 'parent';
  name: string;
  additionalData?: Record<string, string>;
}

const testUsers: TestUser[] = [
  {
    email: 'student.test@example.test',
    password: 'StudentPass123!',
    role: 'student',
    name: 'Student Test',
    additionalData: {
      studentId: 'manual-student',
      rollNo: 'DEMO-ROLL-01',
      class: 'Computer Science',
    },
  },
  {
    email: 'driver.test@example.test',
    password: 'DriverPass123!',
    role: 'driver',
    name: 'Driver Test',
    additionalData: {
      driverId: 'manual-driver',
      busId: 'manual-bus',
    },
  },
  {
    email: 'admin.test@example.test',
    password: 'AdminPass123!',
    role: 'admin',
    name: 'Admin Test',
    additionalData: {
      adminId: 'ADM001',
    },
  },
  {
    email: 'parent.test@example.test',
    password: 'ParentPass123!',
    role: 'parent',
    name: 'Parent Test',
    additionalData: {
      parentId: 'manual-parent',
      childName: 'Child Test',
      childRollNo: 'DEMO-ROLL-01',
    },
  },
];

async function provisionTestUser(user: TestUser) {
  const settings = { password: user.password, displayName: user.name, disabled: false };
  let record;
  try {
    record = await auth.getUserByEmail(user.email);
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
  }
  record = record ? await auth.updateUser(record.uid, settings) :
    await auth.createUser({ email: user.email, ...settings });

  await auth.setCustomUserClaims(record.uid, { role: user.role });
  const profile = db.collection('users').doc(record.uid);
  const existing = await profile.get();
  await profile.set({
    uid: record.uid,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: existing.get('createdAt') ?? FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    ...user.additionalData,
  });
  console.log('Provisioned synthetic ' + user.role + ' account and profile');
  return record.uid;
}

async function main() {
  const ids = new Map<TestUser['role'], string>();
  try {
    for (const user of testUsers) ids.set(user.role, await provisionTestUser(user));
    const records = {
      'students/manual-student': {
        userId: ids.get('student'), name: 'Student Test', rollNo: 'DEMO-ROLL-01', busId: 'manual-bus',
      },
      'parents/manual-parent': { userId: ids.get('parent'), studentIds: ['manual-student'] },
      'drivers/manual-driver': { userId: ids.get('driver'), name: 'Driver Test', busId: 'manual-bus' },
      'buses/manual-bus': { number: 'Demo Manual Bus', driverId: 'manual-driver', routeId: 'manual-route', capacity: 24 },
      'routes/manual-route': { name: 'Demo Manual Route', busId: 'manual-bus', stops: [] },
    };
    const batch = db.batch();
    for (const [path, record] of Object.entries(records)) batch.set(db.doc(path), record, { merge: true });
    await batch.commit();
    const driverId = ids.get('driver');
    if (!driverId) throw new Error('Missing synthetic driver account');
    const trips = db.collection('trips');
    await db.runTransaction(async (transaction) => {
      const demoTrip = trips.doc('manual-trip');
      const active = trips.where('status', '==', 'active');
      const [existing, forBus, forDriver] = await Promise.all([
        transaction.get(demoTrip),
        transaction.get(active.where('busId', '==', 'manual-bus').limit(1)),
        transaction.get(active.where('driverId', '==', driverId).limit(1)),
      ]);
      if (existing.exists || !forBus.empty || !forDriver.empty) return;
      const now = Date.now();
      transaction.create(demoTrip, {
        id: demoTrip.id,
        busId: 'manual-bus',
        routeId: 'manual-route',
        driverId,
        status: 'active',
        studentCount: 1,
        startTime: now,
        createdAt: now,
        updatedAt: now,
      });
    });
    console.log('Provisioned synthetic assignments and checked the demonstration trip');
  } finally {
    await deleteApp(auth.app);
  }
}

main().catch((error: unknown) => {
  console.error('Demo user provisioning failed', (error as { code?: string }).code ?? 'unknown error');
  process.exitCode = 1;
});
