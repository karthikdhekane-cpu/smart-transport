import { NextRequest, NextResponse } from 'next/server';
import { GPSRepository } from '@/features/backend/repositories/GPSRepository';
import { ApiRequestError, apiFailure, assignedBusIds, authorizeRequest, linkedStudentIds, readApiBody, requireId, validId } from '@/lib/api-auth';
import { adminFirestore } from '@/lib/firebase-admin';
import { GPS_INTERVAL_MS, GPS_STALE_MS, type BusTracking, type FleetTracking, type LocationFix, type ParentTracking } from '@/lib/live-gps';

import { nextReachedCount, safeStops, measuredHeading, parseSample } from '@/lib/live-eta';
const locations = new GPSRepository();
const trips = adminFirestore.collection('trips');
class GPSDiagnosticError extends ApiRequestError{
  constructor(status:number, readonly code:string, message:string){super(status,message);}
}
const headers = { 'Cache-Control': 'private, no-store' };

function privateResponse(response: NextResponse) {
  response.headers.set('Cache-Control', headers['Cache-Control']);
  return response;
}

async function requireDriverTrip(transaction: FirebaseFirestore.Transaction, busId: string, tripId: string, uid: string) {
  const trip = await transaction.get(trips.doc(tripId));
  if (!trip.exists || trip.get('driverId') !== uid || trip.get('busId') !== busId) {
    throw new ApiRequestError(403, 'Trip is not assigned to this driver and bus');
  }
  if (trip.get('status') !== 'active') throw new ApiRequestError(409, 'Trip is no longer active');
  return trip;
}

function isFix(value: FirebaseFirestore.DocumentData): value is LocationFix {
  const { lat, lng, accuracy, capturedAt } = value;
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180 &&
    typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 50_000 &&
    Number.isSafeInteger(capturedAt);
}

const buses = adminFirestore.collection('buses');
const students = adminFirestore.collection('students');
const fleetLimit = 20;

async function readBus(transaction: FirebaseFirestore.Transaction, bus: FirebaseFirestore.DocumentSnapshot): Promise<BusTracking> {
  if (!bus.exists) return { busId: null, active: false, location: null };
  const busId = bus.id;
  const number = bus.get('number');
  const result: BusTracking = { busId, busNumber: typeof number === 'string' ? number : busId, active: false, location: null };
  const active = await transaction.get(trips.where('busId', '==', busId).where('status', '==', 'active').limit(2));
  result.active = active.size > 0;
  const driverId = bus.get('driverId');
  if (active.size !== 1 || !validId(driverId)) return result;
  const [latest, driver] = await transaction.getAll(locations.latestReference(busId),
    adminFirestore.collection('drivers').doc(driverId));
  const trip = active.docs[0];
  const fix = latest.data();
  const receivedAt = latest.get('timestamp');
  if(driver.get('busId')!==busId||!validId(driver.get('userId'))||driver.get('userId')!==trip.get('driverId')||trip.get('routeId')!==bus.get('routeId'))return result;
  if(!fix||fix.tripId!==trip.id)return {...result,awaitingFirstFix:true};
  if (fix?.source !== 'driver-browser' || fix.busId !== busId || fix.tripId !== trip.id || !isFix(fix) ||
      driver.get('busId') !== busId || !validId(driver.get('userId')) ||
      driver.get('userId') !== trip.get('driverId') || !Number.isSafeInteger(receivedAt)) return result;
  const { lat, lng, accuracy, capturedAt } = fix;
  const validForMs = Math.min(capturedAt, receivedAt) + GPS_STALE_MS - Date.now();
  if (validForMs <= 0) return { ...result, stale: true };
  const current=parseSample(fix);const headingDeg=current?measuredHeading(parseSample(latest.get('previousFix')),current):undefined;
  return { ...result, location: { lat, lng, accuracy, capturedAt, receivedAt, validForMs,...(headingDeg===undefined?{}:{headingDeg}) } };
}

async function readParent(transaction: FirebaseFirestore.Transaction,
  user: Parameters<typeof linkedStudentIds>[0], selected: string | null): Promise<ParentTracking> {
  const ids = Array.from(new Set(await linkedStudentIds(user, transaction)));
  if (selected && !ids.includes(requireId(selected))) throw new ApiRequestError(403, 'Student is not linked');
  if (ids.length > 100) throw new ApiRequestError(409, 'Too many student relationships');
  const records = ids.length ? await transaction.getAll(...ids.map(id => students.doc(id))) : [];
  const linked = records.filter(record => record.exists);
  const student = selected ? linked.find(record => record.id === selected) : linked[0];
  if (selected && !student) throw new ApiRequestError(403, 'Student is not linked');
  const assigned = student?.get('busId');
  return {
    students: linked.map(record => {
      const name = record.get('name');
      return { id: record.id, name: typeof name === 'string' && name.trim() ? name : record.id };
    }),
    studentId: student?.id ?? null,
    bus: validId(assigned) ? await readBus(transaction, await transaction.get(buses.doc(assigned))) :
      { busId: null, active: false, location: null },
  };
}

export async function GET(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['student', 'driver', 'parent', 'admin']);
  if (!authorization.ok) return privateResponse(authorization.response);
  const { user } = authorization;
  const params = request.nextUrl.searchParams;
  try {
    const fleet = params.has('fleet') || params.has('after');
    if (fleet && user.role !== 'admin') throw new ApiRequestError(403, 'Fleet access denied');
    const data = await adminFirestore.runTransaction(async (transaction) => {
      if (user.role === 'admin') {
        if (params.get('fleet') !== '1' || Array.from(params.keys()).some(key => !['fleet', 'after'].includes(key))) {
          throw new ApiRequestError(400, 'Expected a fleet query');
        }
        const ordered = buses.orderBy('__name__').limit(fleetLimit + 1);
        const cursor = params.has('after') ? requireId(params.get('after')) : null;
        const page = await transaction.get(cursor ? ordered.startAfter(cursor) : ordered);
        const records = page.docs.slice(0, fleetLimit);
        const result: FleetTracking = {
          buses: await Promise.all(records.map(bus => readBus(transaction, bus))),
          nextCursor: page.size > fleetLimit ? records.at(-1)!.id : null,
        };
        return result;
      }
      if (user.role === 'parent') {
        if (Array.from(params.keys()).some(key => key !== 'studentId') || params.getAll('studentId').length > 1) {
          throw new ApiRequestError(400, 'Unexpected tracking identifier');
        }
        const selected = params.has('studentId') ? requireId(params.get('studentId')) : null;
        return readParent(transaction, user, selected);
      }
      const [busId] = await assignedBusIds(user, transaction);
      if (user.role === 'driver') {
        if (!busId) throw new ApiRequestError(403, 'No authorized bus assignment');
        const trip = await requireDriverTrip(transaction, busId, requireId(params.get('tripId')), user.uid);
        return { active: true, serverNow:Date.now(), tripStartedAt:Number.isSafeInteger(trip.get('startTime'))?trip.get('startTime'):null };
      }
      if (!busId) return { busId: null, location: null };
      const bus = await readBus(transaction, await transaction.get(buses.doc(busId)));
      return { busId, location: bus.location, stale: bus.stale };
    }, { readOnly: true });
    return NextResponse.json(data, { headers });
  } catch (error) {
    return privateResponse(apiFailure(error));
  }
}

export async function POST(request: NextRequest) {
  const authorization = await authorizeRequest(request, ['driver']);
  if (!authorization.ok) return privateResponse(authorization.response);
  try {
    const body = await readApiBody(request, ['tripId', 'lat', 'lng', 'accuracy', 'capturedAt']);
    const tripId = requireId(body.tripId);
    if (!isFix(body)) throw new GPSDiagnosticError(400,'GPS_INVALID_FIX','Invalid location fix');
    const { lat, lng, accuracy, capturedAt } = body;
    await adminFirestore.runTransaction(async (transaction) => {
      const { user } = authorization;
      const [busId] = await assignedBusIds(user, transaction);
      if (!busId) throw new ApiRequestError(403, 'No authorized bus assignment');
      const trip = await requireDriverTrip(transaction, busId, tripId, user.uid);
      const reference = locations.latestReference(busId);
      const previous = await transaction.get(reference);
      if (previous.exists && previous.get('source') !== 'driver-browser') {
        throw new ApiRequestError(409, 'Latest GPS location conflicts with an existing record');
      }
      const timestamp = Date.now();
      const startTime = trip.get('startTime');
      if(capturedAt>timestamp+GPS_INTERVAL_MS)throw new GPSDiagnosticError(422,'GPS_FUTURE_FIX','Location fix is outside the accepted time window');
      if(capturedAt<timestamp-GPS_STALE_MS)throw new GPSDiagnosticError(422,'GPS_STALE_FIX','Location fix is outside the accepted time window');
      if(Number.isSafeInteger(startTime)&&capturedAt<startTime)throw new GPSDiagnosticError(422,'GPS_PRE_TRIP_FIX','Location fix is outside the accepted time window');
      if (previous.get('tripId') === tripId && previous.get('capturedAt') >= capturedAt) {
        throw new GPSDiagnosticError(422,'GPS_SUPERSEDED_FIX','Location fix was already superseded');
      }
      if (previous.get('tripId') === tripId && previous.get('timestamp') > timestamp - 4_000) {
        throw new GPSDiagnosticError(429,'GPS_RATE_LIMIT','Location updates are too frequent');
      }
      const prior = previous.data();
      const priorTimestamp = prior?.timestamp;
      const previousFix = prior?.tripId === tripId && prior.busId === busId && isFix(prior) &&
        Number.isSafeInteger(priorTimestamp) ? {
          lat: prior.lat, lng: prior.lng, accuracy: prior.accuracy,
          capturedAt: prior.capturedAt, timestamp: priorTimestamp,
        } : null;
      const routeId=trip.get('routeId');
      const route=validId(routeId)?await transaction.get(adminFirestore.collection('routes').doc(routeId)):null;
      const routeStops=route?.exists&&route.get('busId')===busId?safeStops(route.get('stops')):[];
      const reachedCount=nextReachedCount(prior?.tripId===tripId?prior.reachedCount:0,{lat,lng,accuracy,capturedAt,timestamp},routeStops);
      transaction.set(reference, {
        id: reference.id, busId, tripId, lat, lng, accuracy, capturedAt, timestamp, previousFix, reachedCount,
        createdAt: previous.get('createdAt') ?? timestamp, updatedAt: timestamp, source: 'driver-browser',
      });
    });
    return NextResponse.json({ accepted: true }, { headers });
  } catch (error) {
    if(error instanceof GPSDiagnosticError)return NextResponse.json({error:error.message,code:error.code},{status:error.status,headers});
    return privateResponse(apiFailure(error));
  }
}
