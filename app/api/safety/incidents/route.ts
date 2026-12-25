import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { apiFailure, ApiRequestError, assignedBusIds, authorizeRequest, readApiBody, requireId, validId } from '@/lib/api-auth';
import type { SafetyIncident } from '@/lib/safety-incidents';

export const dynamic = 'force-dynamic';
const incidents = db.collection('safetyIncidents');
const headers = { 'Cache-Control': 'private, no-store' };
const pageSize = 50;
function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers });
}
function record(doc: FirebaseFirestore.DocumentSnapshot): SafetyIncident {
  const data = doc.data() as SafetyIncident;
  return {
    id: doc.id, reporterUid: data.reporterUid, reporterRole: data.reporterRole,
    reporterName: data.reporterName, busId: data.busId, tripId: data.tripId,
    ...(typeof data.busNumber==='string'&&data.busNumber.trim()?{busNumber:data.busNumber.trim()}:{}),
    kind: data.kind, message: data.message, status: data.status,
    createdAt: data.createdAt, updatedAt: data.updatedAt,
    ...(typeof data.acknowledgedAt === 'number' ? { acknowledgedAt: data.acknowledgedAt } : {}),
    ...(typeof data.resolvedAt === 'number' ? { resolvedAt: data.resolvedAt } : {}),
  };
}


function verifiedName(value:unknown):string|null {
  return typeof value==='string'&&value.trim()&&value.trim()!=='Reporter'?value.trim().slice(0,120):null;
}
// Legacy reports may be missing the name or bus label; only admin reads get
// these narrowly projected server-side labels. A lookup failure must never
// hide an already-recorded SOS.
async function adminIncidentLabels(items:SafetyIncident[]):Promise<SafetyIncident[]> {
  const refs=new Map<string,FirebaseFirestore.DocumentReference>();
  for(const item of items){
    if(!verifiedName(item.reporterName)&&validId(item.reporterUid))refs.set('users/'+item.reporterUid,db.collection('users').doc(item.reporterUid));
    if(!item.busNumber&&validId(item.busId))refs.set('buses/'+item.busId,db.collection('buses').doc(item.busId));
  }
  if(!refs.size)return items;
  try {
    const docs=await db.getAll(...refs.values(),{fieldMask:['name','role','number']});
    const lookup=new Map(docs.map(doc=>[doc.ref.path,doc]));
    return items.map(item=>{
      const person=lookup.get('users/'+item.reporterUid);
      const name=person?.exists&&person.get('role')===item.reporterRole?verifiedName(person.get('name')):null;
      const bus=lookup.get('buses/'+item.busId);
      const number=bus?.exists&&typeof bus.get('number')==='string'?bus.get('number').trim().slice(0,120):null;
      return {...item,...(!verifiedName(item.reporterName)&&name?{reporterName:name}:{}),...(!item.busNumber&&number?{busNumber:number}:{})};
    });
  }catch{return items;}
}

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ['admin', 'student', 'driver']);
  if (!auth.ok) return auth.response;
  try {
    if (Array.from(request.nextUrl.searchParams.keys()).length) throw new ApiRequestError(400, 'Unexpected incident filter');
    const query = auth.user.role === 'admin' ? incidents : incidents.where('reporterUid', '==', auth.user.uid);
    const items = await query.orderBy('createdAt', 'desc').limit(pageSize + 1).get();
    const reports=items.docs.slice(0,pageSize).map(record);
    return response({ incidents: auth.user.role==='admin'?await adminIncidentLabels(reports):reports, hasMore: items.size > pageSize });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student', 'driver']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request, ['message', 'requestId']);
    if (typeof body.message !== 'string' || body.message.trim().length < 1 || body.message.trim().length > 500) {
      throw new ApiRequestError(400, 'Enter a message between 1 and 500 characters');
    }
    const requestId = requireId(body.requestId);
    const message = body.message.trim();
    const { user } = auth;
    const id = createHash('sha256').update(JSON.stringify([user.uid, requestId])).digest('hex');
    const ref = incidents.doc(id);
    const incident = await db.runTransaction(async tx => {
      const existing = await tx.get(ref);
      if (existing.exists) return record(existing);
      const [busId] = await assignedBusIds(user, tx);
      const bus = busId ? await tx.get(db.collection('buses').doc(busId)) : null;
      const active = bus?.exists ? await tx.get(db.collection('trips').where('busId', '==', busId)
        .where('status', '==', 'active').limit(2)) : null;
      const current = active?.size === 1 && (user.role !== 'driver' || active.docs[0].get('driverId') === user.uid)
        ? active.docs[0] : null;
      const now = Date.now();
      const data: SafetyIncident = {
        id, kind:'sos', reporterUid: user.uid, reporterRole: user.role === 'driver' ? 'driver' : 'student',
        reporterName: typeof user.profile.name === 'string' && user.profile.name.trim() ? user.profile.name.trim().slice(0, 120) : 'Reporter',
        busId: bus?.exists ? bus.id : null, tripId: current?.id ?? null,
        ...(bus?.exists&&typeof bus.get('number')==='string'&&bus.get('number').trim()?{busNumber:bus.get('number').trim().slice(0,120)}:{}),
        message, status:'open', createdAt:now, updatedAt:now,
      };
      tx.create(ref, data);
      return data;
    });
    return response({ incident }, 201);
  } catch (error) {
    return apiFailure(error);
  }
}

async function change(request: NextRequest) {
  const auth = await authorizeRequest(request, ['admin']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request, ['id', 'status']);
    const id = requireId(body.id);
    if (body.status !== 'acknowledged' && body.status !== 'resolved') throw new ApiRequestError(400, 'Invalid incident status');
    const incident = await db.runTransaction(async tx => {
      const ref = incidents.doc(id);
      const doc = await tx.get(ref);
      if (!doc.exists) throw new ApiRequestError(404, 'Incident not found');
      const current = record(doc);
      const status = body.status as 'acknowledged' | 'resolved';
      if (status === current.status) return current;
      if (current.status === 'resolved') throw new ApiRequestError(409, 'Resolved incidents cannot be reopened');
      if (current.status !== 'open' && current.status !== 'acknowledged') throw new ApiRequestError(409, 'Unexpected incident state');
      const now = Date.now();
      const patch = status === 'acknowledged'
        ? { status, updatedAt:now, acknowledgedAt:now, acknowledgedBy:auth.user.uid }
        : { status, updatedAt:now, resolvedAt:now, resolvedBy:auth.user.uid };
      tx.update(ref, patch);
      return { ...current, status, updatedAt:now,
        ...(status === 'acknowledged' ? { acknowledgedAt:now } : { resolvedAt:now }) };
    });
    return response({ incident });
  } catch (error) {
    return apiFailure(error);
  }
}
export const PUT = change;
export const PATCH = change;
