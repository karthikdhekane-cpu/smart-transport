import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { ApiRequestError, apiFailure, authorizeRequest, readApiBody, requireId, validId } from '@/lib/api-auth';

import { scheduleRouteKey } from '@/lib/campus-route';
import { safeStops } from '@/lib/live-eta';
import { plannedWindow,windowsOverlap } from '@/lib/schedule-window';

export const dynamic = 'force-dynamic';
const LIMIT = 200;
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const col = (name: string) => db.collection(name);
const docs = (snapshot: FirebaseFirestore.QuerySnapshot, fields: string[]) => snapshot.docs.map(doc => ({
  id: doc.id, ...Object.fromEntries(fields.map(key => [key, doc.get(key) ?? null])),
}));
function requiredText(value: unknown, name: string, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new ApiRequestError(400, 'Invalid '+name);
  return value.trim();
}
const time = (value: unknown) => {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new ApiRequestError(400, 'Expected HH:mm time');
  return value;
};
const statuses = ['scheduled', 'in_progress', 'completed', 'cancelled'];
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ['admin']);
  if (!auth.ok) return auth.response;
  try {
    const params = request.nextUrl.searchParams;
    if (Array.from(params.keys()).some(key=>key!=='view') || params.getAll('view').length>1) throw new ApiRequestError(400, 'Unsupported query');
    const view=params.get('view')??'summary';
    const sections:Record<string,string[]> = {
      summary:['trips'], records:['buses','routes','drivers','students','parents','users'], routes:['routes','buses'],
      drivers:['drivers','users','buses'], students:['students','users'], maintenance:['maintenanceRecords','buses'], schedules:['routeSchedules','routes','buses'],
      analytics:['trips','attendance','buses','routes'], activity:['trips','attendance','buses','routes','maintenanceRecords','routeSchedules','alerts'],
      alerts:['alerts','buses'],
    };
    if (!sections[view]) throw new ApiRequestError(400,'Invalid view');
    const selected=sections[view];
    const data = await db.runTransaction(async tx => {
      const query=(name:string,field='__name__',sort:'asc'|'desc'='asc')=>selected.includes(name)?tx.get(col(name).orderBy(field,sort).limit(LIMIT)):Promise.resolve({docs:[]} as unknown as FirebaseFirestore.QuerySnapshot);
      const [buses, routes, drivers, students, parents, profiles, trips, maintenance, schedules, alerts, attendance, counts] = await Promise.all([
        query('buses','__name__'),
        query('routes','__name__'),
        query('drivers','__name__'),
        query('students','__name__'),
        query('parents','__name__'),
        query('users','__name__'),
        query('trips','createdAt','desc'),
        query('maintenanceRecords','createdAt','desc'),
        query('routeSchedules','createdAt','desc'),
        query('alerts','createdAt','desc'),
        query('attendance','timestamp','desc'),
        Promise.all(['buses','routes','drivers','students','parents','users','trips','maintenanceRecords','routeSchedules','alerts','attendance'].map(async key => [key, (await tx.get(col(key).count())).data().count])),
      ]);
      return {
        limit: LIMIT, counts: Object.fromEntries(counts),
        buses: docs(buses, ['number','capacity','routeId','driverId']),
        routes: docs(routes, ['name','color','busId','stops','createdAt','updatedAt']),
        drivers: docs(drivers, ['userId','name','licenseNumber','busId','createdAt','updatedAt']),
        students: docs(students, ['userId','name','rollNo','busId']),
        parents: docs(parents, ['userId','name','studentIds']),
        profiles: docs(profiles, ['name','role','disabled','status','parentId']),
        trips: docs(trips, ['busId','routeId','driverId','status','startTime','endTime','createdAt','updatedAt']),
        maintenance: docs(maintenance, ['busId','description','dueDate','status','createdAt','updatedAt']),
        schedules: docs(schedules, ['routeId','day','startTime','endTime','endDayOffset','estimatedDurationMinutes','status','createdAt','updatedAt']),
        alerts: docs(alerts, ['busId','type','title','message','resolved','severity','createdAt','updatedAt']),
        attendance: docs(attendance, ['busId','tripId','status','timestamp']),
      };
    }, { readOnly: true });
    return json(data);
  } catch (error) { return apiFailure(error); }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeRequest(request, ['admin']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request, ['action','id','userId','studentIds','rollNo','licenseNumber','name','color','stops','busId','description','dueDate','status','routeId','day','startTime','durationMinutes','routeKey']);
    const now = Date.now();
    const result = await db.runTransaction(async tx => {
      if (body.action === 'save_route') {
        const name = requiredText(body.name, 'route name');
        const color = typeof body.color === 'string' && /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : '#059669';
        if (!Array.isArray(body.stops) || body.stops.length < 1 || body.stops.length > 100) throw new ApiRequestError(400, 'Provide 1–100 real route stops');
        const seen = new Set<string>();
        const stops = body.stops.map((stop: unknown, order: number) => {
          if (!stop || typeof stop !== 'object' || Array.isArray(stop)) throw new ApiRequestError(400,'Invalid stop');
          const row = stop as Record<string,unknown>;
          const id = requireId(row.id);
          if (seen.has(id)) throw new ApiRequestError(400, 'Duplicate stop ID');
          seen.add(id);
          if (typeof row.lat !== 'number' || !Number.isFinite(row.lat) || Math.abs(row.lat)>90 || typeof row.lng !== 'number' || !Number.isFinite(row.lng) || Math.abs(row.lng)>180) throw new ApiRequestError(400, 'Invalid coordinates');
          return { id, name: requiredText(row.name, 'stop name'), lat: row.lat, lng: row.lng, scheduledTime: row.scheduledTime == null || row.scheduledTime === "" ? null : time(row.scheduledTime), order };
        });
        const ref = body.id ? col('routes').doc(requireId(body.id)) : col('routes').doc();
        const previous = await tx.get(ref);
        if (body.id && !previous.exists) throw new ApiRequestError(404, 'Route not found');
        if (!(await tx.get(col('trips').where('routeId','==',ref.id).where('status','==','active').limit(1))).empty) throw new ApiRequestError(409,'Complete the active trip before editing this route');
        const linkedBus=previous.get('busId');
        if(validId(linkedBus)){
          const bus=await tx.get(col('buses').doc(linkedBus));
          if(bus.exists&&bus.get('routeId')===ref.id){
            const assigned=await tx.get(col('students').where('busId','==',linkedBus).limit(451));
            if(assigned.size>450)throw new ApiRequestError(409,'Too many assigned students; clear student assignments first');
            for(const student of assigned.docs){
              if(student.get('pickupRouteId')===ref.id&&!seen.has(student.get('pickupStopId')))tx.update(student.ref,{pickupStopId:null,pickupRouteId:null,updatedAt:now});
            }
          }
        }
        tx.set(ref,{ id:ref.id, name,color,stops,updatedAt:now,...(!previous.exists ? {createdAt:now} : {}) },{merge:true});
        return {id:ref.id};
      }
      if (body.action === 'link_student' || body.action === 'link_driver' || body.action === 'link_parent') {
        const uid = requireId(body.userId);
        const role = body.action.slice(5);
        const profile = await tx.get(col('users').doc(uid));
        if (profile.get('role') !== role || profile.get('disabled') === true || profile.get('status') === 'disabled') throw new ApiRequestError(400,'Choose an enabled profile of the correct role');
        const collection = role === 'student' ? 'students' : role === 'driver' ? 'drivers' : 'parents';
        const existing = await tx.get(col(collection).where('userId','==',uid).limit(2));
        if (existing.size > 1) throw new ApiRequestError(409,'Multiple linked transport records; resolve the duplicate first');
        const ref = existing.docs[0]?.ref ?? col(collection).doc(uid);
        const prior = await tx.get(ref);
        if (prior.exists && prior.get('userId') !== uid) throw new ApiRequestError(409,'Transport record already belongs to another profile');
        const name = requiredText(profile.get('name'), 'profile name');
        const values: Record<string,unknown> = { id:ref.id, userId:uid, name,updatedAt:now,...(!prior.exists ? {createdAt:now}: {}) };
        if (role === 'student') values.rollNo = requiredText(body.rollNo,'roll number');
        if (role === 'driver') values.licenseNumber = requiredText(body.licenseNumber,'license number');
        if (role === 'parent') {
          if (!Array.isArray(body.studentIds) || body.studentIds.length > 100) throw new ApiRequestError(400,'Invalid student selection');
          const ids = Array.from(new Set(body.studentIds.map(requireId)));
          const records = ids.length ? await tx.getAll(...ids.map(id => col('students').doc(id))) : [];
          if (records.some(doc => !doc.exists || !validId(doc.get('userId')))) throw new ApiRequestError(400,'Choose linked student records');
          const studentProfiles = records.length ? await tx.getAll(...records.map(doc => col('users').doc(doc.get('userId')))) : [];
          if (studentProfiles.some(doc => doc.get('role') !== 'student' || doc.get('disabled') === true || doc.get('status') === 'disabled')) throw new ApiRequestError(400,'Choose enabled linked student profiles');
          values.studentIds = ids;
          tx.set(profile.ref,{parentId:ref.id},{merge:true});
        }
        tx.set(ref,values,{merge:true}); return {id:ref.id};
      }
      if (body.action === 'create_maintenance') {
        const busId = requireId(body.busId);
        if (!(await tx.get(col('buses').doc(busId))).exists) throw new ApiRequestError(404,'Bus not found');
        const description = requiredText(body.description,'maintenance description',500);
        const dueDate = requiredText(body.dueDate,'date',10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0,10) !== dueDate) throw new ApiRequestError(400,'Invalid due date');
        const ref=col('maintenanceRecords').doc();
        tx.create(ref,{busId,description,dueDate,status:'scheduled',createdAt:now,updatedAt:now,createdBy:auth.user.uid}); return {id:ref.id};
      }
      if (body.action === 'update_maintenance') {
        const id=requireId(body.id);
        const ref=col('maintenanceRecords').doc(id);
        if (!(await tx.get(ref)).exists) throw new ApiRequestError(404,'Maintenance record not found');
        if (!statuses.includes(body.status)) throw new ApiRequestError(400,'Invalid status');
        tx.update(ref,{status:body.status,updatedAt:now,updatedBy:auth.user.uid}); return {id};
      }
      if (body.action === 'create_schedule') {
        const routeId=requireId(body.routeId);
        const route=await tx.get(col('routes').doc(routeId));
        if(!route.exists)throw new ApiRequestError(404,'Route not found');
        const key=scheduleRouteKey({name:route.get('name'),stops:safeStops(route.get('stops'))});
        if(!key||body.routeKey!==key)throw new ApiRequestError(409,'Route estimate is missing or the route has changed; refresh and recalculate');
        const startTime=time(body.startTime), window=plannedWindow(startTime,body.durationMinutes);
        if(!window||!days.includes(body.day))throw new ApiRequestError(400,'Choose a valid day, start and driving estimate');
        const current={day:body.day,startTime,...window};
        const existing=await tx.get(col('routeSchedules').where('routeId','==',routeId).limit(201));
        if(existing.size>200)throw new ApiRequestError(409,'Schedule exceeds supported capacity');
        for(const doc of existing.docs.filter(doc=>doc.get('status')==='active')){
          const overlap=windowsOverlap(current,{day:doc.get('day'),startTime:doc.get('startTime'),endTime:doc.get('endTime'),endDayOffset:doc.get('endDayOffset')});
          if(overlap===null)throw new ApiRequestError(409,'Existing window is invalid; resolve it before scheduling');
          if(overlap)throw new ApiRequestError(409,'Schedule overlaps an existing active window');
        }
        // Admin-supplied estimate is planning metadata, not authoritative live GPS or actual trip end.
        const ref=col('routeSchedules').doc();
        tx.create(ref,{routeId,...current,estimatedDurationMinutes:body.durationMinutes,status:'active',createdAt:now,updatedAt:now,createdBy:auth.user.uid});return {id:ref.id};
      }
      if (body.action === 'cancel_schedule') {
        const id=requireId(body.id); const ref=col('routeSchedules').doc(id);
        if (!(await tx.get(ref)).exists) throw new ApiRequestError(404,'Schedule not found');
        tx.update(ref,{status:'cancelled',updatedAt:now,updatedBy:auth.user.uid}); return {id};
      }
      if (body.action === 'resolve_alert') {
        const id=requireId(body.id); const ref=col('alerts').doc(id);
        if (!(await tx.get(ref)).exists) throw new ApiRequestError(404,'Alert not found');
        tx.update(ref,{resolved:true,updatedAt:now,resolvedBy:auth.user.uid});return {id};
      }
      throw new ApiRequestError(400,'Unknown operation');
    });
    return json(result);
  } catch(error) { return apiFailure(error); }
}
