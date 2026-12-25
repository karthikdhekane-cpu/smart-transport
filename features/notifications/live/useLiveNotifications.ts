'use client';
import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { auth } from '@/lib/firebase';
import { apiRequest } from '@/lib/api-client';

export type NotificationRole = 'student' | 'parent' | 'driver' | 'admin';
export type LiveNotification = {
  id:string; type:'STUDENT_PICKED_UP'|'STUDENT_DROPPED_OFF'|'ADMIN_BROADCAST'|'LOST_FOUND_UPDATE'|'ROUTE_CHANGED'|'ASSIGNMENT_CHANGED';
  title:string; message:string; timestamp:number; read:boolean;
};
type Result = {items:LiveNotification[]; linkedCount:number};
type Snapshot={result:Result|null;error:string;loading:boolean};
type Entry={snapshot:Snapshot;listeners:Set<(snapshot:Snapshot)=>void>;timer?:ReturnType<typeof setTimeout>;
  controller?:AbortController;running:boolean;key:string;uid:string;readOverrides:Set<string>};
const stores=new Map<string,Entry>();
const empty:Snapshot={result:null,error:'',loading:true};
function publish(entry:Entry,snapshot:Snapshot){
  entry.snapshot=snapshot;
  entry.listeners.forEach(listener=>listener(snapshot));
}
async function pull(entry:Entry) {
  if(entry.running||!entry.listeners.size||auth.currentUser?.uid!==entry.uid) return;
  clearTimeout(entry.timer);
  entry.running=true;
  const controller=new AbortController();
  entry.controller=controller;
  const timeout=setTimeout(()=>controller.abort(),8000);
  try {
    const result=await apiRequest<Result>('/api/notifications',{signal:controller.signal});
    if(stores.get(entry.key)===entry&&auth.currentUser?.uid===entry.uid){
      for(const item of result.items) if(item.read) entry.readOverrides.delete(item.id);
      publish(entry,{result:{...result,items:result.items.map(item=>entry.readOverrides.has(item.id)?{...item,read:true}:item)},error:'',loading:false});
    }
  }catch{
    if(stores.get(entry.key)===entry)
      publish(entry,{result:null,error:'Notifications unavailable. Reconnecting…',loading:false});
  }finally{
    clearTimeout(timeout);
    entry.running=false;
    if(entry.listeners.size && stores.get(entry.key)===entry)
      entry.timer=setTimeout(()=>void pull(entry),10000);
  }
}
export function useLiveNotifications(role:NotificationRole,enabled=true) {
  const {currentUser,role:verifiedRole,roleLoaded}=useAuth();
  const uid=enabled&&verifiedRole===role?currentUser?.uid:undefined;
  const key=uid?JSON.stringify([uid,role]):'';
  const [state,setState]=useState<{key:string;snapshot:Snapshot}>({key:'',snapshot:empty});
  useEffect(()=>{
    if(!uid) return;
    let entry=stores.get(key);
    if(!entry){
      entry={snapshot:empty,listeners:new Set(),running:false,key,uid,readOverrides:new Set()};
      stores.set(key,entry);
    }
    const listener=(snapshot:Snapshot)=>setState({key,snapshot});
    entry.listeners.add(listener);
    listener(entry.snapshot);
    if(entry.listeners.size===1) void pull(entry);
    const current=entry;
    return ()=>{
      current.listeners.delete(listener);
      if(!current.listeners.size){
        clearTimeout(current.timer);
        current.controller?.abort();
        stores.delete(key);
      }
    };
  },[uid,key]);
  const refresh=useCallback(()=>{
    const entry=stores.get(key);
    if(entry) void pull(entry);
  },[key]);
  const snapshot=state.key===key?state.snapshot:empty;
  const items=uid?snapshot.result?.items??[]:[];
  const mark=async(id:string|string[])=>{
    if(!uid || auth.currentUser?.uid!==uid) return;
    const ids=Array.isArray(id)?id:[id];
    if(!ids.length) return;
    const entry=stores.get(key);
    try{
      await apiRequest('/api/notifications',{method:'PUT',body:{ids}});
      if(entry&&stores.get(key)===entry&&entry.snapshot.result){
        ids.forEach(id=>entry.readOverrides.add(id));
        publish(entry,{result:{...entry.snapshot.result,items:entry.snapshot.result.items.map(item=>ids.includes(item.id)?{...item,read:true}:item)},error:'',loading:false});
        // A pre-existing read poll might have captured earlier state; ask for a fresh snapshot after it finishes.
        setTimeout(()=>{if(stores.get(key)===entry) void pull(entry);},500);
      }
    }catch{
      if(entry&&stores.get(key)===entry) publish(entry,{...entry.snapshot,error:'Could not update read status. Please retry.'});
    }
  };
  return {items,loading:!roleLoaded|| (!!uid&&snapshot.loading),error:uid?snapshot.error:'',linkedCount:snapshot.result?.linkedCount,
    unreadCount:items.filter(item=>!item.read).length,mark,markAll:()=>mark(items.filter(item=>!item.read).map(item=>item.id)),refresh};
}
