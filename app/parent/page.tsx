'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import FamilyDashboard, { OriginalMap, unavailable, type FamilyView } from '@/components/journey/FamilyDashboard';
import OccupancyBar from '@/components/ui/OccupancyBar';
import AlertBanner from '@/components/ui/AlertBanner';
const navItems = [
  { href:'/parent',          icon:'🏠', label:'Dashboard' },
  { href:'/parent/tracking', icon:'🗺️', label:'Bus Tracking' },
  { href:'/parent/notifications', icon:'🔔', label:'Notifications' },
];

export default function ParentDashboard() {
  return <DashboardLayout role="parent" navItems={navItems} userName="Parent"><FamilyDashboard role="parent" render={data => <OriginalDashboard data={data}/>}/></DashboardLayout>;
}
function OriginalDashboard({data}:{data:FamilyView}) {
  const {notifications,bus,child,location,stops,selected,setStopId,eta,occupancy,capacity,viewer,personStatus,alert,alarmReached,syncText,feed,selectStudent,cards,mapBuses,mapRoute}=data;
  const Wrapper = bus ? 'article' : 'div';
  return (
      <section aria-label="Live shared journey" className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-black text-white">Parent Dashboard 👋</h1>
            <p className="text-gray-400 text-sm mt-1">{child ? 'Tracking ' + child.name + (child.rollNo ? ' · ' + child.rollNo : '') : 'No linked student available'}</p>
            {viewer && <p className="text-gray-500 text-xs mt-1">Signed in as {viewer}</p>}
            <p role="status" className="text-xs text-gray-400 mt-1">{syncText}</p>
          </div>
          <div className="flex items-center gap-2 glass-green rounded-full px-4 py-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-[#00C853]"/>
            <span className="text-[#00C853] font-semibold">{bus ? bus.busNumber + (location ? ' Live' : ' Assigned') : 'No assigned bus'}</span>
          </div>
        </div>

        {feed && feed.students.length > 1 && <label className="block text-sm text-gray-500">Linked student<select className="ml-2 max-w-full rounded-xl border bg-white p-2 text-[#0f172a]" value={feed.studentId ?? ''} onChange={e=>selectStudent(e.target.value)}>{feed.students.map(student=><option key={student.id} value={student.id}>{student.name}</option>)}</select></label>}
        <Wrapper aria-label={bus ? 'Journey ' + bus.busNumber : undefined} className="space-y-6">
        {/* Alert */}
        <AlertBanner key={alert} type={alarmReached ? 'warning' : 'info'} message={alert} />
        {bus && <div className="flex gap-2 flex-wrap text-xs text-gray-400"><span data-testid="journey-trip">{bus.active ? 'Active trip' : 'No active trip'}</span></div>}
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

        {/* Child Info Card */}
        <div className="glass rounded-2xl p-6">
          <h3 className="font-bold text-white mb-4">👤 Student Information</h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label:'Name', value:child?.name ?? unavailable },
              { label:'Roll Number', value:child?.rollNo ?? unavailable },
              { label:'Assigned Bus', value:bus?.busNumber ?? unavailable },
              { label:'Pickup Stop', value:unavailable },
              { label:'Phone', value:unavailable },
              { label:'Route', value:bus?.routeName ?? unavailable },
            ].map((info) => (
              <div key={info.label} className="bg-[#f8fafc] rounded-xl p-3 min-w-0">
                <div className="text-xs text-gray-500 mb-1">{info.label}</div>
                <div className="text-sm font-semibold text-[#0f172a] break-words">{info.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Student Status Card */}
        <div className="glass rounded-2xl p-6">
          <h3 className="font-bold text-white mb-4">🚶 Student Status</h3>
          <div className="flex items-center gap-4">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center text-3xl ${
              personStatus === 'picked_up' ? 'bg-[#00C853]/20' :
              personStatus === 'dropped_off' ? 'bg-[#2196F3]/20' :
              'bg-[#FFD700]/20'
            }`}>
              {personStatus === 'picked_up' ? '🚌' :
               personStatus === 'dropped_off' ? '🏠' :
               personStatus === 'waiting' ? '⏳' : '❓'}
            </div>
            <div className="flex-1">
              <div className="text-lg font-bold text-white" data-testid={personStatus ? "journey-personal-status" : undefined}>
                {personStatus === 'picked_up' ? 'Picked up · On bus' :
                 personStatus === 'dropped_off' ? 'Dropped off' :
                 personStatus === 'waiting' ? 'Waiting for Pickup' : 'Unknown'}
              </div>
              <div className="text-sm text-gray-400">
                {personStatus === 'picked_up' ? 'Child is on the bus' :
                 personStatus === 'dropped_off' ? 'Drop-off recorded by the driver' :
                 personStatus === 'waiting' ? 'No pickup recorded for this trip' : 'Status not available'}
              </div>
            </div>
          </div>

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
                      <div className="text-[10px] text-gray-600">{stop.scheduledTime ?? unavailable}</div>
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

        {/* Notifications */}
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h3 className="font-bold text-white">🔔 Recent Notifications</h3>
            <span className="text-xs text-[#00C853] glass-green px-2 py-1 rounded-full">{notifications.error || notifications.loading ? "Unavailable" : notifications.unreadCount + " unread"}</span>
          </div>
          <div className="space-y-3">
            {notifications.loading ? <p className="text-xs text-gray-500">Loading notifications…</p> : notifications.error ? <p className="text-xs text-gray-500">{notifications.error}</p> : notifications.items.slice(0, 3).map((n) => (
              <div key={n.id} className={`flex items-start gap-3 p-3 rounded-xl text-sm ${n.read ? 'opacity-50' : 'glass-green'}`}>
                <span>{n.type==='STUDENT_PICKED_UP'||n.type==='STUDENT_DROPPED_OFF'?'🚌':'ℹ️'}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-xs leading-relaxed break-words">{n.message}</p>
                  <p className="text-gray-500 text-[10px] mt-1">{new Date(n.timestamp).toLocaleTimeString()}</p>
                </div>
              </div>
            ))}
            {!notifications.loading && !notifications.error && notifications.items.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <div className="text-4xl mb-2">🔔</div>
                <p className="text-sm">No notifications yet</p>
              </div>
            )}
          </div>
        </div>
      </Wrapper></section>
  );
}
