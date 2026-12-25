'use client';
import { useEffect, useState } from 'react';
import StudentRecordEditor from '@/components/admin/StudentRecordEditor';
import { useAuth } from '@/lib/auth-context';
import { assignmentApi, busApi, driverApi, routeApi, studentApi } from '@/lib/api-client';

type Stop={id:string;name:string;order:number};
type Item = { id: string; userId?: string; name?: string; number?: string; busId?: string | null; routeId?: string | null; driverId?: string | null; rollNo?: string; licenseNumber?:string; capacity?:number; stops?:Stop[]; pickupStopId?:string|null; pickupRouteId?:string|null };
type Mode = 'route' | 'driver' | 'student';

export default function LiveAssignments({ mode }: { mode: Mode }) {
  const { currentUser, role } = useAuth();
  const uid = currentUser?.uid;
  const [data, setData] = useState<{ uid: string; buses: Item[]; items: Item[]; routes: Item[] } | null>(null);
  const [selected, setSelected] = useState('');
  const [search,setSearch]=useState('');
  const [target, setTarget] = useState('');
  const [pickupStop,setPickupStop]=useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [recordEditor,setRecordEditor]=useState<{uid:string}|null>(null);
  useEffect(() => {
    if (!uid || role !== 'admin') return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const busResult = await busApi.getAll();
        const items = mode === 'route' ? (await routeApi.getAll()).routes :
          mode === 'driver' ? (await driverApi.getAll()).drivers : (await studentApi.getAll()).students;
        const routes=mode==='student'?(await routeApi.getAll()).routes:[];
        if (!disposed) setData({ uid: uid!, buses: busResult.buses, items, routes });
      } catch {
        if (!disposed) { setData(null); setMessage('Assignment data unavailable'); }
      } finally {
        if (!disposed) timer = setTimeout(load, 8_000);
      }
    }
    void load();
    return () => { disposed = true; clearTimeout(timer); };
  }, [uid, role, mode, refresh]);
  const visible = data?.uid === uid && role === 'admin' ? data : null;
  const current = visible?.buses.find(bus => bus.id === selected);
  const subject = visible?.items.find(item => item.id === selected);
  const currentId = mode === 'student' ? subject?.busId : mode === 'route' ? current?.routeId : current?.driverId;
  const routeFor=(busId:string|null|undefined)=>{
    const bus=visible?.buses.find(b=>b.id===busId);
    return visible?.routes.find(r=>r.id===bus?.routeId&&r.busId===busId);
  };
  const targetRoute=mode==='student'?routeFor(target):undefined;
  const targetStops=(targetRoute?.stops??[]).slice().sort((a,b)=>a.order-b.order);
  const assignedStop=(item:Item)=>{
    const route=routeFor(item.busId);
    return route&&route.id===item.pickupRouteId?route.stops?.find(s=>s.id===item.pickupStopId):undefined;
  };
  async function save(clear = false) {
    if (!visible || !selected || (!target && !clear) || busy || (clear && !currentId)) return;
    setBusy(true); setMessage('');
    try {
      if (mode === 'student') await studentApi.update(selected, { busId: clear ? '' : target, pickupStopId: clear||!pickupStop?null:pickupStop, ...(clear||!pickupStop?{}:{pickupRouteId:targetRoute?.id}) });
      else if (mode === 'route') {
        if (clear) await assignmentApi.clearBusAssignments({ busId: selected, routeId: currentId! });
        else await assignmentApi.assignBus({ busId: selected, routeId: target });
      } else if (clear) await assignmentApi.clearDriverAssignment({ busId: selected, driverId: currentId! });
      else await assignmentApi.assignDriver({ busId: selected, driverId: target });
      setMessage('Assignment saved to Firebase'); setTarget(''); setPickupStop(''); setRefresh(value => value + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Assignment could not be saved');
      setRefresh(value => value + 1);
    } finally { setBusy(false); }
  }
  const source = mode === 'student' ? visible?.items : visible?.buses;
  const choices = mode === 'student' ? visible?.buses : visible?.items;
  const itemLabel = (item: Item) => item.name || item.number || item.id;
  const nameFor=(id: string|null|undefined, items: Item[]|undefined)=>items?.find(i=>i.id===id)?itemLabel(items.find(i=>i.id===id)!):'Not assigned';
  const selectSource=(value:string)=>{setSelected(value);const student=mode==='student'?visible?.items.find(i=>i.id===value):undefined;setTarget(student?.busId??'');setPickupStop(student?assignedStop(student)?.id??'':'');setMessage('')};
  const heading=mode==='student'?'Student Management 🎓':mode==='route'?'Bus Assignment 🛻':'Driver Assignment 👨‍✈️';
  return <section className="space-y-6" aria-label={'Live ' + mode + ' assignment'}>
    <div className="flex items-center justify-between gap-3 flex-wrap"><div>
      <h1 className="text-2xl font-black">{heading}</h1>
      <p className="text-gray-400 text-sm mt-1">{mode==='student'?(visible?visible.items.length+' registered students':'Loading students…'):mode==='route'?'Assign buses to routes':'Assign drivers to buses'}</p></div>
      {mode==='student'?<button type="button" className="bg-[#00C853] hover:bg-[#009624] text-black font-bold px-5 py-2.5 rounded-xl text-sm transition-all" onClick={()=>setRecordEditor({uid:''})}>+ Add Student</button>:null}
    </div>
    {mode==='student'&&uid&&role==='admin'&&recordEditor&&<StudentRecordEditor key={uid+':'+recordEditor.uid} adminUid={uid} initialUid={recordEditor.uid} onCancel={()=>setRecordEditor(null)} onSaved={()=>{setRecordEditor(null);setMessage('Student record saved to CampBus.');setRefresh(value=>value+1);}}/>}
    <p role="status" className="text-sm text-gray-400">{message || (!visible ? 'Loading assignments…' : '')}</p>
    {visible&&<>{mode==='student'&&<>
      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name or roll number…" className="w-full glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm" />
      <div className="glass rounded-2xl overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-white/5">{['Student','Roll No','Bus','Stop','Action'].map(h=><th key={h} className="text-left px-4 py-3 text-gray-400 font-medium text-xs">{h}</th>)}</tr></thead><tbody>{visible.items.filter(s=>((s.name??'')+' '+(s.rollNo??'')).toLowerCase().includes(search.toLowerCase())).map(s=><tr key={s.id} className="border-b border-white/5 hover:bg-white/2 transition-colors"><td className="px-4 py-3"><div className="flex items-center gap-3"><div className="w-8 h-8 rounded-full bg-[#00C853]/20 flex items-center justify-center text-sm font-bold text-[#00C853]">{(s.name??'S').charAt(0)}</div><span className="text-white font-medium">{itemLabel(s)}</span></div></td><td className="px-4 py-3 text-gray-400">{s.rollNo??'Not recorded'}</td><td className="px-4 py-3"><span className="glass-green text-[#00C853] text-xs px-2 py-1 rounded-full">{nameFor(s.busId,visible.buses)}</span></td><td className="px-4 py-3 text-gray-400">{assignedStop(s)?.name??'Not assigned'}</td><td className="px-4 py-3"><button className="glass text-gray-400 hover:text-white px-3 py-1 rounded-lg text-xs transition-all" onClick={()=>selectSource(s.id)}>Edit assignment</button>{s.userId&&<button type="button" className="glass text-gray-400 hover:text-white px-3 py-1 rounded-lg text-xs transition-all ml-2" onClick={()=>setRecordEditor({uid:s.userId!})}>Edit record</button>}</td></tr>)}</tbody></table>{!visible.items.length&&<p className="p-8 text-center text-gray-500">No students registered.</p>}</div>
    </>}
    <div className={mode==='student'?'space-y-4':'grid lg:grid-cols-2 gap-6'}>
    {mode!=='student'&&<div className="space-y-3"><h3 className="font-bold text-white">{mode==='route'?'Available Buses':'Buses'}</h3>
    {visible.buses.length?visible.buses.map(bus=><button type="button" key={bus.id} className={`w-full glass rounded-2xl p-4 text-left hover-card cursor-pointer ${selected===bus.id?'border-2 border-[#00C853]':''}`} onClick={()=>selectSource(selected===bus.id?'':bus.id)}>
      <div className="flex items-center justify-between mb-3"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-[#00C853]/20 flex items-center justify-center text-xl">🚌</div><div><div className="font-bold text-white">{itemLabel(bus)}</div></div></div><span className="text-xs px-2 py-1 rounded-full bg-gray-500/20 text-gray-400">{bus.capacity?bus.capacity+' seats':'Capacity not recorded'}</span></div>
      <div className="flex items-center gap-2 text-xs"><span className="text-gray-400">{mode==='route'?'Assigned to:':'Driver:'}</span><span className="text-[#00C853] font-medium">{nameFor(mode==='route'?bus.routeId:bus.driverId,visible.items)}</span></div></button>):<p className="text-gray-400">No registered buses.</p>}
    </div>}
    <div className="glass rounded-2xl p-6 space-y-4"><h3 className="font-bold text-white mb-4">{mode==='driver'?'Driver Assignment':'Assignment Panel'}</h3>
      <label className="block text-sm text-gray-400">Select {mode==='student'?'student':'bus'}<select aria-label={mode==='student'?'Student to assign':'Bus to assign'} className="w-full glass rounded-xl px-4 py-3 mt-2" value={selected} onChange={event=>selectSource(event.target.value)}>
      <option value="">Choose…</option>{source?.map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      {selected?<><p className="text-sm text-gray-400">Current assignment: <span className="text-white font-bold">{nameFor(currentId,choices)}</span></p>
      {mode!=='student'&&<div className="space-y-3 max-h-80 overflow-y-auto">{choices?.map(item=><button key={item.id} type="button" className={`w-full p-4 rounded-xl text-left transition-all ${target===item.id?'bg-[#00C853]/20 border-2 border-[#00C853]':'glass hover:bg-white/5'}`} onClick={()=>setTarget(item.id)}><div className="font-semibold text-white mb-1">{itemLabel(item)}</div><div className="text-xs text-gray-400">{mode==='route'?(item.stops?.length??0)+' stops':item.licenseNumber??'License not recorded'}</div></button>)}</div>}
      <label className="block text-sm text-gray-400">Select {mode==='student'?'bus':mode}<select aria-label={mode==='student'?'New student bus':'New '+mode} className="w-full glass rounded-xl px-4 py-3 mt-2" value={target} onChange={event=>{setTarget(event.target.value);setPickupStop('')}}><option value="">Choose…</option>{choices?.map(item=><option key={item.id} value={item.id}>{itemLabel(item)}</option>)}</select></label>
      {mode==='student'&&<label className="block text-sm text-gray-400">Pickup stop<select aria-label="Pickup stop" disabled={!targetStops.length} className="w-full glass rounded-xl px-4 py-3 mt-2" value={pickupStop} onChange={event=>setPickupStop(event.target.value)}><option value="">Choose a pickup stop…</option>{targetStops.map(stop=><option key={stop.id} value={stop.id}>{stop.name}</option>)}</select>{target&&!targetStops.length&&<span className="block text-xs mt-1">Assign a route with stops to this bus first.</span>}</label>}
      <div className="flex gap-2 flex-wrap"><button className="bg-[#00C853] hover:bg-[#009624] text-black font-bold px-5 py-2.5 rounded-xl text-sm transition-all disabled:opacity-40" disabled={busy||!target||(mode==='student'&&!!pickupStop&&!targetStops.some(s=>s.id===pickupStop))} onClick={()=>void save()}>Save assignment</button><button className="glass rounded-xl px-3 py-2 text-sm disabled:opacity-40" disabled={busy||!currentId} onClick={()=>void save(true)}>Clear current assignment</button></div>
      </>:<div className="flex items-center justify-center h-40 text-gray-500 text-sm">Select a {mode==='student'?'student':'bus'} to view assignment options</div>}
    </div></div>
    {mode!=='student'&&<div className="glass rounded-2xl p-6"><h3 className="font-bold text-white mb-4">{mode==='route'?'Assignment Summary':'Driver Assignment Summary'}</h3><div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">{visible.buses.map(b=><div key={b.id} className="glass rounded-xl p-4"><div className="flex gap-2 items-center mb-2"><span className={`w-3 h-3 rounded-full ${(mode==='route'?b.routeId:b.driverId)?'bg-green-500':'bg-gray-500'}`}/><span className="font-bold text-white">{itemLabel(b)}</span></div><div className="text-xs text-gray-400">{nameFor(mode==='route'?b.routeId:b.driverId,visible.items)}</div></div>)}</div></div>}
    </>}
  </section>;
}
