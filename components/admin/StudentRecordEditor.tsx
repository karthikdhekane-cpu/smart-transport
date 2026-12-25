'use client';
import {useState} from 'react';
import {useOperations} from './operations';
import TransportProfileForm from './TransportProfileForm';

export default function StudentRecordEditor({adminUid,initialUid,onCancel,onSaved}:{
 adminUid:string;initialUid:string;onCancel:()=>void;onSaved:()=>void;
}){
 const{data,error,loading,refresh}=useOperations(adminUid,'students');
 const[busy,setBusy]=useState(false);const[issue,setIssue]=useState('');
 async function run(fn:()=>Promise<unknown>){
   setBusy(true);setIssue('');
   try{await fn();return true;}catch(e){setIssue(e instanceof Error?e.message:'Operation failed');return false;}finally{setBusy(false);}
 }
 return <div className="space-y-3">
   {issue&&<p role="alert" className="text-red-500 text-sm">{issue}</p>}
   {error&&<div className="glass rounded-xl p-4"><p role="alert" className="text-red-500">{error}</p><div className="flex gap-3 mt-2"><button type="button" className="glass rounded-xl px-3 py-2" onClick={refresh}>Retry</button><button type="button" className="glass rounded-xl px-3 py-2" onClick={onCancel}>Cancel</button></div></div>}
   {loading&&!data&&<div className="glass rounded-xl p-4 flex items-center justify-between gap-3"><p role="status">Loading student profiles…</p><button type="button" className="glass rounded-xl px-3 py-2" onClick={onCancel}>Cancel</button></div>}
   {data&&<TransportProfileForm data={data} role="student" run={run} busy={busy} initialUid={initialUid} onCancel={onCancel} onSaved={onSaved}/>}
 </div>;
}
