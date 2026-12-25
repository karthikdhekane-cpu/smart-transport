import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { apiFailure, ApiRequestError, assignedBusIds, authorizeRequest, linkedStudentIds, requireId, validId } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';
import {configuredOrigin} from '@/lib/campus-route';
import {safeStops} from '@/lib/live-eta';
const buses = db.collection('buses');
const students = db.collection('students');
const trips = db.collection('trips');
const attendance = db.collection('attendance');
const label = (v: unknown) => typeof v === 'string' ? v : null;

async function journey(tx: FirebaseFirestore.Transaction, bus: FirebaseFirestore.DocumentSnapshot, subject?: string, roster = false, mapRoute = false) {
  if (!bus.exists) return null;
  const id = bus.id;
  const routeId = bus.get('routeId');
  const route = validId(routeId) ? await tx.get(db.collection('routes').doc(routeId)) : null;
  const assignedRoute = route?.exists && route.get('busId') === id ? route : null;
  const active = await tx.get(trips.where('busId', '==', id).where('status', '==', 'active').limit(2));
  if (active.size > 1) throw new ApiRequestError(409, 'Conflicting active trips');
  const trip = active.docs[0];
  const driverId = bus.get('driverId');
  const driver = validId(driverId) ? await tx.get(db.collection('drivers').doc(driverId)) : null;
  const assignedDriver = driver?.exists && driver.get('busId') === id && validId(driver.get('userId')) ? driver : null;
  if (trip) {
    if (!assignedRoute || trip.get('routeId') !== assignedRoute.id || !assignedDriver ||
        trip.get('driverId') !== assignedDriver.get('userId')) {
      throw new ApiRequestError(409, 'Trip assignment changed');
    }
  }
  const records = trip ? await tx.get(attendance.where('busId', '==', id).where('tripId', '==', trip.id).limit(501)) : null;
  if (records && records.size > 500) throw new ApiRequestError(409, 'Trip attendance exceeds supported capacity');
  const statuses = new Map<string, { status: 'picked_up' | 'dropped_off'; timestamp: number; name: string | null }>();
  for (const record of records?.docs ?? []) {
    const studentId = record.get('studentId'), status = record.get('status'), timestamp = record.get('timestamp');
    if (!validId(studentId) || !['picked_up', 'dropped_off'].includes(status) || !Number.isFinite(timestamp)) continue;
    const previous = statuses.get(studentId);
    if (!previous || timestamp > previous.timestamp || (timestamp === previous.timestamp && status === 'dropped_off')) {
      statuses.set(studentId, { status, timestamp, name: label(record.get('studentName')) });
    }
  }
  const capacity = bus.get('capacity');
  return {
    busId: id, busNumber: label(bus.get('number')) ?? id,
    routeName: label(assignedRoute?.get('name')), driverName: label(assignedDriver?.get('name')),
    active: !!trip, tripId: trip?.id ?? null,
    occupancy: trip ? Array.from(statuses.values()).filter(event => event.status === 'picked_up').length : null,
    capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null,
    personalStatus: subject && trip ? statuses.get(subject)?.status ?? 'waiting' : null,
    personalTime: subject && trip ? statuses.get(subject)?.timestamp ?? null : null,
    ...(mapRoute ? { mapRoute: assignedRoute ? {
      name:label(assignedRoute.get('name')),color:label(assignedRoute.get('color')),
      stops:safeStops(assignedRoute.get('stops')).map(({name,lat,lng})=>({name,lat,lng})),
    }:null }:{}),
    ...(roster ? { plannedDeparture:assignedRoute?configuredOrigin({name:label(assignedRoute.get('name'))??undefined,stops:safeStops(assignedRoute.get('stops'))})??null:null, attendance: Array.from(statuses.values()), assignedCount: (await tx.get(students.where('busId', '==', id).count())).data().count } : {}),
  };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student', 'driver', 'parent', 'admin']);
  if (!auth.ok) return auth.response;
  const { user } = auth;
  try {
    const params = request.nextUrl.searchParams;
    const allowed = user.role === 'admin' ? ['after'] : user.role === 'parent' ? ['studentId'] : [];
    if (Array.from(params.keys()).some(key => !allowed.includes(key))) throw new ApiRequestError(403, 'Query outside role scope');
    if (allowed.some(key => params.getAll(key).length > 1)) throw new ApiRequestError(400, 'Duplicate query parameter');
    const data = await db.runTransaction(async tx => {
      if (user.role === 'admin') {
        const cursor = params.has('after') ? requireId(params.get('after')) : null;
        const query = buses.orderBy('__name__').limit(11);
        const page = await tx.get(cursor ? query.startAfter(cursor) : query);
        const shown = page.docs.slice(0, 10);
        return { buses: await Promise.all(shown.map(bus => journey(tx, bus, undefined, true, true))),
          nextCursor: page.size > 10 ? shown.at(-1)!.id : null, students: [], studentId: null };
      }
      if (user.role === 'driver') {
        const [id] = await assignedBusIds(user, tx);
        const bus = id ? await journey(tx, await tx.get(buses.doc(id)), undefined, true) : null;
        return { buses: bus ? [bus] : [], nextCursor: null, students: [], studentId: null };
      }
      let records: FirebaseFirestore.DocumentSnapshot[];
      if (user.role === 'student') {
        const found = await tx.get(students.where('userId', '==', user.uid).limit(2));
        if (found.size !== 1) throw new ApiRequestError(403, 'Student profile is not uniquely linked');
        records = found.docs;
      } else {
        const ids = Array.from(new Set(await linkedStudentIds(user, tx)));
        if (ids.length > 100) throw new ApiRequestError(409, 'Too many linked students');
        records = ids.length ? (await tx.getAll(...ids.map(id => students.doc(id)))).filter(record => record.exists) : [];
      }
      const selected = params.has('studentId') ? requireId(params.get('studentId')) : null;
      const student = selected ? records.find(record => record.id === selected) : records[0];
      if (selected && !student) throw new ApiRequestError(403, 'Student is not linked');
      const busId = student?.get('busId');
      const bus = validId(busId) ? await journey(tx, await tx.get(buses.doc(busId)), student?.id) : null;
      return { buses: bus ? [bus] : [], nextCursor: null, studentId: student?.id ?? null,
        students: records.map(record => ({ id: record.id, name: label(record.get('name')) ?? 'Student', rollNo: label(record.get('rollNo')) })) };
    }, { readOnly: true });
    return NextResponse.json({ ...data, viewerName: label(user.profile.name) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return apiFailure(error);
  }
}
