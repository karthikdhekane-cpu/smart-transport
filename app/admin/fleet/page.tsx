'use client';

import { useState } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { BusLocation } from '@/features/gps-tracking/components/live/BusLocation';
import { useGpsFeed } from '@/features/gps-tracking/components/live/useGpsFeed';
import { useAuth } from '@/lib/auth-context';
import type { FleetTracking } from '@/lib/live-gps';

const navItems = [
  { href:'/admin',           icon:'🏠', label:'Dashboard' },
  { href:'/admin/fleet',     icon:'🚌', label:'Fleet Monitor' },
  { href:'/admin/trips',     icon:'📅', label:'Trips' },
  { href:'/admin/analytics', icon:'📊', label:'Analytics' },
  { href:'/admin/drivers',   icon:'👨‍✈️', label:'Drivers' },
  { href:'/admin/students',  icon:'🎓', label:'Students' },
  { href:'/admin/alerts',    icon:'🚨', label:'Alerts' },
  { href:'/admin/routes',    icon:'🗺️', label:'Routes' },
];

const locations = (data: FleetTracking) => data.buses.map(bus => bus.location);

export default function FleetPage() {
  const { currentUser } = useAuth();
  return (
    <DashboardLayout role="admin" navItems={navItems}>
      <h1 className="text-2xl font-black">Fleet Monitor 🚌</h1>
      {currentUser && <FleetLocations key={currentUser.uid}/>}
    </DashboardLayout>
  );
}

function FleetLocations() {
  const [pages, setPages] = useState<string[]>(['']);
  const cursor = pages.at(-1) ?? '';
  return <FleetPageLocations key={cursor} cursor={cursor}
    onPrevious={pages.length > 1 ? () => setPages(pages.slice(0, -1)) : undefined}
    onNext={next => setPages([...pages, next])}/>;
}

function FleetPageLocations({ cursor, onPrevious, onNext }: {
  cursor: string;
  onPrevious?: () => void;
  onNext: (cursor: string) => void;
}) {
  const feed = useGpsFeed('/api/gps?fleet=1' + (cursor ? '&after=' + encodeURIComponent(cursor) : ''), locations);
  const data = feed?.data;
  const [selected,setSelected]=useState<string|null>(null);
  const selectedBus=data?.buses.find(bus=>bus.busId===selected);
  const nextCursor = data?.nextCursor;
  return (
    <section className="mt-5">
      <p className="text-sm mb-4">Vehicle locations from driver GPS. Speed is unavailable.</p>
      {!data && <p role="status">{feed?.error ?? 'Connecting to the location service'}</p>}
      {data && data.buses.length === 0 && <p role="status">No buses found</p>}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="space-y-3">
          {data?.buses.map(bus => <article key={bus.busId} className={`glass rounded-2xl p-4 hover-card transition-all ${selected===bus.busId?'border border-[#00C853]/50':''}`} aria-label={bus.busNumber}>
            <button className="w-full flex items-center justify-between mb-2 text-left" onClick={()=>setSelected(selected===bus.busId?null:bus.busId)}><h2 className="font-bold text-white">{bus.busNumber}</h2><span className={`text-xs px-2 py-0.5 rounded-full ${bus.active?'bg-[#00C853]/20 text-[#00C853]':'bg-white/10 text-gray-400'}`}>{bus.active?'Active trip':'No active trip'}</span></button>
            <div className="text-xs text-gray-400 space-y-1"><BusLocation bus={bus} age={feed?.age??0}/></div>
          </article>)}
        </div>
        <div className="lg:col-span-2 glass rounded-2xl p-4"><div className="flex items-center justify-between mb-4"><h3 className="font-bold text-white">{selectedBus?selectedBus.busNumber:'All Buses'}</h3><span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full">Live</span></div>
          <div className="min-h-64 glass rounded-xl p-5">{selectedBus?<BusLocation bus={selectedBus} age={feed?.age??0}/>:<div className="flex h-56 items-center justify-center text-gray-400 text-sm text-center">Select a registered bus to inspect its current real GPS location and optional map.</div>}</div>
          {selectedBus&&<div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">{['Speed','Occupancy','ETA','Safety'].map(label=><div className="glass rounded-xl p-3 text-center" key={label}><div className="text-sm font-bold neon-text">—</div><div className="text-xs text-gray-500">{label}</div></div>)}</div>}
        </div>
      </div>
      <nav aria-label="Fleet pages" className="flex gap-4 mt-4">
        {onPrevious && <button type="button" className="btn-primary" onClick={onPrevious}>Previous</button>}
        {nextCursor && <button type="button" className="btn-primary" onClick={() => onNext(nextCursor)}>Next</button>}
      </nav>
    </section>
  );
}
