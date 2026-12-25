'use client';
import {useState} from 'react';
import {useAuth} from '@/lib/auth-context';
import {useGpsFeed} from '@/features/gps-tracking/components/live/useGpsFeed';
import {BusLocation,busLocationStatus} from '@/features/gps-tracking/components/live/BusLocation';
import {LiveEtaPanel} from '@/features/gps-tracking/components/live/LiveEtaPanel';
import {OriginalMap} from './FamilyDashboard';
import type {StudentTracking,ParentTracking,BusTracking} from '@/lib/live-gps';
import {formatStopArrival,type EtaFeed} from '@/lib/live-eta';

const gpsFixes=(data:StudentTracking)=>[data.location];
const parentFixes=(data:ParentTracking)=>[data.bus.location];
const etaFixes=(data:EtaFeed)=>[data.location];
export function FamilyTracking({role}:{role:'student'|'parent'}) {
 const {currentUser,role:verifiedRole}=useAuth();
 return <div className="space-y-6"><div><h1 className="text-2xl font-black">{role==='student'?'Live Tracking':'Live Bus Tracking'} 🗺️</h1>
 <p className="text-gray-400 text-sm mt-1">Real-time location of {role==='parent'?'your linked student’s':'your'} assigned bus</p></div>
 {currentUser&&verifiedRole===role&&(role==='student'?<StudentLocation key={currentUser.uid}/>:<ParentLocation key={currentUser.uid}/>)}</div>;
}
function StudentLocation(){
 const feed=useGpsFeed<StudentTracking>('/api/gps',gpsFixes);
 return <TrackingView bus={feed?.data} age={feed?.age??0} error={feed?.error}/>;
}
function ParentLocation(){
 const [selection,setSelection]=useState('');
 return <ParentSelection key={selection} selection={selection} setSelection={setSelection}/>;
}
function ParentSelection({selection,setSelection}:{selection:string;setSelection:(id:string)=>void}){
 const feed=useGpsFeed<ParentTracking>(selection?'/api/gps?studentId='+encodeURIComponent(selection):'/api/gps',parentFixes);
 const data=feed?.data;
 return <>
 {data?.studentId?<label className="block text-sm">Linked student<select className="block border rounded px-3 py-2 mt-1" value={data.studentId} onChange={e=>setSelection(e.target.value)}>{data.students.map(student=><option key={student.id} value={student.id}>{student.name}</option>)}</select></label>:<p role="status">{data?'No linked students':feed?.error??'Connecting to the location service'}</p>}
 {selection&&feed?.error&&<button className="btn-primary" onClick={()=>setSelection('')}>Reload linked students</button>}
 {data?.studentId&&<TrackingView bus={data.bus} age={feed?.age??0} studentId={data.studentId}/>}
 </>;
}
function TrackingView({bus,age,studentId,error}:{bus:(StudentTracking|BusTracking)|null|undefined;age:number;studentId?:string;error?:string}){
 const etaFeed=useGpsFeed<EtaFeed>(studentId?'/api/eta?studentId='+encodeURIComponent(studentId):'/api/eta',etaFixes);
 const eta=etaFeed?.data;
 const matched=eta&&bus&&eta.busId===bus.busId?eta:null;
 const stale=!!matched?.stale||!!(matched?.location&&etaFeed&&etaFeed.age>=matched.location.validForMs);
 const location=bus&&busLocationStatus(bus,age)==='Live bus location'?bus.location:null;
 const speed=stale?null:matched?.speedKmh;
 const busNumber=matched?.busNumber??(bus&&'busNumber' in bus?bus.busNumber:undefined)??bus?.busId;
 const active=matched?.active??(bus&&'active' in bus?bus.active:undefined);
 const stops=matched?.route?.stops??[];
 return <>
 <div className="grid lg:grid-cols-4 gap-4">
 {[
 {l:'Bus Number',v:busNumber??'Unassigned',icon:'🚌'},
 {l:'Current Speed',v:speed!=null?speed+' km/h':'Unavailable',icon:'🚀'},
 {l:'Next Stop',v:active?(stops.find(s=>!matched?.estimates.find(e=>e.stopId===s.id)?.reached)?.name??'All stops reached'):'Trip not active',icon:'📍'},
 {l:'Status',v:active?'ACTIVE TRIP':active===false?'NO ACTIVE TRIP':'UNAVAILABLE',icon:'🟢'},
 ].map(c=><div key={c.l} className="glass-green rounded-2xl p-4"><div className="text-2xl mb-2">{c.icon}</div><div className="text-lg font-bold neon-text break-words">{c.v}</div><div className="text-xs text-gray-400">{c.l}</div></div>)}
 </div>
 <div className="glass rounded-2xl p-4"><div className="flex items-center justify-between mb-4 flex-wrap gap-2"><h2 className="font-bold">Live Map — {matched?.route?.name??'No assigned route'}</h2><div className="flex items-center gap-2 text-xs text-[#00C853]"><span className="w-2 h-2 rounded-full bg-[#00C853]"/>{location?'Auto-updating':'Awaiting GPS'}</div></div>
 {studentId&&<div className="text-sm"><p>Bus Number: {busNumber??"Unassigned"}</p><p>Bus Status: {active===undefined?"Unavailable":active?"Active trip":"No active trip"}</p><p>A bus assignment does not confirm boarding. Check verified attendance for pickup or drop-off.</p></div>}
 <OriginalMap buses={location&&busNumber?[{id:busNumber,lat:location.lat,lng:location.lng,color:'#059669',status:'live',headingDeg:location.headingDeg}]:[]} route={stops.length?{stops,name:matched?.route?.name,color:'#059669',plannedDeparture:!!matched&&!stale&&!location&&(!matched.active||matched.reason==='no-fix')}:undefined} height={420}/>
 {bus?<BusLocation bus={bus} age={age} showMap={false}/>:<p role="status">{error??'Connecting to the location service'}</p>}
 </div>
 <div role="region" aria-label="Route Timeline" className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">Route Timeline</h3><div className="relative"><div className="absolute left-4 top-0 bottom-0 w-0.5 bg-white/10"/>
 <div className="space-y-4">{stops.map(stop=><div key={stop.id} className="flex items-center gap-4 pl-10 relative"><div className="absolute left-2.5 w-3 h-3 rounded-full border-2 bg-transparent border-white/20"/><div className="flex-1 glass rounded-xl p-3"><div className="flex justify-between items-center gap-2"><span className="text-sm font-medium text-white">{stop.name}{matched?.pickupStopId===stop.id?' · Pickup stop':''}</span><span className="text-xs text-gray-500">{formatStopArrival(matched,stop.id,stale)}</span></div></div></div>)}
 {!stops.length&&<p className="text-sm text-gray-500 pl-10">No configured route stops available.</p>}</div></div></div>
 <div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">⏱️ ETA Information</h3><LiveEtaPanel studentId={studentId}/></div>
 </>;
}
