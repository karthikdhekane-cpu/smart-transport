'use client';

import {useState} from 'react';
import {apiRequest} from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import SOSButton from '@/components/sos/SOSButton';
import MapMock from '@/components/map/MapMock';
import {useGpsFeed} from '@/features/gps-tracking/components/live/useGpsFeed';
import type {EtaFeed} from '@/lib/live-eta';
import {configuredOrigin} from '@/lib/campus-route';
import type {SafetyIncident} from '@/lib/safety-incidents';
import DashboardLayout from '@/components/layout/DashboardLayout';
import PageHeader from '@/components/ui/PageHeader';
import MetricCard from '@/components/ui/MetricCard';
import { usePortalPoll } from '@/components/driver/useDriverData';
import { useAuth } from '@/lib/auth-context';
import type { DriverOperations, DriverHistory, DutyStatus, Availability, DriverDuty } from '@/lib/driver-operations';

export const dynamic = 'force-dynamic';

const navItems = [
  { href:'/driver', icon:'🏠', label:'Dashboard' },
  { href:'/driver/trip', icon:'🚌', label:'Trip Control' },
  { href:'/driver/analytics',icon:'📊', label:'My Analytics' },
  { href:'/driver/safety', icon:'🛡️', label:'Safety Score' },
  { href:'/driver/trip-history', icon:'📅', label:'Trip History' },
  { href:'/driver/attendance', icon:'📋', label:'Attendance' },
];

type JourneyFeed={viewerName?:string|null;buses:{busId:string;busNumber:string;routeName:string|null;driverName:string|null;active:boolean;capacity:number|null;occupancy:number|null;assignedCount?:number;attendance?:{name:string|null;status:'picked_up'|'dropped_off'}[]}[]};


const etaLocations=(value:EtaFeed)=>[value.location];
function RouteMap({routeId,busId,busNumber,tripId}:{routeId:string;busId:string;busNumber:string;tripId:string|null}){
  const {data}=usePortalPoll<{route:{name:string;color:string;stops:{name:string;lat:number;lng:number}[]}}>('/api/routes/'+encodeURIComponent(routeId),30_000);
  const feed=useGpsFeed<EtaFeed>('/api/eta',etaLocations);
  const eta=feed?.data?.busId===busId&&feed.data.route?.id===routeId&&feed.data.tripId===tripId?feed.data:null;
  const stale=!!eta?.stale||!!(eta?.location&&feed&&feed.age>=eta.location.validForMs);
  const location=tripId&&eta?.active&&!stale?eta.location:null;
  const route=data?.route?{...data.route,stops:(data.route.stops??[]).filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng)),plannedDeparture:!!eta&&!location&&!stale&&(!eta.active||eta.reason==='no-fix')}:undefined;
  const markers=location?[{id:busNumber,lat:location.lat,lng:location.lng,color:'#059669',status:'live',headingDeg:location.headingDeg}]:[];
  const planned=route?.plannedDeparture&&configuredOrigin(route);
  return <div className="relative"><MapMock buses={markers} route={route?.stops.length?route:undefined} height={380}/><div className="absolute top-3 right-3 z-10 pointer-events-none glass rounded-full px-2.5 py-1 text-[10px] bg-white" role="status">{location?'Live GPS location':stale?'GPS stale · position hidden':planned?'Planned departure · awaiting GPS':route?.stops.length?'Route only · awaiting GPS':'Route unavailable'}</div></div>;

}
export default function DriverDashboard() {
  const {displayName}=useAuth();
  const [dutyBusy,setDutyBusy]=useState(false);const [dutyMessage,setDutyMessage]=useState('');
  const router=useRouter();
  const incidents=usePortalPoll<{incidents:SafetyIncident[]}>('/api/safety/incidents',15000);
  const operations=usePortalPoll<DriverOperations>('/api/driver/operations?view=attendance');
  const journey=usePortalPoll<JourneyFeed>('/api/journey');
  const history=usePortalPoll<DriverHistory>('/api/driver/operations?view=history',30_000);
  const data=operations.data;
  const bus=journey.data?.buses[0];
  const active=bus?.active===true;
  const connected=Boolean(data)&&Boolean(journey.data);
  const speed=data?.speedKmh;
  const driverName=journey.data?.viewerName??displayName??'Driver';
  const today=new Date().toDateString();
  const tripsToday=history.data?.trips.filter(t=>t.startTime!==null&&new Date(t.startTime).toDateString()===today).length;
  const metrics=[
    {label:'Speed',value:speed===null||speed===undefined?'—':Math.round(speed)+' km/h',detail:speed==null?'Awaiting GPS measurement':'Measured speed',icon:'🚀',tone:'amber' as const},
    {label:'Safety Score',value:'—',detail:'Not measured',icon:'🛡️',tone:'green' as const},
    {label:"Today's Trips",value:tripsToday===undefined?'—':(history.data?.hasMore?'At least ':'')+tripsToday,detail:'Recorded trips',icon:'🗺️',tone:'amber' as const},
    {label:'Students',value:bus?.occupancy===null||bus?.occupancy===undefined?'—':String(bus.occupancy),detail:'Recorded on board',icon:'👥',tone:'green' as const},
  ];
  const statusText=connected?(active?'On active trip':'No active trip'):'Status unavailable';

  const tripActive=active;
  const error=journey.error||operations.error;
  const loading=journey.loading||operations.loading;
  const myBus=operations.data?.bus, myRoute=operations.data?.route;
  const duty=data?.duty;
  const driverStatus=duty?.status?duty.status[0].toUpperCase()+duty.status.slice(1):connected?'Status not reported':'Unavailable';
  const driverAvailability=duty?.availability??'Not recorded';
  async function updateDuty(change:{status:DutyStatus}|{availability:Availability}){
    if(dutyBusy||!data?.duty||!myBus)return;
    if('status' in change&&change.status==='driving'&&!active){router.push('/driver/trip');return;}
    setDutyBusy(true);setDutyMessage('');
    try{
      await apiRequest<{duty:DriverDuty}>('/api/driver/operations',{method:'PUT',body:change});
      setDutyMessage('Driver status saved.');operations.refresh();
    }catch(error){setDutyMessage(error instanceof Error?error.message:'Driver status could not be saved');operations.refresh();}
    finally{setDutyBusy(false);}
  }
  const sosActive=incidents.data?.incidents.some(i=>i.status==='open')??false;
  const events=operations.data?.attendance.map(e=>({time:e.timestamp?new Date(e.timestamp).toLocaleTimeString():"Time unavailable",msg:e.studentName+": "+(e.status==='picked_up'?'Picked up':'Dropped off'),type:'attendance'}))??[];
  const openTripControl=()=>router.push('/driver/trip');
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

        <PageHeader eyebrow="Driver operations" title="Today's trip" description={`${driverName} · ${bus?.busNumber??(loading?'Loading...':'No assigned bus')} · ${bus?.routeName??(loading?'Loading...':'Not assigned')}`} action={<div className="flex items-center gap-3">
            <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${tripActive ? 'glass-green text-[#00C853]' : 'glass text-gray-400'}`}>
              <span className={`w-2 h-2 rounded-full ${tripActive ? 'bg-[#00C853] animate-pulse' : 'bg-gray-600'}`}/>
              {tripActive ? 'On Trip' : connected?'Off Duty':'Unavailable'}
            </div>
          </div>} />

        {sosActive && (
          <div className="glass-red rounded-2xl p-4 flex items-center gap-4 animate-pulse">
            <span className="text-3xl">🚨</span>
            <div>
              <p className="text-red-400 font-black text-lg">SOS ACTIVE</p>
              <p className="text-gray-300 text-sm">Your SOS incident is open. No automatic emergency dispatch is implied.</p>
            </div>
          </div>
        )}

        {/* Driver Status and Availability */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold text-white mb-4">Current Status</h3>
            <div className="flex items-center gap-4 mb-6 p-4 rounded-xl bg-white/5">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-3xl ${active?'bg-[#00C853]':'bg-[#FFD700]'} bg-opacity-20`}>{active?'🚗':'🅿️'}</div>
              <div><div className="text-2xl font-black neon-text">{driverStatus}</div><div className="text-xs text-gray-500">{active?'On active trip':connected?'No active trip':'Status unavailable'}</div></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {([{label:'Driving',icon:'🚗',value:'driving',color:'text-[#00C853]'},{label:'Idle',icon:'🅿️',value:'idle',color:'text-[#FFD700]'},{label:'Break',icon:'☕',value:'break',color:'text-[#FF5722]'}] as const).map(({label,icon,value,color})=><button key={value} type="button" aria-pressed={duty?.status===value} disabled={dutyBusy||!duty||!myBus} onClick={()=>void updateDuty({status:value})} className={`p-3 rounded-xl transition-all disabled:opacity-50 ${duty?.status===value?'border-2 border-[#00C853] bg-[#00C853]/10':'glass hover:bg-white/5'}`}><div className="text-2xl mb-1">{icon}</div><div className={`text-xs font-semibold ${duty?.status===value?color:'text-gray-400'}`}>{label}</div></button>)}
            </div>
            <p className="text-xs text-gray-500 mt-2">{active?'Self-reported status does not stop GPS or end the trip.':'Start Trip before selecting Driving. Idle and Break are self-reported.'}</p>
          </div>
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold text-white mb-4">Availability</h3>
            <div className={`rounded-xl p-4 mb-6 text-center ${duty?.availability==='available'?'glass-green':duty?.availability==='unavailable'?'bg-[#FF5722]/10 border border-[#FF5722]/30':'glass'}`}><div className={`text-4xl font-black mb-1 ${duty?.availability==='available'?'neon-text':duty?.availability==='unavailable'?'text-[#FF5722]':'text-gray-400'}`}>{duty?.availability==='available'?'● Available':duty?.availability==='unavailable'?'● Unavailable':'Not recorded'}</div><div className="text-xs text-gray-500">{active?'Driver has an active trip':duty?.status==='break'?'Driver is on break':'Driver availability preference'}</div></div>
            <div className="flex gap-3"><button type="button" aria-pressed={duty?.availability==='available'} disabled={dutyBusy||!duty||!myBus||active||duty?.status==='break'} className={`flex-1 py-3 rounded-xl transition-all disabled:opacity-50 ${duty?.availability==='available'?'bg-[#00C853] text-black font-bold':'glass text-gray-400 hover:bg-white/5'}`} onClick={()=>void updateDuty({availability:'available'})}>✓ Available</button><button type="button" aria-pressed={duty?.availability==='unavailable'} disabled={dutyBusy||!duty||!myBus} className={`flex-1 py-3 rounded-xl transition-all disabled:opacity-50 ${duty?.availability==='unavailable'?'bg-[#FF5722] text-white font-bold':'glass text-gray-400 hover:bg-white/5'}`} onClick={()=>void updateDuty({availability:'unavailable'})}>✕ Unavailable</button></div>
          </div>
        </div>

        {dutyMessage&&<p role="status" className="text-sm text-gray-500">{dutyMessage}</p>}
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {metrics.map(metric=><MetricCard key={metric.label} {...metric}/>)}
        </div>

        {/* Trip control + Map */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Trip control */}
          <div className="space-y-4">
            <section aria-label="Live shared journey" className="glass rounded-2xl p-6">
              <h3 className="font-bold text-white mb-4">Trip Control</h3>
              {!tripActive ? (
                <button
                  onClick={openTripControl}
                  className="w-full bg-[#00C853] hover:bg-[#009624] text-black font-black py-4 rounded-xl text-lg transition-all hover:shadow-neon"
                >
                  ▶ Start Trip
                </button>
              ) : (
                <button
                  onClick={openTripControl}
                  className="w-full bg-red-500 hover:bg-red-600 text-white font-black py-4 rounded-xl text-lg transition-all"
                >
                  ⏹ End Trip
                </button>
              )}
              {bus?<article aria-label={"Journey "+bus.busNumber} className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-gray-400">
                  <span>Route: </span><span className="text-white">{bus.routeName??"Not assigned"}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Bus: </span><span className="text-white">{bus.busNumber}</span>
                </div>
                <div data-testid="journey-occupancy" className="flex flex-wrap justify-between text-gray-400">
                  <span>Recorded on board: </span><span className="text-white">{bus.occupancy??"Unavailable"}{bus.capacity?" / "+bus.capacity:""}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Status</span><span className="text-white" data-testid="journey-trip">{tripActive?"Active trip":"No active trip"}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Availability</span><span className="text-white capitalize">{driverAvailability}</span>
                </div>
                {bus.assignedCount!==undefined&&<p data-testid="journey-assigned">Assigned students: {bus.assignedCount}</p>}
              </article>:<p className="mt-4">{loading?"Connecting to shared journey…":error?"Journey unavailable":"No assigned bus available."}</p>}
            </section>

            {/* SOS */}
            <div className="glass rounded-2xl p-6 text-center">
              <h3 className="font-bold text-white mb-3">Emergency SOS</h3>
              <SOSButton size="sm" userName={driverName} busId={bus?.busNumber}/>
              <p className="text-gray-600 text-xs mt-3">Hold for 3 seconds to activate the local emergency alarm; real reporting is separate.</p>
            </div>

            {/* Safety score */}
            <div className="glass rounded-2xl p-6">
              <h3 className="font-bold text-white mb-3">Safety Score</h3>
              <div className="text-5xl font-black neon-text text-center mb-3">—</div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-[#00C853] rounded-full" style={{width:'0%'}}/>
              </div>
              <p className="text-xs text-gray-500 text-center mt-2">Safety score not measured</p>
            </div>
          </div>

          {/* Map */}
          <div className="lg:col-span-2">
            <div className="glass rounded-2xl p-4 h-full">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-white">Live GPS Location</h3>
                {tripActive && <span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full">{operations.data?.lastFixAt?"GPS fix received":"Awaiting GPS"}</span>}
              </div>
              {myRoute&&myBus?<RouteMap key={myRoute.id} routeId={myRoute.id} busId={myBus.id} busNumber={myBus.number} tripId={operations.data?.trip?.id??null}/>:<div className="map-mock map-grid rounded-2xl overflow-hidden relative h-[380px] flex items-center justify-center"><p className="text-gray-500">No assigned route.</p></div>}
            </div>
          </div>
        </div>

        {/* Event log */}
        <div className="glass rounded-2xl p-6">
          <h3 className="font-bold text-white mb-4">📋 Trip Event Log</h3>
          {events.length === 0 ? (
            <p className="text-gray-500 text-sm text-center py-4">No attendance events recorded for this trip.</p>
          ) : (
            <div className="space-y-2">
              {events.map((e, i) => (
                <div key={i} className={`flex items-center gap-3 p-3 rounded-xl text-sm ${e.type==='sos'?'glass-red':'glass'}`}>
                  <span>{e.type==='sos'?'🚨':'✅'}</span>
                  <span className="text-gray-400 text-xs w-20 flex-shrink-0">{e.time}</span>
                  <span className={e.type==='sos'?'text-red-400':'text-white'}>{e.msg}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
