#!/usr/bin/env tsx
/**
 * Test User Provisioning Script
 *
 * Creates development-only test accounts with proper custom claims
 * for role-based access testing.
 *
 * Usage: tsx scripts/setup-test-users.ts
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
  additionalData?: Record<string, any>;
}

const testUsers: TestUser[] = [
  {
    email: 'student.test@example.test',
    password: 'StudentPass123!',
    role: 'student',
    name: 'Student Test',
    additionalData: {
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
      driverId: 'D001',
      busId: 'BUS-01',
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
      parentId: 'P001',
      childName: 'Child Test',
      childRollNo: 'DEMO-ROLL-01',
    },
  },
];

async function createTestUser(user: TestUser): Promise<void> {
  console.log(`Creating user: ${user.email} (${user.role})`);

  try {
    // Create Firebase user
    const userRecord = await auth.createUser({
      email: user.email,
      password: user.password,
      displayName: user.name,
    });

    console.log(`  ✓ Firebase user created: ${userRecord.uid}`);

    // Set custom claims for role
    await auth.setCustomUserClaims(userRecord.uid, {
      role: user.role,
    });

    console.log(`  ✓ Custom claims set: role=${user.role}`);

    // Create user profile in Firestore
    const profileData = {
      uid: userRecord.uid,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      ...user.additionalData,
    };

    await db.collection('users').doc(userRecord.uid).set(profileData);

    console.log(`  ✓ User profile created in Firestore`);
    console.log('');

  } catch (error: any) {
    if (error.code === 'auth/email-already-exists') {
      console.log(`  ⚠ User already exists, updating custom claims...`);

      // Find the user by email
      const userRecord = await auth.getUserByEmail(user.email);

      // Update custom claims
      await auth.setCustomUserClaims(userRecord.uid, {
        role: user.role,
      });

      console.log(`  ✓ Custom claims updated: role=${user.role}`);
      console.log('');
    } else {
      throw error;
    }
  }
}

async function main(): Promise<void> {
  for (const user of testUsers) {
    await createTestUser(user);
  }

  // Cleanup
  await deleteApp(auth.app);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
