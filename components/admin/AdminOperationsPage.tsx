'use client';
import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { useAuth } from '@/lib/auth-context';
import { busApi } from '@/lib/api-client';
import { newOperationId } from '@/lib/operation-id';
import { getDrivingRoute, loadGoogleMaps } from '@/features/gps-tracking/components/live/googleMaps';
import { scheduleRouteKey } from '@/lib/campus-route';
import { WEEKDAYS, estimateMinutes, plannedWindow, windowLabel } from '@/lib/schedule-window';
import RouteStopMapPicker from './RouteStopMapPicker';
import TransportProfileForm from './TransportProfileForm';
import { adminNav, useOperations, perform, dateLabel, busLabel, routeLabel, type Overview, type Stop } from './operations';

const field='w-full glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm';
const button='bg-[#00C853] hover:bg-[#009624] text-black font-bold px-5 py-2.5 rounded-xl text-sm transition-all disabled:opacity-50';
const card='glass rounded-2xl p-6 space-y-4 hover-card';
function Title({title,description}:{title:string;description:string}){return <header><h1 className="text-2xl font-black">{title}</h1><p className="text-gray-400 text-sm mt-1">{description}</p></header>}
function Table({headers,rows,empty}:{headers:string[];rows:ReactNode[][];empty:string}) {return <div className="overflow-x-auto">{rows.length?<table className="w-full text-left text-sm"><thead><tr>{headers.map(h=><th className="px-3 py-3 font-semibold text-gray-400" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr className="border-t border-gray-500/20" key={i}>{row.map((cell,j)=><td className="px-3 py-3 whitespace-normal" key={j}>{cell}</td>)}</tr>)}</tbody></table>:<p className="text-sm text-gray-400 py-5">{empty}</p>}</div>}
function Section({title,children}:{title:string;children:ReactNode}){return <section className={card}><h2 className="font-bold text-white">{title}</h2>{children}</section>}
function Input({label,...rest}:React.InputHTMLAttributes<HTMLInputElement>&{label:string}){return <label className="block text-sm">{label}<input className={field} {...rest}/></label>}
function Select({label,children,...rest}:React.SelectHTMLAttributes<HTMLSelectElement>&{label:string}){return <label className="block text-sm">{label}<select aria-label={label} className={field} {...rest}>{children}</select></label>}
type Run=(fn:()=>Promise<unknown>)=>Promise<boolean>;

export type RecordSection='overview'|'bus'|'parent';
const recordHeadings:Record<RecordSection,[string,string]>={
 overview:['Transport Setup ⚙️','Overview of registered buses and linked transport records. Use Transport Setup for bus registration and parent links; manage drivers and students in their own pages.'],
 bus:['Register Bus 🚌','Register a physical bus and its seating capacity.'],
 parent:['Link Parent Record 👨‍👩‍👧','Connect an existing authenticated parent account to the administrator-selected students.'],
};
function BusRecordsTable({data}:{data:Overview}){
 return <Table headers={['Bus','Capacity','Route','Driver record']} rows={data.buses.map(b=>[b.number,b.capacity,b.routeId?routeLabel(data,b.routeId):'Unassigned',data.drivers.find(d=>d.id===b.driverId)?.name??'Unassigned'])} empty="No vehicles registered."/>;
}
function ProfileRecordsTable({data,role}:{data:Overview;role?:'student'|'driver'|'parent'}){
 return <Table headers={['Profile','Role','Transport record']} rows={data.profiles.filter(p=>role?p.role===role:p.role!=='admin').map(p=>[p.name||p.id,p.role,(p.role==='student'?data.students:p.role==='driver'?data.drivers:data.parents).some(r=>r.userId===p.id)?'Linked':'Not linked'])} empty="No transport user profiles found."/>;
}
function BusRegistration({data,run,busy}:{data:Overview;run:Run;busy:boolean}){
 const [number,setNumber]=useState(''); const [capacity,setCapacity]=useState('');
 return <Section title="Register a physical bus"><form className="grid gap-3 sm:grid-cols-3 items-end" onSubmit={async e=>{e.preventDefault();if(await run(()=>busApi.create({number,capacity:Number(capacity)}))){setNumber('');setCapacity('')}}}>
 <Input label="Bus number / registration" required maxLength={120} value={number} onChange={e=>setNumber(e.target.value)}/><Input label="Seating capacity" required type="number" min={1} max={250} value={capacity} onChange={e=>setCapacity(e.target.value)}/><button className={button} disabled={busy}>Register bus</button></form>
 <BusRecordsTable data={data}/></Section>;
}
function Records({data,run,busy,section}:{data:Overview;run:Run;busy:boolean;section:RecordSection}) {
 if(section==='bus') return <BusRegistration data={data} run={run} busy={busy}/>;
 if(section==='parent') return <><TransportProfileForm data={data} run={run} busy={busy} role="parent"/><Section title="Linked parent profiles"><ProfileRecordsTable data={data} role="parent"/></Section></>;
 return <><Section title="Registered buses"><BusRecordsTable data={data}/></Section><Section title="Linked transport profiles"><ProfileRecordsTable data={data}/></Section></>;
}

type DraftStop={id:string;name:string;lat:string;lng:string;scheduledTime:string|null};
const newStop=():DraftStop=>({id:newOperationId(),name:'',lat:'',lng:'',scheduledTime:null});
const hasLocation=(s:DraftStop)=>!!s.lat.trim()&&!!s.lng.trim()&&Number.isFinite(Number(s.lat))&&Number.isFinite(Number(s.lng))&&Math.abs(Number(s.lat))<=90&&Math.abs(Number(s.lng))<=180;
function Routes({data,run,busy}:{data:Overview;run:Run;busy:boolean}){
 const [selected,setSelected]=useState('');const [name,setName]=useState('');const [color,setColor]=useState('#059669');const [stops,setStops]=useState<DraftStop[]>([]);const [mapStopId,setMapStopId]=useState<string|null>(null);
 const select=(id:string)=>{setMapStopId(null);setSelected(id);const route=data.routes.find(r=>r.id===id);setName(route?.name??'');setColor(route?.color&&/^#[0-9a-f]{6}$/i.test(route.color)?route.color:'#059669');setStops((route?.stops??[]).map(s=>({id:s.id,name:s.name,lat:String(s.lat),lng:String(s.lng),scheduledTime:s.scheduledTime})))};
 const edit=(i:number,key:keyof DraftStop,value:string)=>setStops(prev=>prev.map((s,index)=>index===i?{...s,[key]:value}:s));
 const pick=(id:string,point:{lat:number;lng:number})=>setStops(prev=>prev.map(s=>s.id===id?{...s,lat:point.lat.toFixed(6),lng:point.lng.toFixed(6)}:s));
 const useName=(id:string,value:string)=>setStops(prev=>prev.map(s=>s.id===id?{...s,name:value.slice(0,120)}:s));
 const save=async(e:FormEvent)=>{e.preventDefault();if(mapStopId||!stops.length||!stops.every(hasLocation))return;if(await run(()=>perform({action:'save_route',...(selected?{id:selected}:{}),name,color,stops:stops.map((s,index)=>({...s,lat:Number(s.lat),lng:Number(s.lng),order:index}))})))select('');};
 return <><div className="grid lg:grid-cols-2 gap-4">{data.routes.map(r=><article key={r.id} aria-label={r.name} className="glass rounded-2xl p-6 hover-card"><div className="flex items-center justify-between mb-4"><div className="flex items-center gap-3"><div className="w-3 h-3 rounded-full" style={{background:r.color??'#64748b'}}/><div><h3 className="font-bold text-white">{r.name}</h3><p className="text-xs text-gray-400">{r.busId?busLabel(data,r.busId):'Not assigned'}</p></div></div><span className="glass-green text-[#00C853] text-xs px-3 py-1 rounded-full">{r.busId?'Assigned':'Unassigned'}</span></div><div className="grid grid-cols-3 gap-3 mb-4"><div className="glass rounded-xl p-3 text-center"><p className="text-lg font-black neon-text">{r.stops?.length??0}</p><p className="text-xs text-gray-500">Stops</p></div><div className="glass rounded-xl p-3 text-center"><p className="text-sm font-bold text-white">{r.busId?'Assigned':'None'}</p><p className="text-xs text-gray-500">Bus</p></div><div className="glass rounded-xl p-3 text-center"><p className="text-sm font-bold text-white">—</p><p className="text-xs text-gray-500">Estimated duration</p></div></div><button className="w-full glass text-gray-400 hover:text-white py-2 rounded-xl text-xs transition-all" onClick={()=>select(r.id)}>Edit route</button></article>)}</div>{!data.routes.length&&<p className="glass rounded-2xl p-8 text-center text-gray-500">No routes registered.</p>}
 <Section title={selected?'Edit route and real stops':'Create route and stops'}>
 <form className="space-y-4" onSubmit={save}><Select label="Route" value={selected} onChange={e=>select(e.target.value)}><option value="">Create new route</option>{data.routes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</Select><Input label="Route name" required value={name} onChange={e=>setName(e.target.value)}/><label className="block text-sm">Map color<div className="glass rounded-xl px-4 py-2 flex gap-3 items-center"><input aria-label="Map color" type="color" className="w-12 h-9 p-0 rounded-lg border border-gray-300 cursor-pointer shrink-0 overflow-hidden [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-moz-color-swatch]:border-0" style={{backgroundColor:color}} value={color} onChange={e=>setColor(e.target.value)}/></div></label>
 <p className="text-sm text-gray-400">Pick on map, search or position the red pin, then Use This Location. Arrival estimates are calculated automatically after the driver starts a trip and shares GPS.</p>
 {stops.map((s,i)=><div key={s.id} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_auto_auto] items-end border border-gray-500/20 rounded-lg p-3"><Input label={'Stop '+(i+1)} required value={s.name} onChange={e=>edit(i,'name',e.target.value)}/><div className="flex flex-col gap-1"><button type="button" aria-label={'Pick stop '+(i+1)+' on map'} aria-pressed={mapStopId===s.id} className={mapStopId===s.id?'bg-[#059669] text-white rounded-xl px-3 py-2 text-sm font-semibold':'glass text-[#059669] rounded-xl px-3 py-2 text-sm font-semibold'} onClick={()=>setMapStopId(s.id)}>📍 Pick on map</button><span className={hasLocation(s)?'text-[#059669] text-xs text-center':'text-gray-500 text-xs text-center'} aria-label={'Stop '+(i+1)+' location status'}>{hasLocation(s)?'Location selected':'Select a location'}</span></div><button type="button" className="text-red-500 text-sm pb-2" onClick={()=>{if(mapStopId===s.id)setMapStopId(null);setStops(prev=>prev.filter((_,index)=>index!==i));}}>Remove stop</button></div>)}
 <div className="flex gap-3"><button type="button" className="underline" onClick={()=>setStops(prev=>[...prev,newStop()])} disabled={stops.length>=100}>Add stop</button><button className={button} disabled={busy||!!mapStopId||!stops.length||!stops.every(hasLocation)}>Save route</button></div></form>
 {mapStopId&&stops.some(s=>s.id===mapStopId)&&<RouteStopMapPicker selectedId={mapStopId} stops={stops} routeName={name} color={color} onPick={pick} onUseName={useName} onClose={()=>setMapStopId(null)}/>}
 </Section></>;
}
function Maintenance({data,run,busy}:{data:Overview;run:Run;busy:boolean}){
 const[busId,setBus]=useState('');const[description,setDescription]=useState('');const[dueDate,setDate]=useState('');
 return <><div className="grid grid-cols-2 lg:grid-cols-5 gap-4">{[{l:'Total Records',v:data.counts.maintenanceRecords,c:'glass-green'},{l:'Scheduled',v:data.maintenance.filter(m=>m.status==='scheduled').length,c:'glass-gold'},{l:'In Progress',v:data.maintenance.filter(m=>m.status==='in_progress').length,c:'glass-gold'},{l:'Completed',v:data.maintenance.filter(m=>m.status==='completed').length,c:'glass-green'},{l:'Cancelled',v:data.maintenance.filter(m=>m.status==='cancelled').length,c:'glass'}].map(c=><div key={c.l} className={c.c+' rounded-2xl p-4 hover-card'}><div className="text-2xl font-black neon-text">{c.v}</div><div className="text-xs text-gray-400">{c.l}</div></div>)}</div><Section title="Schedule Maintenance"><form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(await run(()=>perform({action:'create_maintenance',busId,description,dueDate})))setDescription('')}}><Select label="Bus" required value={busId} onChange={e=>setBus(e.target.value)}><option value="">Choose bus</option>{data.buses.map(b=><option key={b.id} value={b.id}>{b.number}</option>)}</Select><Input label="Maintenance description" required value={description} maxLength={500} onChange={e=>setDescription(e.target.value)}/><Input label="Due date" type="date" required value={dueDate} onChange={e=>setDate(e.target.value)}/><button className={button} disabled={busy||!data.buses.length}>Create maintenance record</button></form></Section><Section title="Upcoming and recorded maintenance"><Table headers={['Bus','Work','Due date','Status']} rows={data.maintenance.map(r=>[busLabel(data,r.busId),r.description,r.dueDate,<select key={r.id} aria-label={'Maintenance status '+r.id} value={r.status} className={field} disabled={busy} onChange={e=>void run(()=>perform({action:'update_maintenance',id:r.id,status:e.target.value}))}>{['scheduled','in_progress','completed','cancelled'].map(s=><option key={s} value={s}>{s.replace('_',' ')}</option>)}</select>])} empty="No maintenance records. Records are entered by the administrator, not inferred from vehicle sensor data."/></Section></>;
}
function Schedules({data,run,busy}:{data:Overview;run:Run;busy:boolean}){
 const[routeId,setRoute]=useState('');const[day,setDay]=useState('Monday');const[startTime,setStart]=useState('');
 const[estimate,setEstimate]=useState<{key:string;minutes:number|null}|null>(null);
 const selected=data.routes.find(r=>r.id===routeId);
 const route=selected?{name:selected.name,stops:[...(selected.stops??[])].sort((a,b)=>a.order-b.order)}:undefined;
 const key=scheduleRouteKey(route);
 // One cached Google request per stable geometry; day/start edits never call Google.
 useEffect(()=>{if(!key||!route)return;let disposed=false;
   void loadGoogleMaps().then(api=>getDrivingRoute(api,route)).then(result=>{if(!disposed)setEstimate({key,minutes:result.status==='road'?estimateMinutes(result.durationMillis):null});}).catch(()=>{if(!disposed)setEstimate({key,minutes:null});});
   return()=>{disposed=true};
 },[key]); // Route key identifies all ordered coordinates including configured campus origin.
 const duration=key&&estimate?.key===key?estimate.minutes:null;
 const window=plannedWindow(startTime,duration);
 const status=!routeId?'Select a route to calculate the driving estimate.':!key?'Route needs a valid origin and destination (maximum 12 waypoints).':estimate?.key!==key?'Calculating driving duration…':duration===null?'Driving estimate unavailable. Check Google Maps and retry by reloading.':duration+' min estimated driving time';
 return <><Section title="Route Schedule Timeline"><div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">{data.routes.map(r=><div key={r.id} className="glass rounded-xl p-4"><h3 className="font-bold text-white">{r.name}</h3>{data.schedules.filter(s=>s.routeId===r.id&&s.status==='active').map(s=><div key={s.id} className="glass-green rounded-lg mt-2 p-2 text-xs">{s.day} · {windowLabel(s)}{s.estimatedDurationMinutes!=null?' (estimated)':''}</div>)}{!data.schedules.some(s=>s.routeId===r.id&&s.status==='active')&&<p className="text-gray-400 text-xs">No active window</p>}</div>)}</div>{!data.routes.length&&<p className="text-gray-400">No routes registered.</p>}</Section>
 <Section title="Create weekly operating window"><p className="text-sm text-gray-400">Select a route and starting time (India time). CampBus estimates the end using Google Maps driving duration without live traffic or boarding time. A window never starts or ends a trip automatically.</p>
 <form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(!window||!key||duration===null)return;await run(()=>perform({action:'create_schedule',routeId,day,startTime,durationMinutes:duration,routeKey:key}))}}>
 <Select label="Route" required value={routeId} onChange={e=>setRoute(e.target.value)}><option value="">Choose route</option>{data.routes.map(r=><option value={r.id} key={r.id}>{r.name}{r.busId&&data.buses.some(b=>b.id===r.busId&&b.routeId===r.id)?' · '+busLabel(data,r.busId):''}</option>)}</Select>
 <Select label="Weekday" value={day} onChange={e=>setDay(e.target.value)}>{WEEKDAYS.map(d=><option key={d}>{d}</option>)}</Select>
 <Input label="Window start" type="time" required value={startTime} onChange={e=>setStart(e.target.value)}/>
 <div className="glass rounded-xl px-4 py-3 text-sm"><p className="text-gray-400">Estimated window end</p><p className="font-bold text-white" role="status">{window?window.endTime+(window.endDayOffset?' (+1 day)':''):'—'}</p><p className="text-xs text-gray-400" role="status">{status}</p></div>
 <button className={button} disabled={busy||!routeId||!window}>Save operating window</button></form></Section>
 <Section title="Stored route schedules"><Table headers={['Route','Day','Window','Status','Action']} rows={data.schedules.map(s=>[routeLabel(data,s.routeId),s.day,windowLabel(s)+(s.estimatedDurationMinutes!=null?' (estimated)':''),s.status,s.status==='active'?<button className="underline" disabled={busy} onClick={()=>void run(()=>perform({action:'cancel_schedule',id:s.id}))}>Cancel window</button>:'—'])} empty="No route schedules recorded."/></Section></>;
}
function Analytics({data}:{data:Overview}){
 const completed=data.trips.filter(t=>t.status==='completed');
 const measured=completed.filter(t=>typeof t.startTime==='number'&&typeof t.endTime==='number'&&t.endTime>=t.startTime);
 const mean=measured.length?Math.round(measured.reduce((sum,t)=>sum+(t.endTime!-t.startTime!),0)/measured.length/60000):null;
 const today=new Date().toDateString();const tripToday=data.trips.filter(t=>typeof t.startTime==='number'&&new Date(t.startTime).toDateString()===today).length;
 const facts=[{l:'Avg ETA Accuracy',v:'—',icon:'🎯',c:'green'},{l:'On-Time Rate',v:'—',icon:'⏱️',c:'gold'},{l:'Trips Today (recorded)',v:tripToday,icon:'🗺️',c:'green'},{l:'Alerts Today',v:'—',icon:'🚨',c:'gold'}];
 return <><div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{facts.map(f=><div key={f.l} className={`${f.c==='gold'?'glass-gold':'glass-green'} rounded-2xl p-5 hover-card`}><div className="text-3xl mb-2">{f.icon}</div><div className={`text-2xl font-black ${f.c==='gold'?'gold-text':'neon-text'}`}>{f.v}</div><div className="text-xs text-gray-400">{f.l}</div></div>)}</div>
 <div className="grid lg:grid-cols-2 gap-6"><div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">Weekly On-Time vs Delayed</h3><div className="space-y-3">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><div key={d} className="flex items-center gap-3"><span className="text-xs text-gray-400 w-8">{d}</span><div className="flex-1 h-6 rounded bg-gray-500/10"/></div>)}</div><p className="text-xs text-gray-400 mt-4">No validated on-time or delay measurements recorded.</p></div>
 <div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">Occupancy Trend (Today)</h3><div className="relative h-32"><svg width="100%" height="100%" viewBox="0 0 300 120" preserveAspectRatio="none">{[0,30,60,90,120].map(y=><line key={y} x1="0" y1={y} x2="300" y2={y} stroke="currentColor" opacity=".08"/>)}</svg><div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">Historical occupancy trend unavailable</div></div></div></div>
 <Section title="Delay Heatmap — Peak Hours"><p className="text-gray-500 text-xs">No measured delay intensity by day and hour yet.</p><div className="overflow-x-auto"><div className="min-w-[500px]">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><div key={day} className="flex items-center gap-0.5 mb-0.5"><span className="text-[10px] text-gray-500 w-8 flex-shrink-0">{day}</span>{Array.from({length:24},(_,i)=><div key={i} className="flex-1 h-5 rounded-sm bg-gray-500/10" title="Not measured"/>)}</div>)}</div></div></Section>
 <Section title="Recent trip performance"><p className="text-xs text-gray-400">Latest {data.trips.length} trip records (up to {data.limit}). Mean duration: {mean===null?'Unavailable':mean+' min'}.</p><Table headers={['Bus','Route','Status','Start','End']} rows={data.trips.map(t=>[busLabel(data,t.busId),routeLabel(data,t.routeId),t.status,dateLabel(t.startTime),dateLabel(t.endTime)])} empty="No trips recorded yet."/></Section></>;
}

function Activity({data}:{data:Overview}){
 const rows=[...data.trips.filter(t=>typeof t.updatedAt==='number').map(t=>({time:t.updatedAt,kind:'Trip',description:busLabel(data,t.busId)+' · '+t.status})),...data.attendance.map(a=>({time:a.timestamp,kind:'Attendance',description:busLabel(data,a.busId)+' · '+a.status})),...data.maintenance.map(m=>({time:m.updatedAt,kind:'Maintenance',description:busLabel(data,m.busId)+' · '+m.status})),...data.schedules.map(s=>({time:s.updatedAt,kind:'Schedule',description:routeLabel(data,s.routeId)+' · '+s.status})),...data.alerts.map(a=>({time:a.updatedAt,kind:'Alert',description:a.title+' · '+(a.resolved?'resolved':'open')}))].filter(a=>typeof a.time==='number').sort((a,b)=>b.time-a.time);
 return <><div className="grid grid-cols-2 lg:grid-cols-5 gap-4">{['Trip','Attendance','Maintenance','Schedule','Alert'].map((kind,i)=><div key={kind} className={`${i%2?'glass-gold':'glass-green'} rounded-2xl p-4 hover-card`}><div className="text-2xl font-black neon-text">{rows.filter(r=>r.kind===kind).length}</div><div className="text-xs text-gray-400">Recent {kind}</div></div>)}</div><Section title="Recent recorded operational activity"><p className="text-sm text-gray-400">Derived from stored records and their timestamps. Not a security or complete audit trail. This page does not claim unrecorded events.</p><Table headers={['Recorded time','Source','Event']} rows={rows.slice(0,200).map(r=>[dateLabel(r.time),r.kind,r.description])} empty="No timestamped operational activity found."/></Section></>;
}
function Drivers({data,run,busy}:{data:Overview;run:Run;busy:boolean}){
 const [search,setSearch]=useState('');const [editor,setEditor]=useState<{uid:string}|null>(null);
 const filtered=data.drivers.filter(d=>((data.profiles.find(p=>p.id===d.userId)?.name??d.name??d.id)+' '+(d.licenseNumber??'')).toLowerCase().includes(search.toLowerCase()));
 return <><div className="flex items-center justify-between flex-wrap gap-3"><p className="text-gray-400 text-sm">{data.counts.drivers} registered drivers</p><button type="button" className={button} disabled={busy} onClick={()=>setEditor({uid:''})}>+ Add Driver</button></div>
 {editor&&<TransportProfileForm key={editor.uid} data={data} role="driver" run={run} busy={busy} initialUid={editor.uid} onCancel={()=>setEditor(null)} onSaved={()=>setEditor(null)}/>}
 <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search drivers..." className="w-full glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm" />
 <div className="grid md:grid-cols-2 gap-4">{filtered.map(d=><div key={d.id} className="glass rounded-2xl p-6 hover-card">
 <div className="flex items-start justify-between mb-4"><div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl bg-[#00C853]/20 flex items-center justify-center text-2xl">👨‍✈️</div><div><div className="font-bold text-white">{data.profiles.find(p=>p.id===d.userId)?.name??d.name??d.id}</div><div className="text-xs text-gray-400">{d.busId?busLabel(data,d.busId):'Not assigned'}</div></div></div><div className="text-right"><div className="text-lg font-black neon-text">—</div><div className="text-xs text-gray-500">Safety not measured</div></div></div>
 <div className="space-y-2 text-sm"><div className="flex justify-between text-gray-400"><span>License</span><span className="text-white text-xs">{d.licenseNumber??'Not recorded'}</span></div><div className="flex justify-between text-gray-400"><span>Profile</span><span className="text-white">{data.profiles.some(p=>p.id===d.userId&&p.role==='driver')?'Linked':'Not verified'}</span></div><div className="flex justify-between text-gray-400"><span>Behaviour</span><span className="text-white text-xs">Not measured</span></div></div>
 <div className="mt-4"><div className="flex justify-between text-xs mb-1"><span className="text-gray-500">Safety Score</span><span className="neon-text">Unavailable</span></div><div className="h-1.5 bg-white/5 rounded-full overflow-hidden"/></div>
 <div className="flex gap-2 mt-4"><button type="button" disabled={busy} className="flex-1 glass text-gray-400 hover:text-white py-2 rounded-xl text-xs text-center transition-all" onClick={()=>setEditor({uid:d.userId})}>Edit record</button></div></div>)}</div>
 {!filtered.length&&<div className="glass rounded-2xl p-8 text-center text-gray-500">No drivers found.</div>}</>;
}

type Mode='records'|'routes'|'maintenance'|'schedules'|'analytics'|'activity'|'drivers';
const titles:Record<Mode,[string,string]>={records:['Transport Setup ⚙️','Set up real records needed to operate CampBus.'],routes:['Route Management 🗺️','Configure actual routes and pickup locations.'],maintenance:['Maintenance Schedule 🔧','Manage administrator-entered maintenance records.'],schedules:['Route Scheduling 📅','Manage real weekly operating windows.'],analytics:['Analytics Dashboard 📊','Recorded facts rather than simulated metrics.'],activity:['Activity Logs 📋','Recorded operational activity.'],drivers:['Driver Management 👨‍✈️','Registered transport driver records.']};
export default function AdminOperationsPage({mode,recordSection='overview'}:{mode:Mode;recordSection?:RecordSection}){
 const{currentUser}=useAuth();const{data,error,loading,refresh}=useOperations(currentUser?.uid, mode);const[busy,setBusy]=useState(false);const[notice,setNotice]=useState('');const[issue,setIssue]=useState('');
 const run:Run=async fn=>{setBusy(true);setIssue('');setNotice('');try{await fn();setNotice('Saved to CampBus.');refresh();return true}catch(e){setIssue(e instanceof Error?e.message:'Operation failed');return false}finally{setBusy(false)}};
 const [title,description]=mode==='records'?recordHeadings[recordSection]:titles[mode];
 return <DashboardLayout role="admin" navItems={adminNav} userName="Admin"><div className="space-y-6">
 <Title title={title} description={description}/><button className={button} onClick={refresh} disabled={loading}>Refresh records</button>{notice&&<p role="status">{notice}</p>}{issue&&<p role="alert" className="text-red-500">{issue}</p>}{error&&<p role="alert" className="text-red-500">{error}</p>}{loading&&<p role="status">Loading Firebase records…</p>}
 {data&&<>{mode==='records'?<Records data={data} run={run} busy={busy} section={recordSection}/>:mode==='routes'?<Routes data={data} run={run} busy={busy}/>:mode==='maintenance'?<Maintenance data={data} run={run} busy={busy}/>:mode==='schedules'?<Schedules data={data} run={run} busy={busy}/>:mode==='analytics'?<Analytics data={data}/>:mode==='activity'?<Activity data={data}/>:<Drivers data={data} run={run} busy={busy}/>}<p className="text-xs text-gray-400">Each list shows up to {data.limit} records. Counts are exact at last refresh.</p></>}
 </div></DashboardLayout>;
}
