'use client';
import { useState, useEffect } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { usePortalPoll } from '@/components/driver/useDriverData';
import type { DriverOperations, DriverHistory } from '@/lib/driver-operations';
import { useAuth } from '@/lib/auth-context';
const navItems = [
  { href:'/driver', icon:'🏠', label:'Dashboard' },
  { href:'/driver/trip', icon:'🚌', label:'Trip Control' },
  { href:'/driver/analytics',icon:'📊', label:'My Analytics' },
  { href:'/driver/safety', icon:'🛡️', label:'Safety Score' },
  { href:'/driver/trip-history', icon:'📅', label:'Trip History' },
  { href:'/driver/attendance', icon:'📋', label:'Attendance' },
];
import MapMock from '@/components/map/MapMock';
import DriverLocationSharing, {type DevicePreview} from '@/features/gps-tracking/components/live/DriverLocationSharing';
import { routeApi, tripApi } from '@/lib/api-client';
import Link from 'next/link';
import { useGpsFeed } from '@/features/gps-tracking/components/live/useGpsFeed';
import {configuredOrigin} from '@/lib/campus-route';
import { formatStopArrival, type EtaFeed } from '@/lib/live-eta';
const etaFixes=(data:EtaFeed)=>[data.location];
export const dynamic = 'force-dynamic';
export default function TripPage() {
 const {currentUser}=useAuth();
 const feed=usePortalPoll<DriverOperations>('/api/driver/operations?view=attendance');
 const myBus=feed.data?.bus, myRoute=feed.data?.route, currentTrip=feed.data?.trip;
 const tripActive=!!currentTrip, error=feed.error;
 const etaFeed=useGpsFeed<EtaFeed>('/api/eta',etaFixes);
 const eta=etaFeed?.data?.tripId===(currentTrip?.id??null)&&etaFeed.data.busId===myBus?.id&&etaFeed.data.route?.id===myRoute?.id?etaFeed.data:null;
 const etaStale=!!eta?.stale||!!(eta?.location&&etaFeed&&etaFeed.age>=eta.location.validForMs);
 const [busy,setBusy]=useState(false), [notice,setNotice]=useState('');
 const [now,setNow]=useState(Date.now());
 const [devicePreview,setDevicePreview]=useState<DevicePreview|null>(null);
 const [mapRoute,setMapRoute]=useState<{id:string;name?:string; stops:{name:string;lat:number;lng:number}[];color:string}|null>(null);
 const routeId=myRoute?.id;
 useEffect(()=>{let cancelled=false;if(!routeId)return;routeApi.getById(routeId).then(({route})=>{if(!cancelled&&route)setMapRoute({id:routeId,name:route.name,color:route.color||'#00C853',stops:(route.stops||[]).filter((s:any)=>Number.isFinite(s.lat)&&Number.isFinite(s.lng))})}).catch(()=>{});return()=>{cancelled=true}},[routeId]);
 useEffect(()=>{if(!tripActive)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[tripActive]);
 const elapsed=currentTrip?.startTime?Math.max(0,Math.floor((now-currentTrip.startTime)/1000)):0;
 const formatTime=(s:number)=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
 const mapLocation=tripActive&&eta?.active&&!etaStale?eta.location:null;
 const confirmedCapture=mapLocation?.capturedAt;
 useEffect(()=>{if(confirmedCapture!==undefined)setDevicePreview(previous=>previous&&previous.capturedAt<=confirmedCapture?null:previous)},[confirmedCapture]);
 const localDevice=tripActive&&devicePreview&&devicePreview.expiresAt>now&&(!mapLocation||mapLocation.capturedAt<devicePreview.capturedAt)?devicePreview:null;
 const displayRoute=mapRoute&&mapRoute.id===routeId?{...mapRoute,plannedDeparture:!!eta&&!mapLocation&&!localDevice&&!etaStale&&(!eta.active||eta.reason==='no-fix')}:undefined;
 const liveMarkers=mapLocation&&myBus?[{id:myBus.number,lat:mapLocation.lat,lng:mapLocation.lng,headingDeg:mapLocation.headingDeg,color:'#059669',status:'live'}]:[];
 const mapLabel=localDevice?'Your device location · awaiting live confirmation · accuracy '+Math.round(localDevice.accuracy)+' m':mapLocation?'Live GPS location':etaStale?'GPS stale · position hidden':displayRoute?.plannedDeparture&&configuredOrigin(displayRoute)?'Planned departure · awaiting GPS (not live)':'Route only · awaiting GPS';
 const loading=feed.loading||busy;
 const driverName=currentUser?.displayName||undefined;
 async function changeTrip() {
  if (!currentUser || busy || (!currentTrip && (!myBus || !myRoute))) return;
  setBusy(true);setNotice('');
  try {
   if(currentTrip){setDevicePreview(null);await tripApi.update(currentTrip.id,{status:'completed'});setNotice('Trip completed and recorded.')}
   else {await tripApi.create({busId:myBus!.id,routeId:myRoute!.id,driverId:currentUser.uid,status:'active'});setNotice('Trip started. Enable location sharing separately.')}
  }catch(e){setNotice(e instanceof Error?e.message:'Trip change not confirmed.')}
  finally{feed.refresh();setBusy(false)}
 }
 const handleStartTrip=changeTrip, handleEndTrip=changeTrip;
 const currentStop=-1;

  return (
    <DashboardLayout role="driver" navItems={navItems} userName={driverName}>
      <div className="space-y-6">
        {error && (
          <div className="bg-red-500/10 border border-red-500/50 rounded-2xl p-4">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
        
        {loading && !myBus && !error && (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#d97706] mx-auto"></div>
            <p className="text-gray-400 mt-4">Loading driver profile...</p>
          </div>
        )}

        <div>
          <h1 className="text-2xl font-black">Live GPS Tracking 🚌</h1>
          <p className="text-gray-400 text-sm mt-1">Real-time bus location sharing</p>
        </div>

        {/* Trip timer */}
        <div className={`rounded-3xl p-8 text-center ${tripActive ? 'glass-green' : 'glass'}`}>
          <p className="text-gray-400 text-sm mb-2">{tripActive ? 'Trip Duration' : 'Ready to Start'}</p>
          <div className={`text-6xl font-black mb-4 ${tripActive ? 'neon-text' : 'text-gray-600'}`}>
            {formatTime(elapsed)}
          </div>
          <div className="flex gap-4 justify-center">
            {!tripActive ? (
              <button
                onClick={handleStartTrip}
                aria-label="Start Trip"
                disabled={loading || !myBus || !myRoute || !!error}
                className="bg-[#00C853] hover:bg-[#009624] text-black font-black px-10 py-4 rounded-2xl text-lg transition-all hover:shadow-neon disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ▶ Start Trip
              </button>
            ) : (
              <>
                <button
                  onClick={handleEndTrip}
                  aria-label="End Trip"
                  disabled={loading || !!error}
                  className="bg-red-500 hover:bg-red-600 text-white font-black px-10 py-4 rounded-2xl text-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  ⏹ End Trip
                </button>
              </>
            )}
          </div>
          <p role="status" className="mt-3 text-sm">{notice}</p>
          {!myBus || !myRoute ? <p className="text-xs text-gray-500">A bus and route assignment is required before starting.</p>:null}
          {tripActive && (
            <div className="flex items-center justify-center gap-2 mt-4 text-sm text-[#00C853]">
              <span className="w-2 h-2 rounded-full bg-[#00C853] animate-pulse"/>
              Trip Active · Enable GPS below
            </div>
          )}
        </div>

        {/* Journey Timeline */}
        {tripActive && myRoute?.stops && myBus && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1">
              <div className="glass rounded-2xl p-6">
                <h3 className="font-bold text-white mb-4">Journey Timeline 🕒</h3>
                <div className="mb-6"><div className="flex justify-between text-xs text-gray-500 mb-2"><span>0%</span><span>Progress unavailable</span><span>100%</span></div><div className="h-3 bg-white/5 rounded-full overflow-hidden"/><div className="text-center mt-2 text-sm">Journey in progress · {formatTime(elapsed)}</div></div>
                <div className="relative"><div className="absolute left-6 top-4 bottom-4 w-0.5 bg-white/10"/><div className="space-y-6">
                  {myRoute.stops.map(stop=><div key={stop.id} className="flex items-start gap-4 relative"><div className="absolute left-4 w-4 h-4 rounded-full -ml-2 border-4 z-10 bg-white/10 border-white/20"/><div className="flex-1 pl-8 pb-4"><div className="flex items-center justify-between mb-1"><span className="font-semibold text-white">{stop.name}</span><span className="text-xs px-2 py-1 rounded-full bg-white/10 text-gray-500">{!etaStale&&eta?.estimates.find(e=>e.stopId===stop.id)?.reached?"Reached (GPS)":"Unconfirmed"}</span></div><div className="text-xs text-gray-500">{formatStopArrival(eta,stop.id,etaStale)}</div>{feed.data?.attendance.filter(e=>e.stopName===stop.name).map(e=><div className="mt-2 text-xs text-gray-400" key={e.id}>{e.studentName} · {e.status==='picked_up'?'Picked up':'Dropped off'}</div>)}</div></div>)}
                </div></div><div className="mt-6 pt-6 border-t border-white/10"><h4 className="font-semibold text-sm text-gray-400 mb-3">Trip Events</h4><p className="text-xs text-gray-400">Trip started: {currentTrip?.startTime?new Date(currentTrip.startTime).toLocaleTimeString():'Time unavailable'}</p><Link href="/driver/attendance" className="text-xs underline">Open Attendance</Link></div>
              </div>
            </div>
            
            {/* Map */}
            <div className="lg:col-span-2">
              <div className="glass rounded-2xl p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-white">Live GPS Location</h3>
                  {tripActive && <span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full animate-pulse">Route view</span>}
                </div>
                <MapMock buses={liveMarkers} localDevice={localDevice??undefined} route={displayRoute} height={380}/><p className="text-xs text-gray-500 mt-2" role="status">{mapLabel}</p>
                {currentTrip && currentUser && <DriverLocationSharing key={currentUser.uid+':'+currentTrip.id} tripId={currentTrip.id} onPreview={setDevicePreview}/>}
              </div>
            </div>
          </div>
        )}
        
        {/* Route unavailable state */}
        {tripActive && (!myRoute?.stops || !myBus) && (
          <div className="glass rounded-2xl p-8 text-center">
            <p className="text-gray-400 mb-2">Route data unavailable for trip</p>
            <p className="text-xs text-gray-600">Cannot display journey timeline without route stops</p>{currentTrip && currentUser && <DriverLocationSharing key={currentUser.uid+':'+currentTrip.id} tripId={currentTrip.id} onPreview={setDevicePreview}/>}
          </div>
        )}

        {!tripActive&&displayRoute&&<div className="glass rounded-2xl p-4"><h3 className="font-bold mb-3">Planned route</h3><MapMock buses={[]} route={displayRoute} height={380}/><p role="status" className="text-xs text-gray-500 mt-2">{mapLabel}</p></div>}
        {/* Stop progress (when not active) */}
        {!tripActive && myRoute?.stops?.length ? (
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold mb-4">Stop Progress (Trip Not Active)</h3>
            <div className="space-y-3 opacity-50">
              {myRoute.stops.map((stop: any, i: number) => (
                <div key={stop.name} className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                    i < currentStop ? 'bg-[#00C853] text-black' :
                    i === currentStop ? 'bg-[#FFD700] text-black' :
                    'bg-white/10 text-gray-500'
                  }`}>
                    {i < currentStop ? '✓' : i+1}
                  </div>
                  <div className="flex-1">
                    <div className={`text-sm font-medium ${i <= currentStop ? 'text-white' : 'text-gray-500'}`}>{stop.name}</div>
                    <div className="text-xs text-gray-600">Starts with trip</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ):null}
      </div>
    </DashboardLayout>
  );
}
