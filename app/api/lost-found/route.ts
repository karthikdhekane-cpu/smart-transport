import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { ApiRequestError, apiFailure, assignedBusIds, authorizeRequest, readApiBody, requireId, validId } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const reports = db.collection('lostFoundReports');
const statuses = ['reported','found','returned'] as const;
type Viewer = {uid:string; role:'student'|'driver'|'admin'|'parent'; profile:FirebaseFirestore.DocumentData};
const label = (value:unknown) => typeof value === 'string' ? value : '';
async function studentBus(tx: FirebaseFirestore.Transaction, user: Viewer) {
  const matches = await tx.get(db.collection('students').where('userId','==',user.uid).limit(2));
  if (matches.size > 1) throw new ApiRequestError(409,'Conflicting student profiles');
  const student = matches.docs[0];
  const id = student?.get('busId');
  const bus = validId(id) ? await tx.get(db.collection('buses').doc(id)) : null;
  return bus?.exists ? {id:bus.id, number: label(bus.get('number')) || bus.id, studentId:student.id} : null;
}
function project(record:FirebaseFirestore.DocumentSnapshot) {
  return {id:record.id, item:label(record.get('item')), description:label(record.get('description')),
    busId:label(record.get('busId')), busNumber:label(record.get('busNumber')),
    status:label(record.get('status')), createdAt:record.get('createdAt'), updatedAt:record.get('updatedAt')};
}

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request,['student','driver','admin']);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(await db.runTransaction(async tx => {
      const user = auth.user;
      if (user.role === 'student') {
        const bus = await studentBus(tx,user);
        const result = await tx.get(reports.where('ownerUid','==',user.uid).orderBy('createdAt','desc').limit(100));
        return {items:result.docs.map(project), assignedBus: bus ? {id:bus.id, number:bus.number} : null};
      }
      if (user.role === 'driver') {
        const [id] = await assignedBusIds(user,tx);
        if (!id) return {items:[], assignedBus:null};
        const result = await tx.get(reports.where('busId','==',id).orderBy('createdAt','desc').limit(100));
        const bus = await tx.get(db.collection('buses').doc(id));
        return {items:result.docs.map(project),assignedBus:{id,number:label(bus.get('number')) || id}};
      }
      const result = await tx.get(reports.orderBy('createdAt','desc').limit(100));
      return {items:result.docs.map(project),assignedBus:null};
    },{readOnly:true}),{headers});
  } catch(error) { return apiFailure(error); }
}

export async function POST(request:NextRequest) {
  const auth = await authorizeRequest(request,['student']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request,['item','description']);
    const item = typeof body.item === 'string' ? body.item.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!item || item.length > 100 || description.length > 1000 || typeof body.description !== 'string')
      throw new ApiRequestError(400,'Enter an item name (100 characters maximum) and description (1000 maximum)');
    const ref = reports.doc();
    await db.runTransaction(async tx => {
      const bus = await studentBus(tx,auth.user);
      if (!bus) throw new ApiRequestError(409,'No assigned bus; contact your transport administrator');
      const pending = await tx.get(reports.where('ownerUid','==',auth.user.uid).where('status','==','reported').limit(21));
      if (pending.size >= 20) throw new ApiRequestError(409,'Resolve existing open reports before submitting more');
      const timestamp = Date.now();
      tx.create(ref,{ownerUid:auth.user.uid, ownerStudentId:bus.studentId, busId:bus.id,busNumber:bus.number,
        item,description,status:'reported',createdAt:timestamp,updatedAt:timestamp});
    });
    return NextResponse.json({id:ref.id},{status:201,headers});
  } catch(error) {return apiFailure(error);}
}

export async function PUT(request:NextRequest) {
  const auth = await authorizeRequest(request,['driver','admin']);
  if (!auth.ok) return auth.response;
  try {
    const body = await readApiBody(request,['id','status']);
    const id = requireId(body.id);
    if (body.status !== 'found' && body.status !== 'returned') throw new ApiRequestError(400,'Invalid report status');
    await db.runTransaction(async tx => {
      const ref=reports.doc(id), record=await tx.get(ref);
      if (!record.exists) throw new ApiRequestError(404,'Report not found');
      if (auth.user.role === 'driver') {
        const buses=await assignedBusIds(auth.user,tx);
        if (!buses.includes(record.get('busId'))) throw new ApiRequestError(404,'Report not found');
      }
      const index=statuses.indexOf(record.get('status'));
      if (index < 0 || statuses[index+1] !== body.status) throw new ApiRequestError(409,'Report status changed; refresh and retry');
      const timestamp = Date.now();
      tx.update(ref,{status:body.status,updatedAt:timestamp,updatedBy:auth.user.uid});
      const owner=record.get('ownerUid');
      if (typeof owner === 'string' && owner) {
        const notice=db.collection('portalNotifications').doc('lostfound-' + id + '-' + body.status);
        tx.set(notice,{recipientUid:owner,type:'LOST_FOUND_UPDATE',title:body.status === 'found' ? 'Lost item found' : 'Lost item returned',
          message:'Your reported item "' + label(record.get('item')) + '" was marked ' + body.status + '.',timestamp});
      }

    });
    return NextResponse.json({success:true},{headers});
  } catch(error) {return apiFailure(error);}
}
