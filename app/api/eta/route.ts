import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { ApiRequestError, apiFailure, assignedBusIds, authorizeRequest, linkedStudentIds, requireId, validId, readApiBody } from '@/lib/api-auth';
import { GPSRepository } from '@/features/backend/repositories/GPSRepository';
import { GPS_INTERVAL_MS, GPS_STALE_MS } from '@/lib/live-gps';
import { alarmMinutes, orderedStopEstimates, safeStops, measuredMotion, measuredHeading, parseSample, type EtaAlarm, type EtaFeed, type EtaStop } from '@/lib/live-eta';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const gps = new GPSRepository();
const students = db.collection('students');
const buses = db.collection('buses');
const routes = db.collection('routes');
const preferences = db.collection('etaPreferences');
const trips = db.collection('trips');
type User = Parameters<typeof assignedBusIds>[0];


async function getStudent(tx: FirebaseFirestore.Transaction, user: User, selected: string | null) {
  if (user.role === 'student') {
    if (selected) throw new ApiRequestError(403, 'Student selection unavailable');
    const found = await tx.get(students.where('userId', '==', user.uid).limit(2));
    if (found.size > 1) throw new ApiRequestError(409, 'Student profile has conflicting assignments');
    return found.docs[0] ?? null;
  }
  const ids = Array.from(new Set(await linkedStudentIds(user, tx)));
  if (ids.length > 100) throw new ApiRequestError(409, 'Too many student relationships');
  if (selected && !ids.includes(selected)) throw new ApiRequestError(403, 'Student is not linked');
  const docs = ids.length ? await tx.getAll(...ids.map(id => students.doc(id))) : [];
  const student = selected ? docs.find(doc => doc.id === selected && doc.exists) : docs.find(doc => doc.exists);
  if (selected && !student) throw new ApiRequestError(403, 'Student is not linked');
  return student ?? null;
}

async function assignment(tx: FirebaseFirestore.Transaction, user: User, selected: string | null) {
  if (user.role === 'driver' && selected) throw new ApiRequestError(403,'Student selection unavailable');
  const student = user.role === 'driver' ? null : await getStudent(tx, user, selected);
  const busId = user.role === 'driver' ? (await assignedBusIds(user,tx))[0] : student?.get('busId');
  const bus = validId(busId) ? await tx.get(buses.doc(busId)) : null;
  const routeId = bus?.get('routeId');
  const route = validId(routeId) ? await tx.get(routes.doc(routeId)) : null;
  return {
    student,
    bus: bus?.exists ? bus : null,
    route: route?.exists && route.get('busId') === bus?.id ? {
      id: route.id, name: typeof route.get('name') === 'string' ? route.get('name') : route.id,
      stops: safeStops(route.get('stops')),
    } : null,
  };
}

async function readEta(tx: FirebaseFirestore.Transaction, user: User, selected: string | null): Promise<EtaFeed> {
  const { bus, route, student } = await assignment(tx, user, selected);
  const data: EtaFeed = { busId: bus?.id ?? null, busNumber: bus ? String(bus.get('number') ?? bus.id) : null,
    active: false, tripId: null, route, location: null, speedKmh: null, estimates: [], alarm: null,
    pickupStopId: student&&route&&student.get('pickupRouteId')===route.id&&route.stops.some(stop=>stop.id===student.get('pickupStopId'))?student.get('pickupStopId'):null,
    reason: bus ? route ? 'no-trip' : 'no-route' : 'unassigned' };
  if (user.role === 'student' && route) {
    const pref = (await tx.get(preferences.doc(user.uid))).data();
    if (pref?.routeId === route.id && route.stops.some(stop => stop.id === pref.stopId) && alarmMinutes(pref.minutes)) {
      data.alarm = { routeId: route.id, stopId: pref.stopId, minutes: pref.minutes };
    }
  }
  if (!bus || !route) return data;
  const active = await tx.get(trips.where('busId', '==', bus.id).where('status', '==', 'active').limit(2));
  if (active.size !== 1) return data;
  const trip = active.docs[0], driverId = bus.get('driverId');
  if (!validId(driverId) || trip.get('routeId') !== route.id) return data;
  const [fixDoc, driver] = await tx.getAll(gps.latestReference(bus.id), db.collection('drivers').doc(driverId));
  if (driver.get('busId') !== bus.id || !validId(driver.get('userId')) || driver.get('userId') !== trip.get('driverId')) return data;
  data.active = true; data.tripId = trip.id; data.reason = 'no-fix';
  if(Number.isSafeInteger(trip.get('startTime')))data.departedAt=trip.get('startTime');
  const raw = fixDoc.data(), current = parseSample(raw);
  if (!raw || raw.source !== 'driver-browser' || raw.busId !== bus.id || raw.tripId !== trip.id || !current) return data;
  const now = Date.now();
  if (current.capturedAt > now + GPS_INTERVAL_MS || current.timestamp > now + GPS_INTERVAL_MS) return data;
  const validForMs = Math.min(current.capturedAt, current.timestamp) + GPS_STALE_MS - now;
  if (validForMs <= 0) return { ...data, stale: true, reason: 'stale' };
  const { timestamp: receivedAt, ...location } = current;
  const previous = parseSample(raw.previousFix);
  const headingDeg=measuredHeading(previous,current);
  data.location = { ...location, receivedAt, validForMs,...(headingDeg===undefined?{}:{headingDeg}) };
  data.speedKmh = measuredMotion(previous, current)?.speedKmh ?? null;
  const reachedCount=Number.isInteger(raw.reachedCount) && raw.reachedCount>=0 && raw.reachedCount<=route.stops.length?raw.reachedCount:0;
  data.estimates = orderedStopEstimates(previous,current,route.stops,reachedCount,now);
  data.reason = data.speedKmh === null ? 'insufficient-motion' : 'tracking';
  return data;
}

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student', 'parent', 'driver']);
  if (!auth.ok) return auth.response;
  try {
    const params = request.nextUrl.searchParams;
    if (Array.from(params.keys()).some(key => key !== 'studentId') || params.getAll('studentId').length > 1) {
      throw new ApiRequestError(400, 'Unexpected ETA parameters');
    }
    const selected = params.has('studentId') ? requireId(params.get('studentId')) : null;
    return NextResponse.json(await db.runTransaction(tx => readEta(tx, auth.user, selected), { readOnly: true }), { headers });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function PUT(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request, ['stopId', 'minutes']);
    const stopId = requireId(body.stopId);
    if (!alarmMinutes(body.minutes)) throw new ApiRequestError(400, 'Invalid alarm lead time');
    const minutes = body.minutes;
    const alarm = await db.runTransaction(async tx => {
      const { route } = await assignment(tx, auth.user, null);
      if (!route || !route.stops.some(stop => stop.id === stopId)) throw new ApiRequestError(403, 'Stop is not on the assigned route');
      const alarm: EtaAlarm = { routeId: route.id, stopId, minutes };
      tx.set(preferences.doc(auth.user.uid), { ...alarm, updatedAt: Date.now() });
      return alarm;
    });
    return NextResponse.json({ alarm }, { headers });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student']);
  if (!auth.ok) return auth.response;
  try {
    await preferences.doc(auth.user.uid).delete();
    return NextResponse.json({ alarm: null }, { headers });
  } catch (error) {
    return apiFailure(error);
  }
}
