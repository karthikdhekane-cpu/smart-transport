'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api-client';
import type { EtaAlarm, EtaFeed, EtaStop } from '@/lib/live-eta';
import type { LiveLocation } from '@/lib/live-gps';
import { useGpsFeed } from '@/features/gps-tracking/components/live/useGpsFeed';
import {configuredRoadPoints,configuredMapStops,configuredCampusMarkers} from '@/lib/campus-route';
import { GoogleMapToggle } from '@/features/gps-tracking/components/live/GoogleMapToggle';
import { useLiveNotifications } from '@/features/notifications/live/useLiveNotifications';

type FamilyRole = 'student' | 'parent';
type Status = 'waiting' | 'picked_up' | 'dropped_off';
type Student = { id: string; name: string; rollNo: string | null };
type Journey = {
  busId: string; busNumber: string; routeName: string | null; driverName: string | null;
  active: boolean; tripId: string | null; occupancy: number | null; capacity: number | null;
  personalStatus: Status | null; personalTime: number | null;
};
type JourneyFeed = { buses: Journey[]; viewerName?: string | null; students: Student[]; studentId: string | null };
type JourneyState = { key: string; feed: JourneyFeed | null; lastSync: number; error: boolean };
type EtaState = { data: EtaFeed | null; age: number; error?: string } | null;
const unavailable = 'Unavailable';
const statuses: Record<Status, string> = { waiting: 'Waiting for pickup', picked_up: 'Picked up · On bus', dropped_off: 'Dropped off' };
const etaLocations = (value: EtaFeed) => [value.location];

export default function FamilyDashboard({ role, render }: { role: FamilyRole; render: FamilyRenderer }) {
  const { currentUser, role: verifiedRole, displayName } = useAuth();
  return currentUser && verifiedRole === role ? <FamilyJourney key={currentUser.uid + ':' + role} role={role} uid={currentUser.uid} name={displayName} render={render}/> :
    <FamilyContent role={role} render={render} name={null} feed={null} syncText="Connecting to shared journey…" etaFeed={null} selection="" selectStudent={() => {}}/>;
}

function FamilyJourney({ role, uid, name, render }: { role: FamilyRole; uid: string; name: string | null; render: FamilyRenderer }) {
  const [selection, setSelection] = useState('');
  const [state, setState] = useState<JourneyState | null>(null);
  const key = JSON.stringify([uid, role, selection]);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    const endpoint = '/api/journey' + (role === 'parent' && selection ? '?studentId=' + encodeURIComponent(selection) : '');
    async function poll() {
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 8_000);
      try {
        const incoming = await apiRequest<JourneyFeed>(endpoint, { signal: controller.signal });
        if (!disposed) setState({ key, feed: incoming, lastSync: Date.now(), error: false });
      } catch {
        if (!disposed) setState({ key, feed: null, lastSync: 0, error: true });
      } finally {
        clearTimeout(timeout);
        if (!disposed) timer = setTimeout(poll, 5_000);
      }
    }
    void poll();
    return () => { disposed = true; clearTimeout(timer); request?.abort(); };
  }, [key, role, selection]);
  const safe = state?.key === key ? state : null;
  const feed = safe?.feed ?? null;
  const syncText = safe?.error ? 'Disconnected — shared journey unavailable' : safe?.lastSync ? 'Last synchronized ' + new Date(safe.lastSync).toLocaleTimeString() : 'Connecting to shared journey…';
  const bus = feed?.buses[0];
  const props = { role, name, feed, syncText, selection, selectStudent: setSelection, render };
  return bus && feed ? <FamilyEta key={JSON.stringify([feed.studentId, bus.busId, bus.tripId, bus.routeName])} {...props} studentId={feed.studentId}/> :
    <FamilyContent key={selection} {...props} etaFeed={null}/>;
}

type FamilyProps = { render: FamilyRenderer; role: FamilyRole; name: string | null; feed: JourneyFeed | null; syncText: string; selection: string; selectStudent: (value: string) => void };

function FamilyEta({ studentId, ...props }: FamilyProps & { studentId: string | null }) {
  const endpoint = '/api/eta' + (props.role === 'parent' && studentId ? '?studentId=' + encodeURIComponent(studentId) : '');
  const feed = useGpsFeed<EtaFeed>(endpoint, etaLocations);
  return <FamilyContent {...props} etaFeed={feed}/>;
}

/** The original dashboard grid, using only the current authorized route and location. */
function FamilyContent({ role, name, feed, syncText, selectStudent, etaFeed, render }: FamilyProps & { etaFeed: EtaState }) {
  const parent = role === 'parent';
  const notifications = useLiveNotifications(role);
  const bus = feed?.buses[0];
  const child = feed?.students.find(student => student.id === feed.studentId);
  const eta = etaFeed?.data && bus && etaFeed.data.busId === bus.busId && etaFeed.data.tripId === bus.tripId &&
    etaFeed.data.route?.name === (bus.routeName ?? undefined) ? etaFeed.data : null;
  const stale = !!eta?.stale || !!(eta?.location && etaFeed && etaFeed.age >= eta.location.validForMs);
  const location = !stale ? eta?.location ?? null : null;
  const stops = eta?.route?.stops ?? [];
  const [stopId, setStopId] = useState('');
  const selected = stops.find(stop => stop.id === (stopId || eta?.pickupStopId || eta?.alarm?.stopId));
  const estimate = selected && !stale ? eta?.estimates.find(item => item.stopId === selected.id)?.etaSeconds ?? null : null;
  const etaMinutes = estimate !== null ? Math.max(1, Math.ceil(estimate / 60)) : null;
  const alarmEstimate = !stale && eta?.alarm ? eta.estimates.find(item => item.stopId === eta.alarm?.stopId && item.source !== 'rough')?.etaSeconds ?? null : null;
  const alarmReached = !!(eta?.alarm && eta.tripId && alarmEstimate !== null && alarmEstimate <= eta.alarm.minutes * 60);
  const alarmStop = stops.find(stop => stop.id === eta?.alarm?.stopId);
  const speed = !stale ? eta?.speedKmh ?? null : null;
  const occupancy = bus?.occupancy ?? null;
  const capacity = bus?.capacity ?? null;
  const occupancyPct = occupancy !== null && capacity ? Math.round(occupancy / capacity * 100) : null;
  const viewer = feed?.viewerName ?? name;
  const personStatus = bus?.personalStatus ?? null;
  const alert = alarmReached && alarmStop ? `Arrival reminder: the GPS estimate to ${alarmStop.name} is within your saved lead time.` : etaMinutes !== null && selected && bus ? `${bus.busNumber} is approximately ${etaMinutes} min from ${selected.name}` :
    !feed ? 'Waiting for verified journey information.' : !bus ? 'No assigned bus available.' : !bus.active ? 'No active trip for your assigned bus.' :
    stale ? 'Bus location is stale; ETA unavailable.' : !location ? 'Awaiting driver location sharing.' : 'Select a configured route stop to view an arrival estimate.';

  const cards = [
    { label:'ETA', value:etaMinutes === null ? unavailable : etaMinutes + ' min', icon:'⏱️', color:'green', sub:selected ? ((eta?.estimates.find(x=>x.stopId===selected.id)?.source==='rough'?'Rough estimate to ':'Estimate to ') + selected.name) : 'Select a route stop' },
    { label:'Bus Speed', value:speed === null ? unavailable : speed + ' km/h', icon:'🚀', color:'gold', sub:speed === null ? 'Requires reliable GPS' : 'Measured GPS speed' },
    { label:'Occupancy', value:occupancy !== null ? occupancy + '/' + (capacity ?? '?') : unavailable, icon:'👥', color:'green', sub:occupancyPct === null ? 'Recorded attendance only' : occupancyPct + '% full' },
    { label:'Safety Score', value:unavailable, icon:'🛡️', color:'gold', sub:'No verified score' },
  ];
  const mapBuses = location && bus ? [{id:bus.busNumber,lat:location.lat,lng:location.lng,color:'#059669',status:'live',headingDeg:location.headingDeg}] : [];
  const mapRoute = stops.length ? {stops,name:eta?.route?.name,color:'#059669',plannedDeparture:!!eta&&!stale&&!location&&(!eta.active||eta.reason==='no-fix')} : undefined;
  return render({ parent, notifications, bus, child, location, stops, selected, setStopId, eta, occupancy, capacity,
    viewer, personStatus, alert, alarmReached, syncText, feed, selectStudent, cards, mapBuses, mapRoute });
}

export type FamilyView = {
  parent:boolean; notifications:ReturnType<typeof useLiveNotifications>; bus:Journey|undefined; child:Student|undefined;
  location:LiveLocation|null; stops:EtaStop[]; selected:EtaStop|undefined; setStopId:(id:string)=>void; eta:EtaFeed|null;
  occupancy:number|null; capacity:number|null; viewer:string|null|undefined; personStatus:Status|null; alert:string; alarmReached:boolean;
  syncText:string; feed:JourneyFeed|null; selectStudent:(id:string)=>void; cards:{label:string; value:string; icon:string; color:string; sub:string}[];
  mapBuses:{id:string;lat:number;lng:number;color:string;status:string;headingDeg?:number}[]; mapRoute:{stops:EtaStop[];color:string;name?:string;plannedDeparture?:boolean}|undefined;
};
type FamilyRenderer = (data:FamilyView)=>ReactNode;
export { statuses, unavailable };
export function SmartAlarm({ selected, alarm }: { selected: EtaStop | undefined; alarm: EtaAlarm | null }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(minutes: EtaAlarm['minutes']) {
    if (!selected || busy) return;
    setBusy(true); setMessage('');
    try { await apiRequest('/api/eta', {method:'PUT',body:{stopId:selected.id,minutes}}); setMessage('Arrival reminder saved.'); }
    catch { setMessage('Could not save reminder. Check the assigned route.'); }
    finally { setBusy(false); }
  }
  return <div className="glass rounded-2xl p-6"><h3 className="font-bold text-white mb-4">⏰ Smart Alarm</h3>
    <p className="text-gray-400 text-sm mb-4">{selected ? `Get notified when your bus is nearby: ${selected.name}.` : 'Select a configured route stop first.'}</p>
    <div className="space-y-3">{([5,10,15] as const).map(min => <button key={min} type="button" disabled={!selected || busy}
      onClick={() => void save(min)} className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 ${alarm?.stopId === selected?.id && alarm?.minutes === min ? 'glass-green text-[#00C853]' : 'glass text-gray-400 hover:text-white'}`}>{alarm?.stopId === selected?.id && alarm?.minutes === min ? '✓' : '🔔'} Alert {min} min before</button>)}</div>
    {message && <p role="status" className="text-xs text-center text-gray-500 mt-3">{message}</p>}
    <p className="text-gray-500 text-[10px] mt-2">Reminders require fresh data while the page is open. Optional sound is available on the ETA page.</p>
  </div>;
}



interface Bus {
  id: string;
  lat: number;
  lng: number;
  color: string;
  status: string;
  speed?: number;
  headingDeg?:number;
}

interface Stop {
  name: string;
  lat: number;
  lng: number;
}

interface Route {
  name?:string;
  plannedDeparture?:boolean;
  stops: Stop[];
  color: string;
}

interface MapMockProps {
  buses: Bus[];
  route?: Route;
  height?: number;
  showAllBuses?: boolean;
}

// Convert lat/lng to SVG coordinates (simple linear mapping)
function toSVG(lat: number, lng: number, bounds: {minLat:number,maxLat:number,minLng:number,maxLng:number}, w=400, h=300) {
  const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * (w - 40) + 20;
  const y = h - ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * (h - 40) - 20;
  return { x, y };
}

export function OriginalMap({ buses, route, height = 300, }: MapMockProps) {
  const routePoints=configuredRoadPoints(route);
  const campusMarkers=configuredCampusMarkers(route);
  const mapStops=configuredMapStops(route);
  const allLats = [...buses.map(b=>b.lat), ...routePoints.map(s=>s.lat),...mapStops.map(({stop})=>stop.lat)];
  const allLngs = [...buses.map(b=>b.lng), ...routePoints.map(s=>s.lng),...mapStops.map(({stop})=>stop.lng)];
  const bounds = {
    minLat: Math.min(...allLats) - 0.005,
    maxLat: Math.max(...allLats) + 0.005,
    minLng: Math.min(...allLngs) - 0.005,
    maxLng: Math.max(...allLngs) + 0.005,
  };

  const W = 400, H = height;

  return (
    <div className="map-mock map-grid rounded-2xl overflow-hidden relative" style={{height}}>
      <GoogleMapToggle buses={buses} route={route}/>
      <svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0">
        {/* Route polyline */}
        {route && routePoints.length > 1 && (
          <polyline
            points={routePoints.map(s => {
              const {x,y} = toSVG(s.lat, s.lng, bounds, W, H);
              return `${x},${y}`;
            }).join(' ')}
            stroke={route?.color??'#059669'}
            strokeWidth="2.5"
            fill="none"
            strokeDasharray="8 4"
            className="route-line"
            opacity="0.8"
          />
        )}

        {/* Stop markers */}
        {mapStops.map(({stop,index:i}) => {
          const {x,y} = toSVG(stop.lat, stop.lng, bounds, W, H);
          return (
            <g key={stop.name}>
              <circle cx={x} cy={y} r="5" fill={route?.color??'#059669'} opacity="0.8"/>
              <circle cx={x} cy={y} r="8" fill="none" stroke={route?.color??'#059669'} strokeWidth="1" opacity="0.3"/>
              {i === 0 || i === (route?.stops.length??0)-1 ? (
                <text x={x+10} y={y+4} fill="#334155" fontSize="9" opacity="0.9">{stop.name.split(' ')[0]}</text>
              ) : null}
            </g>
          );
        })}

        {campusMarkers.map(({key,point,title,combined})=>{const {x,y}=toSVG(point.lat,point.lng,bounds,W,H);const planned=key==='origin'&&!!route?.plannedDeparture&&!buses.length;return <g key={key} aria-label={planned?'KLEIT planned departure · awaiting GPS (not live)'+(combined?' · return to campus':''):title}><circle cx={x} cy={y} r={planned?12:8} fill={planned?'#64748b':'#2563eb'} stroke="white" strokeWidth="2" strokeDasharray={planned?'3 2':undefined}/><text x={x} y={y+4} textAnchor="middle" fontSize="10" fill="white">{planned?'🚌':combined?'↻':'K'}</text><text x={x+13} y={y+4} fontSize="9" fill="#334155">{planned?'Planned departure':combined?'KLEIT start & return':key==='origin'?'KLEIT departure':'KLEIT return'}</text></g>})}
        {/* Bus markers */}
        {buses.map((bus) => {
          const {x,y} = toSVG(bus.lat, bus.lng, bounds, W, H);
          return (
            <g key={bus.id}>
              {/* Pulse ring */}
              <circle cx={x} cy={y} r="20" fill="none" stroke={bus.color} strokeWidth="1.5" opacity="0.3" className="pulse-ring"/>
              {/* Bus circle */}
              <circle cx={x} cy={y} r="10" fill={bus.color} className="bus-pulse"/>
              {bus.headingDeg!==undefined&&<path d={`M ${x-4} ${y-13} L ${x} ${y-20} L ${x+4} ${y-13} Z`} fill="#059669" transform={`rotate(${bus.headingDeg} ${x} ${y})`}/>}
              {/* Bus icon text */}
              <text x={x} y={y+4} textAnchor="middle" fontSize="10" fill="black" fontWeight="bold">🚌</text>
              {/* Label */}
              <rect x={x-18} y={y-28} width="36" height="14" rx="4" fill="rgba(255,255,255,0.92)"/>
              <text x={x} y={y-18} textAnchor="middle" fontSize="8" fill={bus.color} fontWeight="bold">{bus.id}</text>
            </g>
          );
        })}
      </svg>

      {allLats.length === 0 && <div className="absolute inset-0 grid place-items-center text-xs text-gray-500">No authorized route coordinates available</div>}
      {/* Legend */}
      <div className="absolute bottom-3 left-3 flex gap-2">
        <div className="glass rounded-lg px-2 py-1 text-[10px] flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#059669]"/>
          <span className="text-[#475569] font-medium">Bus</span>
        </div>
        <div className="glass rounded-lg px-2 py-1 text-[10px] flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#94a3b8]"/>
          <span className="text-[#475569] font-medium">Stop</span>
        </div>
      </div>

      {/* Live badge */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 glass rounded-full px-2.5 py-1 text-[10px]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#059669] "/>
        <span className="text-[#059669] font-semibold">{buses.length ? 'LIVE GPS' : 'Awaiting GPS'} · schematic</span>
      </div>
    </div>
  );
}
