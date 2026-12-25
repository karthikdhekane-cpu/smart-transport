import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { ApiRequestError, apiFailure, authorizeRequest, linkedStudentIds, readApiBody, validId } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';
const maxItems = 100;
const noStore = { 'Cache-Control': 'private, no-store' };
type Viewer = { uid: string; role: string; profile: FirebaseFirestore.DocumentData };
type Event = { id: string; type: 'STUDENT_PICKED_UP' | 'STUDENT_DROPPED_OFF' | 'ADMIN_BROADCAST' | 'LOST_FOUND_UPDATE' | 'ROUTE_CHANGED' | 'ASSIGNMENT_CHANGED'; title: string; message: string; timestamp: number; read: boolean };
const receipt = (uid: string, id: string) => db.collection('notificationReceipts').doc(createHash('sha256').update(JSON.stringify([uid,id])).digest('hex'));

async function visibleEvents(tx: FirebaseFirestore.Transaction, viewer: Viewer) {
  const students = db.collection('students');
  let linked: FirebaseFirestore.DocumentSnapshot[];
  if (viewer.role === 'student') {
    const result = await tx.get(students.where('userId','==',viewer.uid).limit(2));
    if (result.size > 1) throw new ApiRequestError(409, 'Conflicting student profile links');
    linked = result.docs;
  } else if (viewer.role === 'parent') {
    const ids = [...new Set(await linkedStudentIds(viewer, tx))];
    if (ids.length > 20) throw new ApiRequestError(409, 'Too many linked student profiles');
    linked = ids.length ? (await tx.getAll(...ids.map(id => students.doc(id)))).filter(s => s.exists) : [];
  } else linked = [];
  const candidates = await Promise.all(linked.map(async student => {
    const name = typeof student.get('name') === 'string' ? student.get('name') : 'Linked student';
    const records = await tx.get(db.collection('attendance').where('studentId','==',student.id).orderBy('timestamp','desc').limit(maxItems));
    return records.docs.flatMap(record => {
      const status = record.get('status'), timestamp = record.get('timestamp');
      if (!validId(record.id) || !Number.isFinite(timestamp) || !['picked_up','dropped_off'].includes(status)) return [];
      const pickup = status === 'picked_up';
      return [{ id: record.id, type: pickup ? 'STUDENT_PICKED_UP' : 'STUDENT_DROPPED_OFF',
        title: pickup ? 'Student Picked Up' : 'Student Dropped Off',
        message: (viewer.role === 'student' ? 'Your attendance was recorded as ' : name + ' was recorded as ') +
          (pickup ? 'picked up.' : 'dropped off.'), timestamp, read: false } as Event];
    });
  }));
  const notices = await tx.get(db.collection('portalNotifications').where('recipientUid','==',viewer.uid).orderBy('timestamp','desc').limit(maxItems));
  const direct = notices.docs.flatMap(record => {
    const type=record.get('type'), title=record.get('title'), message=record.get('message'), timestamp=record.get('timestamp');
    if (!validId(record.id) || !['ADMIN_BROADCAST','LOST_FOUND_UPDATE','ROUTE_CHANGED','ASSIGNMENT_CHANGED'].includes(type) || typeof title !== 'string' ||
        typeof message !== 'string' || !Number.isFinite(timestamp)) return [];
    return [{id:record.id,type,title,message,timestamp,read:false} as Event];
  });
  const events = [...direct,...candidates.flat()].sort((a,b) => b.timestamp-a.timestamp || a.id.localeCompare(b.id)).slice(0,maxItems);
  return { events, linkedCount: linked.length };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student','parent','driver','admin']);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(await db.runTransaction(async tx => {
      const { events, linkedCount } = await visibleEvents(tx, auth.user);
      if (!events.length) return { items: [], linkedCount };
      const receipts = await tx.getAll(...events.map(event => receipt(auth.user.uid,event.id)));
      return { items: events.map((event,i) => ({ ...event, read: receipts[i].get('uid') === auth.user.uid && receipts[i].get('eventId') === event.id })), linkedCount };
    }, {readOnly:true}), {headers:noStore});
  } catch (error) { return apiFailure(error); }
}

export async function PUT(request: NextRequest) {
  const auth = await authorizeRequest(request, ['student','parent','driver','admin']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request, ['ids']);
    if (!Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > maxItems || !body.ids.every(validId))
      throw new ApiRequestError(400, 'Invalid notification ids');
    const ids = [...new Set<string>(body.ids)];
    await db.runTransaction(async tx => {
      const { events } = await visibleEvents(tx, auth.user);
      const visible = new Set(events.map(event => event.id));
      if (ids.some(id => !visible.has(id))) throw new ApiRequestError(403, 'Notification not accessible');
      for (const id of ids) tx.set(receipt(auth.user.uid,id), {uid: auth.user.uid, eventId: id, readAt: Date.now()}, {merge:true});
    });
    return NextResponse.json({success:true}, {headers:noStore});
  } catch (error) { return apiFailure(error); }
}
