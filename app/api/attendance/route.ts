import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore } from '@/lib/firebase-admin';
import { ApiRequestError, apiFailure, authorizeRequest, readApiBody, requireId } from '@/lib/api-auth';
import { DriverRepository } from '@/features/backend/repositories/DriverRepository';

export const dynamic = 'force-dynamic';
const drivers = new DriverRepository();

async function driverContext(uid: string) {
  const driver = await drivers.getByUserId(uid);
  if (!driver?.busId) throw new ApiRequestError(403, 'No assigned bus');
  const bus = await adminFirestore.collection('buses').doc(driver.busId).get();
  if (bus.get('driverId') !== driver.id) throw new ApiRequestError(403, 'No assigned bus');
  return { driver, busId: bus.id };
}

async function requireTripRoute(trip: FirebaseFirestore.DocumentSnapshot, busId: string) {
  const routeId = requireId(trip.get('routeId'));
  const [bus, route] = await Promise.all([
    adminFirestore.collection('buses').doc(busId).get(),
    adminFirestore.collection('routes').doc(routeId).get(),
  ]);
  if (bus.get('routeId') !== routeId || route.get('busId') !== busId) {
    throw new ApiRequestError(403, 'Route assignment changed');
  }
}

function activeTrips(uid: string, busId: string) {
  return adminFirestore.collection('trips').where('driverId', '==', uid)
    .where('busId', '==', busId).where('status', '==', 'active').limit(2);
}

export async function GET(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['driver']);
  if (!authorization.ok) return authorization.response;
  try {
    const { driver, busId } = await driverContext(authorization.user.uid);
    const active = await activeTrips(authorization.user.uid, busId).get();
    if (active.empty) return NextResponse.json({ hasActiveTrip: false, attendance: [] });
    if (active.size !== 1) throw new ApiRequestError(409, 'Conflicting active trips');
    const trip = active.docs[0];
    await requireTripRoute(trip, busId);
    const attendance = await adminFirestore.collection('attendance')
      .where('tripId', '==', trip.id).where('busId', '==', busId)
      .where('driverId', '==', authorization.user.uid).get();
    return NextResponse.json({
      hasActiveTrip: true, busId, driver, trip: { ...trip.data(), id: trip.id },
      attendance: attendance.docs.map((record) => ({ ...record.data(), id: record.id })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['driver']);
  if (!authorization.ok) return authorization.response;
  try {
    const uid = authorization.user.uid;
    const body = await readApiBody(request, ['studentId', 'status', 'method', 'stopId', 'stopName', 'scanId', 'tripId']);
    const studentId = requireId(body.studentId);
    const scanId = requireId(body.scanId);
    const expectedTrip = body.tripId === undefined ? null : requireId(body.tripId);
    const { status, method, stopId, stopName } = body;
    if (!['picked_up', 'dropped_off'].includes(status) || !['qr', 'rfid', 'manual'].includes(method) ||
        (stopId !== undefined && stopId !== null && !/^[\w-]{1,128}$/.test(typeof stopId === 'string' ? stopId : '')) ||
        (stopName !== undefined && stopName !== null && (typeof stopName !== 'string' || stopName.length > 120))) {
      throw new ApiRequestError(400, 'Invalid attendance fields');
    }
    const { driver, busId } = await driverContext(uid);
    const collection = adminFirestore.collection('attendance');
    const result = await adminFirestore.runTransaction(async (transaction) => {
      const [driverRecord, bus, student, active, duplicate] = await Promise.all([
        transaction.get(adminFirestore.collection('drivers').doc(driver.id)),
        transaction.get(adminFirestore.collection('buses').doc(busId)),
        transaction.get(adminFirestore.collection('students').doc(studentId)),
        transaction.get(activeTrips(uid, busId)),
        transaction.get(collection.where('driverId', '==', uid).where('scanId', '==', scanId).limit(1)),
      ]);
      if (driverRecord.get('userId') !== uid || driverRecord.get('busId') !== busId ||
          bus.get('driverId') !== driver.id || student.get('busId') !== busId) {
        throw new ApiRequestError(403, 'Attendance assignment is not authorized');
      }
      if (active.size !== 1) throw new ApiRequestError(409, 'A single active trip is required');
      if (!duplicate.empty) throw new ApiRequestError(409, 'Attendance already recorded for this scan');
      const trip = active.docs[0];
      if (expectedTrip && trip.id !== expectedTrip) throw new ApiRequestError(409, 'The active trip changed; refresh attendance');
      const routeId = requireId(trip.get('routeId'));
      const id = createHash('sha256').update(JSON.stringify([trip.id, studentId, status])).digest('hex');
      const attendanceRef = collection.doc(id);
      const [route, existing, legacy] = await Promise.all([
        transaction.get(adminFirestore.collection('routes').doc(routeId)),
        transaction.get(attendanceRef),
        transaction.get(collection.where('tripId', '==', trip.id).where('studentId', '==', studentId).limit(3)),
      ]);
      const statuses = legacy.docs.map(doc => doc.get('status'));
      if (legacy.size > 2 || statuses.some(value => value !== 'picked_up' && value !== 'dropped_off')) {
        throw new ApiRequestError(409, 'Conflicting attendance records');
      }
      if (existing.exists || statuses.includes(status)) throw new ApiRequestError(409, 'Attendance already recorded for this trip event');
      if (status === 'dropped_off' && !statuses.includes('picked_up')) throw new ApiRequestError(409, 'Record pickup before drop-off');
      if (status === 'picked_up' && statuses.includes('dropped_off')) throw new ApiRequestError(409, 'Passenger already dropped off');
      if (bus.get('routeId') !== routeId || route.get('busId') !== busId) throw new ApiRequestError(403, 'Route assignment changed');
      let actualStop: { id:string; name:string } | null = null;
      if (stopId) {
        const stops: unknown = route.get('stops');
        const matches = Array.isArray(stops) ? stops.filter(stop => stop && stop.id === stopId && typeof stop.name === 'string' && stop.name.trim()) : [];
        if (matches.length !== 1 || (stopName && stopName.trim() !== matches[0].name.trim())) {
          throw new ApiRequestError(400, 'Stop must belong to the assigned route');
        }
        actualStop = { id:stopId, name:matches[0].name.trim() };
      } else if (stopName) {
        throw new ApiRequestError(400, 'A route stop ID is required when recording a stop name');
      }
      const timestamp = Date.now();
      const attendance = {
        id, studentId, busId, tripId: trip.id,
        studentName: typeof student.get('name') === 'string' ? student.get('name') : '',
        rollNo: typeof student.get('rollNo') === 'string' ? student.get('rollNo') : '', driverId: uid, routeId, status, scannedBy: method,
        scanId, timestamp, createdAt: timestamp, updatedAt: timestamp,
        ...(actualStop ? { stopId: actualStop.id, stopName:actualStop.name } : {}),
      };
      transaction.create(attendanceRef, attendance);
      return { attendance, trip: { ...trip.data(), id: trip.id } };
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return apiFailure(error);
  }
}
