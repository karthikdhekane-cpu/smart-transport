'use client';
import { useEffect, useState, FormEvent } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api-client';

type Role='student'|'driver'|'admin';
type Report={id:string;item:string;description:string;busId:string;busNumber:string;status:string;createdAt:number;updatedAt:number};
type Result={items:Report[];assignedBus:{id:string;number:string}|null};

export default function LiveLostFoundPage({role}:{role:Role}) {
  const {currentUser,role:verifiedRole}=useAuth();
  const uid=role===verifiedRole?currentUser?.uid:undefined;
  const [snapshot,setSnapshot]=useState<{uid:string;data:Result}|null>(null);
  const [error,setError]=useState('');
  const [loadError,setLoadError]=useState(false);
  const [notice,setNotice]=useState('');
  const [item,setItem]=useState('');
  const [description,setDescription]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if (!uid) return;
    let disposed=false,timer:ReturnType<typeof setTimeout>,controller:AbortController;
    async function pull(){
      controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),8000);
      try {
        const data=await apiRequest<Result>('/api/lost-found',{signal:controller.signal});
        if(!disposed){setSnapshot({uid:uid!,data});setLoadError(false);}
      }catch{
        if(!disposed){setSnapshot(null);setLoadError(true);}
      }finally{
        clearTimeout(timeout);
        if(!disposed) timer=setTimeout(pull,7000);
      }
    }
    void pull();
    return ()=>{disposed=true;clearTimeout(timer);controller?.abort();};
  },[uid,revision]);
  const data=uid===snapshot?.uid?snapshot?.data:null;
  async function report(e:FormEvent){
    e.preventDefault();
    if(!data?.assignedBus || busy) return;
    setBusy(true);setError('');setNotice('');
    try {
      await apiRequest('/api/lost-found',{method:'POST',body:{item,description}});
      setItem('');setDescription('');setNotice('Report saved. Your transport administrator and assigned driver can review it.');setRevision(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:'Could not submit report');}
    finally{setBusy(false);}
  }
  async function change(id:string,status:string){
    if(busy) return;
    setBusy(true);setError('');setNotice('');
    try {
      await apiRequest('/api/lost-found',{method:'PUT',body:{id,status}});
      setNotice('Report updated');setRevision(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:'Could not update report');}
    finally{setBusy(false);}
  }
  return <section className="space-y-4">
    <h1 className="text-2xl font-bold">Lost &amp; Found</h1>
    <p className="text-sm text-slate-600">{role==='student'?'Report items lost on your assigned bus and track their recovery.':'Review reports within your authorized transport scope and update recovery status.'}</p>
    {error&&<p role="alert" className="text-red-700">{error}</p>}{notice&&<p role="status" className="text-green-800">{notice}</p>}
    {loadError&&<div className="glass rounded-xl p-5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between" role="alert"><div><h2 className="font-semibold text-slate-800">Couldn’t load lost &amp; found</h2><p className="text-sm text-slate-500 mt-1">Reports are temporarily unavailable. Try again in a moment.</p></div><button type="button" onClick={()=>setRevision(n=>n+1)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#047857] hover:bg-[#ecfdf5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2">Retry</button></div>}
    {!data&&!loadError&&!error&&<p role="status" className="text-sm text-slate-500">Loading reports…</p>}
    {data&&role==='student'&&<form onSubmit={report} className="glass p-5 rounded-xl space-y-3">
      <h2 className="font-semibold">Report lost item</h2>
      <label className="block text-sm font-semibold">Assigned bus<select aria-label="Bus for this report" key={data.assignedBus?.id??'unassigned'} defaultValue={data.assignedBus?.id??''} disabled={busy||!data.assignedBus} className="border rounded-lg p-2.5 mt-1 block w-full disabled:bg-slate-100 disabled:text-slate-500">{data.assignedBus?<option value={data.assignedBus.id}>{data.assignedBus.number}</option>:<option value="">No assigned bus</option>}</select></label>
      <p className="text-xs text-slate-500">{data.assignedBus?'Your assigned bus is selected automatically.':'No assigned bus. Contact your transport administrator before submitting a report.'}</p>
      <label className="block">Item name<input className="border rounded p-2 block w-full" value={item} onChange={e=>setItem(e.target.value)} maxLength={100} required/></label>
      <label className="block">Description<textarea className="border rounded p-2 block w-full" value={description} onChange={e=>setDescription(e.target.value)} maxLength={1000} rows={3}/></label>
      <p className="text-sm text-slate-500">Avoid sensitive personal information in your description.</p>
      <button disabled={busy||!data.assignedBus} className="btn-primary disabled:opacity-50" type="submit">Submit report</button>
    </form>}
    {data&&data.items.length===0&&<div className="glass rounded-xl p-5"><h2 className="font-semibold text-slate-800">No lost item reports.</h2><p className="text-sm text-slate-500 mt-1">{role==='student'?'Your submitted reports will appear here.':'New reports will appear here when submitted.'}</p></div>}
    <ul aria-label="Lost item reports" className="space-y-3">{data?.items.map(report=><li key={report.id} className="glass rounded-xl p-5 space-y-2">
      <h2 className="font-bold">{report.item}</h2><p>{report.description}</p><p>Bus: {report.busNumber}</p>
      <p>Status: <strong>{report.status}</strong></p><p className="text-xs text-slate-600">Reported {new Date(report.createdAt).toLocaleString()}</p>
      {role!=='student'&&report.status==='reported'&&<button disabled={busy} className="btn-primary" onClick={()=>void change(report.id,'found')}>Mark found</button>}
      {role!=='student'&&report.status==='found'&&<button disabled={busy} className="btn-primary" onClick={()=>void change(report.id,'returned')}>Mark returned</button>}
    </li>)}</ul>
  </section>;
}
