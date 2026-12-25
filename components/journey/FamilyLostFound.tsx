'use client';
import { useEffect, useState, FormEvent } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api-client';

type Role='student'|'driver'|'admin';
type Report={id:string;item:string;description:string;busId:string;busNumber:string;status:string;createdAt:number;updatedAt:number};
type Result={items:Report[];assignedBus:{id:string;number:string}|null};

export default function FamilyLostFound({role}:{role:Role}) {
  const {currentUser,role:verifiedRole}=useAuth();
  const uid=role===verifiedRole?currentUser?.uid:undefined;
  const [snapshot,setSnapshot]=useState<{uid:string;data:Result}|null>(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [item,setItem]=useState('');
  const [description,setDescription]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const [showForm,setShowForm]=useState(false);
  useEffect(()=>{
    if (!uid) return;
    let disposed=false,timer:ReturnType<typeof setTimeout>,controller:AbortController;
    async function pull(){
      controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),8000);
      try {
        const data=await apiRequest<Result>('/api/lost-found',{signal:controller.signal});
        if(!disposed){setSnapshot({uid:uid!,data});setError('');}
      }catch{
        if(!disposed){setSnapshot(null);setError('Lost & found unavailable. Reconnecting…');}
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
      setItem('');setDescription('');setShowForm(false);setNotice('Report saved. Your transport administrator and assigned driver can review it.');setRevision(n=>n+1);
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

  return <div className="space-y-6">
    <div className="flex items-center justify-between flex-wrap gap-3"><div><h1 className="text-2xl font-black">Lost & Found 📦</h1><p className="text-gray-400 text-sm mt-1">Report or track lost items on college buses</p></div>
    <button onClick={()=>setShowForm(!showForm)} className="bg-[#00C853] hover:bg-[#009624] text-black font-bold px-5 py-2.5 rounded-xl transition-all text-sm">+ Report Item</button></div>
    {error&&<p role="alert" className="text-red-700">{error}</p>}{notice&&<div role="status" className="glass-green rounded-xl p-4 flex items-center gap-3 notif-slide"><span className="text-2xl">✅</span><p className="text-[#00C853] font-semibold">{notice}</p></div>}
    {!data&&!error&&<p role="status">Loading reports…</p>}
    {showForm&&<div className="glass rounded-2xl p-6 animate-slide-up"><h3 className="font-bold mb-4">Report Lost Item</h3><form onSubmit={report} className="space-y-4">
    <label className="text-sm text-gray-400 mb-1.5 block">Item name<input value={item} onChange={e=>setItem(e.target.value)} maxLength={100} required className="w-full glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm" placeholder="e.g. Blue Backpack"/></label>
    <div><label className="text-sm text-gray-400 mb-1.5 block">Bus</label><p className="w-full glass rounded-xl px-4 py-3 text-sm">{data?.assignedBus?.number??'No assigned bus. Contact your transport administrator.'}</p></div>
    <label className="text-sm text-gray-400 mb-1.5 block">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1000} rows={3} className="w-full glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm resize-none" placeholder="Describe the item..."/></label>
    <p className="text-xs text-gray-500">Avoid sensitive personal information.</p><div className="flex gap-3"><button type="submit" disabled={busy||!data?.assignedBus} className="flex-1 bg-[#00C853] text-black font-bold py-3 rounded-xl text-sm disabled:opacity-50">Submit report</button><button type="button" onClick={()=>setShowForm(false)} className="glass text-gray-400 px-6 py-3 rounded-xl text-sm">Cancel</button></div>
    </form></div>}
    <ul className="space-y-3" aria-label="Lost item reports">{data?.items.map(item=><li key={item.id} className="glass rounded-2xl p-5 hover-card"><div className="flex items-start justify-between gap-4 flex-wrap"><div className="flex items-start gap-4 min-w-0"><div className="w-12 h-12 shrink-0 glass rounded-xl flex items-center justify-center text-2xl">📦</div><div className="min-w-0"><h4 className="font-bold text-white break-words">{item.item}</h4><p className="text-gray-400 text-sm mt-0.5 break-words">{item.description}</p><div className="flex items-center gap-3 mt-2 text-xs text-gray-500 flex-wrap"><span>🚌 {item.busNumber}</span><span>📅 {new Date(item.createdAt).toLocaleDateString()}</span></div></div></div><span className={`text-xs font-bold px-3 py-1.5 rounded-full glass ${item.status==='found'?'text-[#00C853]':item.status==='reported'?'text-[#FFD700]':'text-gray-400'}`}>Status: {item.status}</span></div></li>)}</ul>
    {data&&!data.items.length&&<p className="glass rounded-2xl p-5">No lost item reports.</p>}
  </div>;
}
