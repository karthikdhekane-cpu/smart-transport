import { NextRequest,NextResponse } from 'next/server';
import { adminFirestore as db } from '@/lib/firebase-admin';
import { ApiRequestError,apiFailure,authorizeRequest,readApiBody,requireId } from '@/lib/api-auth';
export const dynamic='force-dynamic';
const roles=['student','driver','parent','admin'] as const;
const subjects=['student','driver','parent'];
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const enabled=(profile:FirebaseFirestore.DocumentSnapshot)=>subjects.includes(profile.get('role'))&&profile.get('disabled')!==true&&profile.get('status')!=='disabled';
const visibleName=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim().slice(0,120):'CampBus user';
export async function GET(request:NextRequest){
 const auth=await authorizeRequest(request,roles);if(!auth.ok)return auth.response;
 try{
  const params=request.nextUrl.searchParams;
  if(Array.from(params.keys()).some(key=>key!=='thread')||params.getAll('thread').length>1)throw new ApiRequestError(400,'Invalid chat query');
  const thread=params.has('thread')?requireId(params.get('thread')):null;
  if(auth.user.role!=='admin'&&thread&&thread!==auth.user.uid)throw new ApiRequestError(403,'Not your conversation');
  if(auth.user.role==='admin'&&!thread){
    const result=await db.runTransaction(async tx=>{
      const profiles=await tx.get(db.collection('users').where('role','in',subjects).orderBy('__name__').limit(201));
      // Include existing threads first, even if the corresponding user is outside the profile page.
      const threads=await tx.get(db.collection('supportThreads').orderBy('updatedAt','desc').limit(100));
      const selected=new Map(profiles.docs.filter(enabled).slice(0,200).map(doc=>[doc.id,{uid:doc.id,name:visibleName(doc.get('name')),role:doc.get('role')}]));
      const extra=threads.docs.filter(doc=>!selected.has(doc.id));
      if(extra.length){
        const records=await tx.getAll(...extra.map(doc=>db.collection('users').doc(doc.id)));
        for(const record of records)if(enabled(record))selected.set(record.id,{uid:record.id,name:visibleName(record.get('name')),role:record.get('role')});
      }
      return {contacts:Array.from(selected.values()),hasMore:profiles.size>200,threads:threads.docs.filter(d=>selected.has(d.id)).map(d=>({uid:d.id,updatedAt:d.get('updatedAt')}))};
    },{readOnly:true});return json(result);
  }
  const uid=auth.user.role==='admin'?thread!:auth.user.uid;
  const response=await db.runTransaction(async tx=>{
    const profile=await tx.get(db.collection('users').doc(uid));
    if(!enabled(profile))throw new ApiRequestError(404,'Conversation not found');
    const ref=db.collection('supportThreads').doc(uid);
    const record=await tx.get(ref);
    if(record.exists&&record.get('ownerUid')!==uid)throw new ApiRequestError(409,'Conversation ownership conflict');
    const messages=await tx.get(ref.collection('messages').orderBy('timestamp','desc').limit(101));
    return {contact:{uid,name:visibleName(profile.get('name')),role:profile.get('role')},hasMore:messages.size>100,
      messages:messages.docs.slice(0,100).reverse().map(d=>({id:d.id,senderRole:d.get('senderRole'),senderName:d.get('senderName'),message:d.get('message'),timestamp:d.get('timestamp')}))};
  },{readOnly:true});return json(response);
 }catch(error){return apiFailure(error)}
}
export async function POST(request:NextRequest){
 const auth=await authorizeRequest(request,roles);if(!auth.ok)return auth.response;
 try{
  const body=await readApiBody(request,['thread','message']);
  const uid=auth.user.role==='admin'?requireId(body.thread):auth.user.uid;
  if(auth.user.role!=='admin'&&body.thread!==undefined&&body.thread!==uid)throw new ApiRequestError(403,'Not your conversation');
  if(typeof body.message!=='string'||!body.message.trim()||body.message.trim().length>1000)throw new ApiRequestError(400,'Enter a message of up to 1,000 characters');
  const message=body.message.trim(),timestamp=Date.now();
  const ref=db.collection('supportThreads').doc(uid);
  const item=ref.collection('messages').doc();
  await db.runTransaction(async tx=>{
    const profile=await tx.get(db.collection('users').doc(uid));
    if(!enabled(profile))throw new ApiRequestError(404,'Conversation not found');
    const previous=await tx.get(ref);
    if(previous.exists&&previous.get('ownerUid')!==uid)throw new ApiRequestError(409,'Conversation ownership conflict');
    tx.set(ref,{ownerUid:uid,ownerRole:profile.get('role'),updatedAt:timestamp,...(!previous.exists?{createdAt:timestamp}:{})},{merge:true});
    tx.create(item,{senderUid:auth.user.uid,senderRole:auth.user.role,senderName:auth.user.role==='admin'?'CampBus administrator':visibleName(auth.user.profile.name),message,timestamp});
  });
  return json({id:item.id},201);
 }catch(error){return apiFailure(error)}
}
