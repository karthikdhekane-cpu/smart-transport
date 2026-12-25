import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore, verifyIdToken } from '@/lib/firebase-admin';
import type { UserRole } from '@/features/backend/types';

export const USER_ROLES = ['admin', 'driver', 'parent', 'student'] as const;

export function apiError(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

const invalidTokenCodes = new Set([
  'auth/argument-error', 'auth/invalid-argument', 'auth/invalid-id-token',
  'auth/id-token-expired', 'auth/id-token-revoked', 'auth/user-disabled', 'auth/user-not-found',
]);

export async function authorizeToken(token: unknown, allowedRoles: readonly UserRole[]) {
  if (typeof token !== 'string' || token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]*$/.test(token)) {
    return { ok: false as const, response: apiError(401, 'Missing or invalid authentication') };
  }

  try {
    const decoded = await verifyIdToken(token, true);
    const snapshot = await adminFirestore.collection('users').doc(decoded.uid).get();
    const profile = snapshot.data();
    const role = profile?.role as UserRole;
    // The profile is authoritative. A present custom claim must agree.
    if (!profile || !USER_ROLES.includes(role) || !allowedRoles.includes(role) ||
      (decoded.role !== undefined && decoded.role !== role) ||
      profile.disabled === true || profile.status === 'disabled') {
      return { ok: false as const, response: apiError(403, 'Forbidden') };
    }

    return { ok: true as const, user: {
      uid: decoded.uid, email: decoded.email, role, exp: decoded.exp, profile,
    } };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    const response = code && invalidTokenCodes.has(code)
      ? apiError(401, 'Invalid or expired token')
      : apiError(503, 'Authentication service unavailable');
    return { ok: false as const, response };
  }
}

export function authorizeRequest(request: NextRequest, allowedRoles: readonly UserRole[]) {
  const header = request.headers.get('authorization');
  return authorizeToken(header?.match(/^Bearer ([^\s,]+)$/i)?.[1], allowedRoles);
}

export class ApiRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function apiFailure(error: unknown) {
  return error instanceof ApiRequestError
    ? apiError(error.status, error.message)
    : apiError(503, 'Required backend service unavailable');
}

export function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function requireId(value: unknown): string {
  if (!validId(value)) throw new ApiRequestError(400, 'Invalid resource identifier');
  return value;
}

export async function readApiBody(request: NextRequest, fields: readonly string[]) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiRequestError(400, 'Expected a JSON object');
  }
  for (const key of Object.keys(body)) {
    if (!fields.includes(key)) throw new ApiRequestError(400, 'Unexpected request field');
  }
  return Object.fromEntries(Object.entries(body));
}

export async function assignedBusIds(user: { uid: string; role: UserRole; profile: FirebaseFirestore.DocumentData }) {
  if (user.role === 'driver') {
    const driver = await adminFirestore.collection('drivers').where('userId', '==', user.uid).limit(2).get();
    if (driver.size !== 1) return [];
    const busId = driver.docs[0].get('busId');
    if (!validId(busId)) return [];
    const bus = await adminFirestore.collection('buses').doc(busId).get();
    return bus.get('driverId') === driver.docs[0].id ? [busId] : [];
  }
  if (user.role === 'student') {
    const students = await adminFirestore.collection('students').where('userId', '==', user.uid).limit(2).get();
    const busId = students.size === 1 ? students.docs[0].get('busId') : null;
    return validId(busId) ? [busId] : [];
  }
  if (user.role === 'parent') {
    const students = await linkedStudentIds(user);
    const records = await Promise.all(students.map((id) => adminFirestore.collection('students').doc(id).get()));
    return records.map((record) => record.get('busId')).filter(validId);
  }
  return [];
}

export async function linkedStudentIds(user: { uid: string; profile: FirebaseFirestore.DocumentData }) {
  const id = user.profile.parentId ?? user.uid;
  if (!validId(id)) return [];
  const parent = await adminFirestore.collection('parents').doc(id).get();
  const ids: unknown = parent.get('studentIds');
  return parent.get('userId') === user.uid && Array.isArray(ids) ? ids.filter(validId) : [];
}

export function setPortalToken(request: NextRequest, response: NextResponse, token = '', maxAge = 0) {
  if (request.headers.get('sec-fetch-site') === 'same-origin') {
    response.cookies.set('auth_token', token, {
      httpOnly: true, sameSite: 'strict', path: '/', maxAge,
      secure: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE !== 'true',
    });
  }
  return response;
}
