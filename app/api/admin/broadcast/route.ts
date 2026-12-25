import { NextRequest, NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { ApiRequestError, apiFailure, authorizeRequest, readApiBody, requireId, validId } from '@/lib/api-auth';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const text=(value:unknown,max:number)=>{
 if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new ApiRequestError(400,'Invalid message text');
 return value.trim();
};
export async function GET(request:NextRequest){
 const auth=await authorizeRequest(request,['admin']);if(!auth.ok)return auth.response;
 try{
 const [buses,history]=await Promise.all([db.collection('buses').orderBy('__name__').limit(200).get(),db.collection('adminBroadcasts').orderBy('timestamp','desc').limit(100).get()]);
 return json({buses:buses.docs.map(d=>({id:d.id,number:d.get('number')??d.id})),history:history.docs.map(d=>({id:d.id,title:d.get('title'),message:d.get('message'),timestamp:d.get('timestamp'),recipientCount:d.get('recipientCount'),busIds:d.get('busIds')}))});
 }catch(error){return apiFailure(error)}
}
export async function POST(request:NextRequest){
 const auth=await authorizeRequest(request,['admin']);if(!auth.ok)return auth.response;
 try{
 const body=await readApiBody(request,['busIds','title','message']);
 const title=text(body.title,120),message=text(body.message,1000);
 if(!Array.isArray(body.busIds)||body.busIds.length<1||body.busIds.length>20)throw new ApiRequestError(400,'Choose 1–20 assigned buses');
 const ids=Array.from(new Set(body.busIds.map(requireId)));
 const ref=db.collection('adminBroadcasts').doc(), timestamp=Date.now();
 const count=await db.runTransaction(async tx=>{
   const buses=await tx.getAll(...ids.map(id=>db.collection('buses').doc(id)));
   if(buses.some(b=>!b.exists))throw new ApiRequestError(404,'Bus not found');
   const students=await tx.get(db.collection('students').where('busId','in',ids).limit(251));
   if(students.size>250)throw new ApiRequestError(409,'Choose fewer buses per broadcast');
   const recipients=new Map<string,string>();
   for(const doc of students.docs){if(validId(doc.get('userId'))) recipients.set(doc.get('userId'),'student')}
   const studentIds=students.docs.map(doc=>doc.id);
   for(let i=0;i<studentIds.length;i+=30){
      const parents=await tx.get(db.collection('parents').where('studentIds','array-contains-any',studentIds.slice(i,i+30)).limit(301));
      if(parents.size>300)throw new ApiRequestError(409,'Choose fewer buses per broadcast');
      for(const doc of parents.docs)if(validId(doc.get('userId'))){
        const parentProfile=await tx.get(db.collection('users').doc(doc.get('userId')));
        if((parentProfile.get('parentId')??parentProfile.id)===doc.id)recipients.set(doc.get('userId'),'parent');
      }
   }
   const driverIds=buses.map(bus=>bus.get('driverId')).filter(validId);
   if(driverIds.length){
    const drivers=await tx.getAll(...driverIds.map(id=>db.collection('drivers').doc(id)));
    for(const d of drivers)if(d.exists&&validId(d.get('userId'))&&buses.some(bus=>bus.id===d.get('busId')&&bus.get('driverId')===d.id))recipients.set(d.get('userId'),'driver');
   }
   if(recipients.size>300)throw new ApiRequestError(409,'Choose fewer buses per broadcast');
   const profiles=recipients.size?await tx.getAll(...Array.from(recipients.keys()).map(uid=>db.collection('users').doc(uid))):[];
   const enabled=profiles.filter(p=>p.get('role')===recipients.get(p.id)&&p.get('disabled')!==true&&p.get('status')!=='disabled');
   if(!enabled.length)throw new ApiRequestError(409,'No enabled assigned recipients found');
   tx.create(ref,{title,message,busIds:ids,recipientCount:enabled.length,timestamp,createdBy:auth.user.uid});
   for(const p of enabled){
      // Use the generated broadcast identifier and recipient index; each record is uniquely bound to one UID.
      const notification=db.collection('portalNotifications').doc('broadcast-'+ref.id+'-'+enabled.indexOf(p));
      tx.create(notification,{recipientUid:p.id,type:'ADMIN_BROADCAST',title,message,timestamp,broadcastId:ref.id});
   }
   return enabled.length;
 });
 return json({id:ref.id,recipientCount:count},201);
 }catch(error){return apiFailure(error)}
}
