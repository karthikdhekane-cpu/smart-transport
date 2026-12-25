'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import FamilyDashboard, { OriginalMap, SmartAlarm, statuses, unavailable, type FamilyView } from '@/components/journey/FamilyDashboard';
import OccupancyBar from '@/components/ui/OccupancyBar';
import AlertBanner from '@/components/ui/AlertBanner';
import { formatStopArrival } from '@/lib/live-eta';
import SOSButton from '@/components/sos/SOSButton';
const navItems = [
  { href:'/student',          icon:'🏠', label:'Dashboard' },
  { href:'/student/tracking', icon:'🗺️', label:'Live Tracking' },
  { href:'/student/eta',      icon:'⏱️', label:'ETA & Alarm' },
  { href:'/student/notifications', icon:'🔔', label:'Notifications' },
  { href:'/student/lost-found',    icon:'📦', label:'Lost & Found' },
  { href:'/student/safety',        icon:'🛡️', label:'Safety' },
];

export default function StudentDashboard() {
  return <DashboardLayout role="student" navItems={navItems} userName="Student"><FamilyDashboard role="student" render={data => <OriginalDashboard data={data}/>}/></DashboardLayout>;
}
function OriginalDashboard({data}:{data:FamilyView}) {
  const {notifications,bus,location,stops,selected,setStopId,eta,occupancy,capacity,viewer,personStatus,alert,alarmReached,syncText,cards,mapBuses,mapRoute}=data;
  const Wrapper = bus ? 'article' : 'div';
  return (
      <section aria-label="Live shared journey" className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-black text-white">{'Good Morning, ' + (viewer ?? 'Student') + ' 👋'}</h1>
            <p className="text-gray-400 text-sm mt-1">{bus?.routeName ?? 'No assigned route available'}</p>
            {viewer && <p className="text-gray-500 text-xs mt-1">Signed in as {viewer}</p>}
            <p role="status" className="text-xs text-gray-400 mt-1">{syncText}</p>
          </div>
          <div className="flex items-center gap-2 glass-green rounded-full px-4 py-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-[#00C853]"/>
            <span className="text-[#00C853] font-semibold">{bus ? bus.busNumber + (location ? ' Live' : ' Assigned') : 'No assigned bus'}</span>
          </div>
        </div>


        <Wrapper aria-label={bus ? 'Journey ' + bus.busNumber : undefined} className="space-y-6">
        {/* Alert */}
        <AlertBanner key={alert} type={alarmReached ? 'warning' : 'info'} message={alert} />
        {bus && <div className="flex gap-2 flex-wrap text-xs text-gray-400"><span data-testid="journey-trip">{bus.active ? 'Active trip' : 'No active trip'}</span>{personStatus && <span data-testid="journey-personal-status">Student status: {statuses[personStatus]}</span>}</div>}
        {/* Top cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((c) => (
            <div key={c.label} className={`${c.color==='gold'?'glass-gold':'glass-green'} rounded-2xl p-4 hover-card min-w-0`}>
              <div className="text-2xl mb-2">{c.icon}</div>
              <div className={`text-xl font-black break-words ${c.color==='gold'?'gold-text':'neon-text'}`} data-testid={c.label === "ETA" ? "eta-value" : undefined}>{c.value}</div>
              <div className="text-xs text-gray-400 mt-0.5">{c.label}</div>
              <div className="text-xs text-gray-600">{c.sub}</div>
            </div>
          ))}
        </div>

        {/* Map + Info */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Map */}
          <div className="lg:col-span-2">
            <div className="glass rounded-2xl p-4">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <h2 className="font-bold text-white">Live Bus Location</h2>
                <span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full">{location ? 'Auto-updating' : 'Location unavailable'}</span>
              </div>
              <OriginalMap buses={mapBuses} route={mapRoute} height={320}/>
            </div>
          </div>

          {/* Right panel */}
          <div className="space-y-4">
            {/* Route stops */}
            <div className="glass rounded-2xl p-4">
              <h3 className="font-bold text-white mb-4 text-sm">Route Progress</h3><p className="text-xs text-gray-500 mb-3">Route: {bus?.routeName ?? "Not assigned"}</p>
              <div className="space-y-3">
                {!stops.length && <p className="text-xs text-gray-500">No configured stops available.</p>}
                {stops.map((stop) => (
                  <button key={stop.id} type="button" className="flex items-center gap-3 text-left w-full" onClick={()=>setStopId(stop.id)} aria-pressed={selected?.id===stop.id}>
                    <div className={`w-3 h-3 rounded-full flex-shrink-0 ${selected?.id === stop.id ? 'bg-[#FFD700]' : 'bg-white/20'}`}/>
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium truncate ${selected?.id === stop.id ? 'text-white' : 'text-gray-600'}`}>{stop.name}{eta?.pickupStopId===stop.id?' · Pickup stop':''}</div>
                      <div className="text-[10px] text-gray-600">{formatStopArrival(eta,stop.id,!location&&!!eta?.active)}</div>
                    </div>
                    {selected?.id === stop.id && <span className="text-[10px] text-[#FFD700] font-bold">SELECTED</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* Occupancy */}
            <div className="glass rounded-2xl p-4">
              <h3 className="font-bold text-white mb-3 text-sm">Bus Occupancy</h3>
              {occupancy !== null && capacity !== null && capacity > 0 ? <OccupancyBar current={occupancy} total={capacity}/> : <p className="text-xs text-gray-500">Unavailable</p>}
              <p data-testid={bus ? "journey-occupancy" : undefined} className="text-xs text-gray-500 mt-2">Recorded on board: {occupancy ?? unavailable}{capacity !== null ? " / " + capacity : ""}</p>
            </div>

            {/* Driver info */}
            <div className="glass rounded-2xl p-4">
              <h3 className="font-bold text-white mb-3 text-sm">Driver Info</h3>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#00C853]/20 flex items-center justify-center text-lg">👨‍✈️</div>
                <div>
                  <div className="text-sm font-semibold text-white">Driver: {bus?.driverName ?? 'Not assigned'}</div>
                  <div className="text-xs text-gray-400">Contact unavailable</div>
                  <div className="text-xs text-[#00C853] mt-0.5">Safety: Unavailable</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom row */}
        <div className="grid lg:grid-cols-3 gap-6">
          <SmartAlarm selected={selected} alarm={eta?.alarm ?? null}/>

          {/* Notifications */}
          <div className="glass rounded-2xl p-6">
            <h3 className="font-bold text-white mb-4">🔔 Notifications</h3>
            <div className="space-y-3">
              {notifications.loading ? <p className="text-xs text-gray-500">Loading notifications…</p> : notifications.error ? <p className="text-xs text-gray-500">{notifications.error}</p> : notifications.items.slice(0,3).map((n) => (
                <div key={n.id} className={`flex items-start gap-3 p-3 rounded-xl text-sm ${n.read ? 'opacity-50' : 'glass-green'}`}>
                  <span>{n.type==='STUDENT_PICKED_UP'||n.type==='STUDENT_DROPPED_OFF'?'🚌':'ℹ️'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-xs leading-relaxed break-words">{n.message}</p>
                    <p className="text-gray-500 text-[10px] mt-1">{new Date(n.timestamp).toLocaleTimeString()}</p>
                  </div>
                </div>
              ))}
              {!notifications.loading && !notifications.error && !notifications.items.length && <p className="text-sm text-gray-500">No notifications yet</p>}
            </div>
          </div>

          {/* SOS */}
          <div className="glass rounded-2xl p-6 flex flex-col items-center justify-center text-center">
            <h3 className="font-bold text-[#0f172a] mb-2">🚨 Emergency SOS</h3>
            <p className="text-[#64748b] text-xs mb-5">Hold for 3 seconds to activate the local emergency alarm</p>
            <SOSButton size="md" userName={viewer??undefined} busId={bus?.busNumber}/>
            <p className="text-[#94a3b8] text-xs mt-4">Reports are stored for administrator review.</p>
          </div>
        </div>
      </Wrapper></section>
  );
}
