import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { apiFailure, ApiRequestError, assignedBusIds, authorizeRequest, validId, readApiBody } from '@/lib/api-auth';
import { measuredMotion, parseSample } from '@/lib/live-eta';
import { GPS_STALE_MS } from '@/lib/live-gps';
import { effectiveDuty, type DriverOperations, type DriverHistory, type DriverStop, type DriverTripSummary, type DriverAttendanceEvent } from '@/lib/driver-operations';

export const dynamic = 'force-dynamic';
const trips = db.collection('trips');
const attendance = db.collection('attendance');
const headers = { 'Cache-Control': 'private, no-store' };
const label = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
const millis = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
const summary = (trip: FirebaseFirestore.DocumentSnapshot): DriverTripSummary => ({
  id: trip.id, busId: label(trip.get('busId')) ?? '', routeId: label(trip.get('routeId')) ?? '',
  status: label(trip.get('status')) ?? 'unknown', createdAt: millis(trip.get('createdAt')),
  startTime: millis(trip.get('startTime')), endTime: millis(trip.get('endTime')),
});
const eventQuery = (tripId: string, uid: string, busId: string) => attendance
  .where('tripId', '==', tripId).where('driverId', '==', uid).where('busId','==',busId);

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ['driver']);
  if (!auth.ok) return auth.response;
  try {
    const params = request.nextUrl.searchParams;
    if (Array.from(params.keys()).some(key => key !== 'view') || params.getAll('view').length > 1) {
      throw new ApiRequestError(400, 'Unexpected driver operation filter');
    }
    const view = params.get('view') ?? 'current';
    if (view !== 'current' && view !== 'history' && view !== 'attendance') throw new ApiRequestError(400, 'Unsupported driver view');
    const { user } = auth;
    if (view === 'history') {
      const result: DriverHistory = await db.runTransaction(async tx => {
        // Only the authenticated driver's own historical trip records; not the current bus's other drivers.
        const docs = await tx.get(trips.where('driverId', '==', user.uid).orderBy('createdAt','desc').limit(26));
        const items = await Promise.all(docs.docs.slice(0,25).map(async trip => {
          const base = summary(trip);
          if (!validId(base.busId)) return base;
          const query = eventQuery(trip.id, user.uid, base.busId);
          const [pickups, dropoffs] = await Promise.all([
            tx.get(query.where('status', '==', 'picked_up').count()),
            tx.get(query.where('status', '==', 'dropped_off').count()),
          ]);
          return { ...base, pickups:pickups.data().count, dropoffs:dropoffs.data().count };
        }));
        return { trips:items, hasMore:docs.size > 25 };
      }, { readOnly:true });
      return NextResponse.json(result, { headers });
    }
    const result: DriverOperations = await db.runTransaction(async tx => {
      const [busId] = await assignedBusIds(user, tx);
      const empty: DriverOperations = { bus:null, route:null, trip:null, students:[], attendance:[], speedKmh:null, lastFixAt:null };
      if (!busId) return empty;
      const bus = await tx.get(db.collection('buses').doc(busId));
      if (!bus.exists) return empty;
      const driverId=bus.get('driverId');
      if(!validId(driverId))return empty;
      const driver=await tx.get(db.collection('drivers').doc(driverId));
      if(!driver.exists||driver.get('userId')!==user.uid||driver.get('busId')!==busId)return empty;
      const capacity = bus.get('capacity');
      const routeId = bus.get('routeId');
      const route = validId(routeId) ? await tx.get(db.collection('routes').doc(routeId)) : null;
      const active = await tx.get(trips.where('busId','==',busId).where('driverId','==',user.uid).where('status','==','active').limit(2));
      if (active.size > 1) throw new ApiRequestError(409, 'Conflicting active trips');
      const trip = active.docs[0];
      const assignedRoute = route?.exists && route.get('busId') === busId ? route : null;
      if (trip && (!assignedRoute || trip.get('routeId') !== assignedRoute.id)) {
        throw new ApiRequestError(409,'Active trip assignment changed');
      }
      const stops: DriverStop[] = Array.isArray(assignedRoute?.get('stops')) ? assignedRoute!.get('stops')
        .filter((stop: any) => stop && validId(stop.id) && label(stop.name))
        .sort((a: any,b: any) => (Number.isFinite(a.order) ? a.order : 0) - (Number.isFinite(b.order) ? b.order : 0))
        .map((stop: any) => ({ id:stop.id, name:label(stop.name)!, scheduledTime: label(stop.scheduledTime) })) : [];
      const students = trip && view === 'attendance' ? await tx.get(db.collection('students').where('busId','==',busId).limit(201)) : null;
      const events = trip && view === 'attendance' ? await tx.get(eventQuery(trip.id,user.uid,busId).limit(501)) : null;
      if ((students?.size ?? 0) > 200 || (events?.size ?? 0) > 500) throw new ApiRequestError(409,'Trip record exceeds configured display capacity');
      const gps = trip ? await tx.get(db.collection('gpsLocations').doc('latest-' + busId)) : null;
      const fix = gps?.get('source') === 'driver-browser' && gps.get('tripId') === trip?.id && gps.get('busId') === busId
        ? parseSample(gps.data()) : null;
      const fresh = fix && Math.min(fix.timestamp, fix.capturedAt) + GPS_STALE_MS > Date.now() ? fix : null;
      const speed = fresh ? measuredMotion(parseSample(gps?.get('previousFix')), fresh)?.speedKmh ?? null : null;
      const records: DriverAttendanceEvent[] = [];
      for (const doc of events?.docs ?? []) {
        const status = doc.get('status');
        if (status !== 'picked_up' && status !== 'dropped_off') continue;
        const studentId = doc.get('studentId');
        if (!validId(studentId)) continue;
        records.push({ id:doc.id, studentId, studentName:label(doc.get('studentName')) ?? 'Student',
          rollNo:label(doc.get('rollNo')), status, timestamp:millis(doc.get('timestamp')), stopName:label(doc.get('stopName')) });
      }
      records.sort((a,b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
      return {
        bus:{ id:bus.id, number:label(bus.get('number')) ?? 'Assigned bus', capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null },
        route:assignedRoute ? { id:assignedRoute.id, name:label(assignedRoute.get('name')) ?? 'Assigned route', stops } : null,
        trip:trip ? summary(trip) : null,
        students:(students?.docs ?? []).map(doc => ({ id:doc.id, name:label(doc.get('name')) ?? 'Student', rollNo:label(doc.get('rollNo')) })),
        attendance:records, speedKmh:speed, lastFixAt:fresh?.capturedAt ?? null, duty:effectiveDuty(driver.data()??{},trip?.id??null,busId),
      };
    }, { readOnly:true });
    return NextResponse.json(result,{headers});
  } catch (error) {
    return apiFailure(error);
  }
}


export async function PUT(request:NextRequest){
  const auth=await authorizeRequest(request,['driver']);
  if(!auth.ok)return auth.response;
  try{
    if(Array.from(request.nextUrl.searchParams.keys()).length)throw new ApiRequestError(400,'Unexpected status query');
    const body=await readApiBody(request,['status','availability']);
    if(Object.keys(body).length!==1||(!['driving','idle','break'].includes(body.status)&&!['available','unavailable'].includes(body.availability)))
      throw new ApiRequestError(400,'Choose exactly one valid driver status or availability');
    const uid=auth.user.uid;
    const duty=await db.runTransaction(async tx=>{
      const [busId]=await assignedBusIds(auth.user,tx);
      if(!busId)throw new ApiRequestError(403,'No authorized bus assignment');
      const bus=await tx.get(db.collection('buses').doc(busId));
      const driverId=bus.get('driverId');
      if(!validId(driverId))throw new ApiRequestError(403,'No authorized driver assignment');
      const driver=await tx.get(db.collection('drivers').doc(driverId));
      if(!driver.exists||driver.get('userId')!==uid||driver.get('busId')!==busId)throw new ApiRequestError(403,'No authorized driver assignment');
      const active=await tx.get(trips.where('busId','==',busId).where('driverId','==',uid).where('status','==','active').limit(2));
      if(active.size>1)throw new ApiRequestError(409,'Conflicting active trips');
      const trip=active.docs[0],tripId=trip?.id??null;
      if(trip&&trip.get('routeId')!==bus.get('routeId'))throw new ApiRequestError(409,'Active trip assignment changed');
      const existing=driver.data()??{};
      const current=effectiveDuty(existing,tripId,busId);
      if(body.status==='driving'&&!tripId)throw new ApiRequestError(409,'Start a trip before selecting Driving');
      if(body.availability==='available'&&(tripId||current.status==='break'))throw new ApiRequestError(409,'Available requires no active trip and no break');
      const now=Date.now();
      const patch:Record<string,unknown>={dutyUpdatedAt:now,updatedAt:now};
      if(body.status!==undefined){patch.dutyStatus=body.status;patch.dutyTripId=tripId;patch.dutyBusId=busId;}
      if(body.availability!==undefined)patch.availabilityPreference=body.availability;
      tx.update(driver.ref,patch);
      return effectiveDuty({...existing,...patch},tripId,busId);
    });
    return NextResponse.json({duty},{headers});
  }catch(error){return apiFailure(error);}
}
