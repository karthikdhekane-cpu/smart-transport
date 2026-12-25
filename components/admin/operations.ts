import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { adminNavigation } from './navigation';
export type Stop = {id:string;name:string;lat:number;lng:number;scheduledTime:string|null;order:number};
export type Overview = {
 limit:number;counts:Record<string,number>;
 buses:{id:string;number:string;capacity:number;routeId:string|null;driverId:string|null}[];
 routes:{id:string;name:string;color:string|null;busId:string|null;stops:Stop[]|null;createdAt:number;updatedAt:number}[];
 drivers:{id:string;userId:string;name:string;licenseNumber:string;busId:string|null;createdAt:number;updatedAt:number}[];
 students:{id:string;userId:string;name:string;rollNo:string;busId:string|null}[];
 parents:{id:string;userId:string;name:string;studentIds:string[]|null}[];
 profiles:{id:string;name:string;role:string;disabled:boolean|null;status:string|null;parentId:string|null}[];
 trips:{id:string;busId:string;routeId:string;driverId:string;status:string;startTime:number|null;endTime:number|null;createdAt:number;updatedAt:number}[];
 maintenance:{id:string;busId:string;description:string;dueDate:string;status:string;createdAt:number;updatedAt:number}[];
 schedules:{id:string;routeId:string;day:string;startTime:string;endTime:string;endDayOffset?:number|null;estimatedDurationMinutes?:number|null;status:string;createdAt:number;updatedAt:number}[];
 alerts:{id:string;busId:string;type:string;title:string;message:string;resolved:boolean;severity:string;createdAt:number;updatedAt:number}[];
 attendance:{id:string;busId:string;tripId:string;status:string;timestamp:number}[];
};
export const adminNav = adminNavigation.map(({href,icon,label})=>({href,icon,label}));
export function useOperations(uid?: string | null, view = "summary") {
 const [data,setData]=useState<Overview|null>(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [revision,setRevision]=useState(0);
 const refresh=useCallback(()=>setRevision(n=>n+1),[]);
 useEffect(()=>{
   if (!uid) return;
   let alive=true; setLoading(true);setError('');
   const ctl=new AbortController();
   apiRequest<Overview>('/api/admin/operations?view='+encodeURIComponent(view),{signal:ctl.signal})
     .then(d=>{if(alive){setData(d);setError('');}})
     .catch(e=>{if(alive){setData(null);setError(e instanceof Error?e.message:'Could not load records');}})
     .finally(()=>{if(alive)setLoading(false);});
   return()=>{alive=false;ctl.abort();};
 },[uid,revision,view]);
 return {data,error,loading,refresh};
}
export const perform=(body:Record<string,unknown>)=>apiRequest<{id:string}>('/api/admin/operations',{method:'POST',body});
export const dateLabel=(time:number|null|undefined)=>typeof time==='number'&&Number.isFinite(time)?new Date(time).toLocaleString():'Not recorded';
export const busLabel=(data:Overview,id:string)=>data.buses.find(b=>b.id===id)?.number??id;
export const routeLabel=(data:Overview,id:string)=>data.routes.find(r=>r.id===id)?.name??id;
