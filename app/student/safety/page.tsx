'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import IncidentReporter from '@/components/safety/IncidentReporter';
import SOSButton from '@/components/sos/SOSButton';

const navItems = [
  { href:'/student', icon:'🏠', label:'Dashboard' },
  { href:'/student/tracking', icon:'🗺️', label:'Live Tracking' },
  { href:'/student/eta', icon:'⏱️', label:'ETA & Alarm' },
  { href:'/student/notifications', icon:'🔔', label:'Notifications' },
  { href:'/student/lost-found', icon:'📦', label:'Lost & Found' },
  { href:'/student/safety', icon:'🛡️', label:'Safety' },
];


export default function SafetyPage() {
 return <DashboardLayout role="student" navItems={navItems}><div className="space-y-6">
 <div><h1 className="text-2xl font-black text-[#0f172a]">Safety Center 🛡️</h1><p className="text-[#64748b] text-sm mt-1">Your safety is our top priority</p></div>
 <div className="grid lg:grid-cols-2 gap-6">
 <div className="glass rounded-2xl p-8 flex flex-col items-center text-center"><h3 className="font-bold text-[#0f172a] mb-1 text-lg">🚨 Emergency SOS</h3><p className="text-[#64748b] text-sm mb-6">Hold for 3 seconds to activate the local emergency alarm.</p><SOSButton size="lg"/><p className="text-[#94a3b8] text-xs mt-5">CampBus is not emergency dispatch. For immediate danger contact local emergency services.</p></div>
 <div className="glass rounded-2xl p-8"><div className="flex items-center justify-between mb-4"><h3 className="font-bold text-[#0f172a] text-lg">👩‍🦺 Women Safety Mode</h3><span className="text-xs text-gray-500">Not configured</span></div><p className="text-[#64748b] text-sm mb-5">Enhanced monitoring and automatic unusual-stop alerts are not configured.</p><div className="space-y-2.5">{['Unusual night stop detection','Auto-alert if bus stops >10 min','Emergency contact notification','Live location sharing','Panic button activation'].map(f=><div key={f} className="flex items-center gap-2.5 text-sm"><span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 bg-[#e2e8f0] text-[#94a3b8]">○</span><span className="text-[#64748b]">{f}</span></div>)}</div></div>
 </div><div id="sos-report"><IncidentReporter/></div>
 <section aria-label="Emergency Contacts" className="glass rounded-2xl p-6"><h3 className="font-bold text-[#0f172a] mb-4">Emergency Contacts</h3><div className="grid md:grid-cols-3 gap-4">{[{name:'College Office',icon:'🏫'},{name:'Parent',icon:'👨‍👩‍👧'},{name:'Police Control',icon:'👮',number:'112'}].map(c=><div key={c.name} className="rounded-xl p-4 flex items-center gap-3 border border-[#e2e8f0] bg-white/60 hover-card"><span aria-hidden="true" className="text-2xl">{c.icon}</span><div><div className="text-sm font-semibold text-[#0f172a]">{c.name}</div>{c.number?<><a href="tel:112" aria-label="Call 112 India emergency response" className="inline-flex min-h-11 items-center font-bold text-[#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]">112</a><div className="text-xs text-slate-500">India emergency response</div></>:<div className="text-xs text-gray-500 font-medium">Not configured</div>}</div></div>)}</div><p className="text-xs text-slate-500 mt-3">College and parent phone numbers must be verified and authorized before they appear here. 112 is India’s official emergency response number.</p></section>
 </div></DashboardLayout>;
}
