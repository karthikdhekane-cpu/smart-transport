'use client';

import { useState } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import PageHeader from '@/components/ui/PageHeader';
import MetricCard from '@/components/ui/MetricCard';
import CampusWeatherCard from '@/components/admin/CampusWeatherCard';
import { useAuth } from '@/lib/auth-context';
import { usePortalPoll } from '@/components/driver/useDriverData';
import { useGpsFeed } from '@/features/gps-tracking/components/live/useGpsFeed';
import dynamic from 'next/dynamic';
import { KLEIT_CAMPUS_DEPARTURE, configuredOrigin, type ConfiguredRoute } from '@/lib/campus-route';
const GoogleBusMap=dynamic(()=>import('@/features/gps-tracking/components/live/GoogleBusMap'),{
  ssr:false,loading:()=> <div role="status" className="h-full grid place-items-center text-sm text-slate-600">Loading Google Maps…</div>,
});
import { busLocationStatus } from '@/features/gps-tracking/components/live/BusLocation';
import type { FleetTracking } from '@/lib/live-gps';
import { safetyReporterLabel,safetyVehicleLabel,type SafetyIncident } from '@/lib/safety-incidents';
import type { Overview } from '@/components/admin/operations';

const navItems = [
  { href:'/admin', icon:'🏠', label:'Dashboard' },
  { href:'/admin/fleet', icon:'🚌', label:'Fleet Monitor' },
  { href:'/admin/trips', icon:'📅', label:'Trips' },
  { href:'/admin/analytics', icon:'📊', label:'Analytics' },
  { href:'/admin/drivers', icon:'👨‍✈️', label:'Drivers' },
  { href:'/admin/students', icon:'🎓', label:'Students' },
  { href:'/admin/alerts', icon:'🚨', label:'Alerts' },
  { href:'/admin/routes', icon:'🗺️', label:'Routes' },
];

type JourneyBus = {busId:string;busNumber:string;routeName:string|null;driverName:string|null;active:boolean;occupancy:number|null;capacity:number|null;assignedCount?:number;plannedDeparture?:{lat:number;lng:number;name:string}|null;mapRoute?:ConfiguredRoute|null;attendance?:{name:string|null;status:'picked_up'|'dropped_off'}[]};
type JourneyFeed = {buses:JourneyBus[];nextCursor:string|null;viewerName?:string|null};
type Summary = {buses:number;students:number;routes:number;activeTrips:number};
const locations = (data:FleetTracking) => data.buses.map(bus=>bus.location);
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

export default function AdminDashboard(){const {currentUser}=useAuth();return <DashboardLayout role="admin" navItems={navItems} userName="Admin">{currentUser&&<AdminContent key={currentUser.uid}/>}</DashboardLayout>;}
function AdminContent(){
  const [cursor,setCursor]=useState('');
  const [selectedMapBus,setSelectedMapBus]=useState('');
  const journey=usePortalPoll<JourneyFeed>('/api/journey'+(cursor?'?after='+encodeURIComponent(cursor):''));
  const summary=usePortalPoll<Summary>('/api/admin/summary',30_000);
  const incidents=usePortalPoll<{incidents:SafetyIncident[]}>('/api/safety/incidents',15_000);
  const alerts=usePortalPoll<Overview>('/api/admin/operations?view=alerts',30_000);
  const critical=incidents.data?.incidents.filter(i=>i.status==='open')??[];
  const openAlerts=alerts.data?.alerts.filter(a=>!a.resolved)??[];
  const buses=journey.data?.buses??[];
  const counts=summary.data;
  const metrics=[
    {label:'Total Buses',value:counts?String(counts.buses):'—',detail:counts?counts.activeTrips+' active trips':'Awaiting records',icon:'🚌',tone:'green' as const},
    {label:'Students',value:counts?String(counts.students):'—',detail:'Registered students',icon:'🎓',tone:'amber' as const},
    {label:'On-Time Rate',value:'—',detail:'Not recorded',icon:'⏱️',tone:'green' as const},
    {label:'Safety Score',value:'—',detail:'Not measured',icon:'🛡️',tone:'amber' as const},
    {label:'Overspeeding',value:'—',detail:'Not measured',icon:'🚀',tone:'red' as const},
  ];

  const gps=useGpsFeed<FleetTracking>('/api/gps?fleet=1',locations);
  const markers=(gps?.data?.buses??[]).filter(b=>b.active&&busLocationStatus(b,gps?.age??0)==='Live bus location'&&b.location);
  const routeBuses=buses.filter(b=>b.mapRoute&&b.mapRoute.stops.length>=1);
  const mapBus=routeBuses.find(b=>b.busId===selectedMapBus)??routeBuses.find(b=>b.active)??routeBuses[0];
  const shouldPlan=(b:JourneyBus)=>{
    const tracking=gps?.data?.buses?.find(x=>x.busId===b.busId);
    return !!(b.plannedDeparture&&tracking&&!tracking.location&&!tracking.stale&&tracking.active===b.active&&(!tracking.active||tracking.awaitingFirstFix));
  };
  const mapRoute=mapBus?.mapRoute?{...mapBus.mapRoute,plannedDeparture:shouldPlan(mapBus)}:undefined;
  const plannedBuses=buses.flatMap(b=>shouldPlan(b)&&b.plannedDeparture&&(!mapBus||(b.busId===mapBus.busId&&!configuredOrigin(mapRoute)))?[{id:b.busId,label:b.busNumber,lat:b.plannedDeparture.lat,lng:b.plannedDeparture.lng}]:[]);
  const activeShown=gps?.data?.buses.filter(b=>b.active).length;
  const actualAlerts:{id:string;type:string;severity:string;message:string;time:string;reporter?:string;vehicle?:string;status?:string}[]=[...critical.map(i=>({id:i.id,type:'sos',severity:'critical',message:i.message,time:Number.isFinite(i.createdAt)?new Date(i.createdAt).toLocaleString():'Time not recorded',reporter:safetyReporterLabel(i),vehicle:safetyVehicleLabel(i,alerts.data?.buses?.find(b=>b.id===i.busId)?.number??buses.find(b=>b.busId===i.busId)?.busNumber),status:i.status})),...openAlerts.map(a=>({id:a.id,type:a.type,severity:a.severity,message:a.message,time:a.createdAt?new Date(a.createdAt).toLocaleTimeString():''}))];
  const criticalAlerts=actualAlerts.filter(a=>a.severity==='critical');
  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <PageHeader eyebrow="Fleet operations" title="Fleet Command Center" description={`Real-time monitoring · ${counts?.activeTrips??'—'} buses active`} action={<div className="flex items-center gap-2 glass-green rounded-full px-4 py-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-[#00C853] animate-pulse"/>
            <span className="text-[#00C853] font-semibold">{journey.data?'Fleet connected':'Connection unavailable'}</span>
          </div>} />

        {/* Critical alert */}
        {criticalAlerts.length > 0 && (
          <div className="glass-red rounded-2xl p-4 flex items-center gap-4">
            <span className="text-2xl animate-pulse">🚨</span>
            <div className="flex-1">
              <p className="text-red-400 font-bold text-sm">Critical Alert</p>
              {criticalAlerts[0].reporter&&<p className="font-semibold text-slate-900 text-sm break-words">{criticalAlerts[0].reporter}</p>}
              {criticalAlerts[0].vehicle&&<p className="text-xs text-slate-600">{criticalAlerts[0].vehicle} · {criticalAlerts[0].status}</p>}
              <p className="text-gray-300 text-sm">{criticalAlerts[0].message}</p>
            </div>
            <span className="text-xs text-gray-500">{criticalAlerts[0].time}</span>
          </div>
        )}

        {/* Weather Info */}
        <CampusWeatherCard/>

        {/* KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {metrics.map(metric=><MetricCard key={metric.label} {...metric}/>)}
        </div>

        {/* Map + Alerts */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Live GPS Map */}
          <div className="lg:col-span-2">
            <div className="glass rounded-2xl p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-bold text-white">Live GPS Map</h2>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full">{activeShown??"—"} active trips</span>
                  <span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full">{gps?.data?markers.length:"—"} buses tracked</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400 mb-3">
                <label htmlFor="map-bus" className="font-medium">Configured route</label>
                <select id="map-bus" aria-label="Configured route bus" className="glass text-sm rounded px-2 py-1" value={mapBus?.busId??''} onChange={e=>setSelectedMapBus(e.target.value)} disabled={!routeBuses.length}>
                  {!routeBuses.length&&<option value="">No assigned route</option>}
                  {routeBuses.map(b=><option key={b.busId} value={b.busId}>{b.busNumber} · {b.routeName??'Assigned route'}</option>)}
                </select>
                <span>{gps?.data?.nextCursor?'Map counts for shown fleet page. ':''}Tracked = fresh verified GPS; map shows the selected route and its bus.</span>
              </div>
              <div className="relative w-full h-[400px] rounded-xl overflow-hidden bg-gray-100">
                <GoogleBusMap route={mapRoute} defaultCenter={KLEIT_CAMPUS_DEPARTURE} buses={markers.filter(bus=>!mapBus||bus.busId===mapBus.busId).map(bus=>({id:bus.busId??'Assigned bus',label:bus.busNumber,lat:bus.location!.lat,lng:bus.location!.lng,headingDeg:bus.location!.headingDeg}))} plannedBuses={plannedBuses}/>
                <div className="absolute top-4 right-4 z-10 pointer-events-none bg-white/90 backdrop-blur px-2 py-1 rounded-full text-xs flex items-center gap-1">
                  <span className={`w-2 h-2 rounded-full ${markers.length?'bg-green-500 animate-pulse':'bg-slate-400'}`}/>
                  <span className={markers.length?'text-green-600 font-semibold':'text-slate-600 font-semibold'}>{markers.length?'LIVE GPS':gps?.data?'NO GPS':'GPS UNAVAILABLE'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Alerts panel */}
          <div className="glass rounded-2xl p-4">
            <h2 className="font-bold text-white mb-4">🚨 Live Alerts</h2>
            <div className="space-y-3">
              {actualAlerts.length===0&&<p className="text-sm text-gray-400">{alerts.error||incidents.error?"Alerts unavailable":alerts.data&&incidents.data?"No open alerts":"Loading alerts…"}</p>}
              {actualAlerts.map(a => (
                <div key={a.id} className={`p-3 rounded-xl text-sm ${
                  a.severity==='critical'?'glass-red':a.severity==='warning'?'glass-gold':'glass'
                }`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span>{a.type==='sos'?'🚨':a.type==='delay'?'⚠️':a.type==='deviation'?'📍':'ℹ️'}</span>
                    <span className={`text-xs font-bold ${a.severity==='critical'?'text-red-400':a.severity==='warning'?'text-[#FFD700]':'text-[#00C853]'}`}>
                      {a.severity.toUpperCase()}
                    </span>
                  </div>
                  {a.reporter&&<p className="font-semibold text-slate-900 text-sm break-words">{a.reporter}</p>}
                  {a.vehicle&&<p className="text-xs text-slate-600 mt-1">{a.vehicle} · <span className="capitalize">{a.status}</span></p>}
                  <p className="text-gray-300 text-xs leading-relaxed break-words">{a.message}</p>
                  <p className="text-gray-600 text-[10px] mt-1">{a.time}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bus fleet status */}
      <section aria-label="Live shared journey" className="glass rounded-2xl p-6">
        <h2 className="font-bold text-white mb-4">Fleet Status</h2>
        {journey.error?<p role="status">Disconnected — shared journey unavailable</p>:journey.loading?<p role="status">Connecting to shared journey…</p>:buses.length===0?<p>No buses found.</p>:null}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {buses.map(bus=><article key={bus.busId} aria-label={'Journey '+bus.busNumber} className="glass rounded-xl p-4 min-w-0">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><span className="font-bold text-white text-sm break-words">{bus.busNumber}</span><span data-testid="journey-trip" className={'text-xs px-2 py-0.5 rounded-full font-semibold '+(bus.active?'bg-[#00C853]/20 text-[#00C853]':'bg-white/10 text-gray-400')}>{bus.active?'Active trip':'No active trip'}</span></div>
            <div className="text-xs text-gray-400 space-y-1">
              <p>Driver: {bus.driverName??'Not assigned'}</p><p>Route: {bus.routeName??'Not assigned'}</p><p>Speed: Unavailable</p>
              <p data-testid="journey-occupancy">Recorded on board: {bus.occupancy??'Unavailable'}{bus.capacity?' / '+bus.capacity:''}</p>
              <p>ETA: Unavailable</p>
              {bus.assignedCount!==undefined&&<p data-testid="journey-assigned">Assigned students: {bus.assignedCount}</p>}
            </div>
            <div className="mt-3 h-1.5 bg-white/5 rounded-full overflow-hidden">{bus.occupancy!==null&&bus.capacity!==null&&<div className="h-full rounded-full bg-[#00C853]" style={{width:Math.max(0,Math.min(100,bus.occupancy/bus.capacity*100))+'%'}}/>}</div>
            {!!bus.attendance?.length&&<ul aria-label="Recorded attendance" className="mt-3 text-xs text-gray-400 space-y-1">{bus.attendance.map((event,i)=><li key={i}>{event.name??'Student'}: {event.status==='picked_up'?'Picked up · On bus':'Dropped off'}</li>)}</ul>}
          </article>)}
        </div>
        {(cursor || journey.data?.nextCursor) && <div className="flex flex-wrap gap-4 mt-4">{cursor&&<button className="glass px-3 py-2 rounded" onClick={()=>setCursor('')}>First buses</button>}{journey.data?.nextCursor&&<button className="glass px-3 py-2 rounded" onClick={()=>setCursor(journey.data!.nextCursor!)}>Next buses</button>}</div>}
      </section>
        {/* Analytics row */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Weekly chart */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold mb-4">Weekly On-Time Performance</h3>
            <div className="flex items-end gap-3 h-28">
              {days.map(day => (
                <div key={day} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-[10px] text-[#00C853]">—</span>
                  <div className="w-full rounded-t bg-gradient-to-t from-[#00C853] to-[#5efc82]" style={{height:"0px"}}/>
                  <span className="text-[10px] text-gray-500">{day}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Driver rankings */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold mb-4">Driver Safety Rankings</h3>
            <div className="space-y-3">
              {!buses.some(b=>b.driverName)&&<p className="text-xs text-gray-500">No driver records to rank.</p>}
              {buses.filter(b=>b.driverName).map(d => (
                <div key={d.busId} className="flex items-center gap-3 p-2 glass rounded-xl">
                  <span className={`text-lg font-black w-6 text-center text-gray-500`}>
                    —
                  </span>
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-white">{d.driverName}</div>
                    <div className="text-xs text-gray-500">{d.busNumber}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold neon-text">—</div>
                    <div className="text-xs text-gray-500">Not measured</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
