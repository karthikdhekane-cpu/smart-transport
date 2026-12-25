'use client';
import {useState} from 'react';
import {useLiveNotifications} from '@/features/notifications/live/useLiveNotifications';
const filters=[['all','All'],['unread','Unread'],['STUDENT_PICKED_UP','Pickup'],['STUDENT_DROPPED_OFF','Drop-off'],['ROUTE_CHANGED','Route changes'],['ASSIGNMENT_CHANGED','Assignment changes'],['ADMIN_BROADCAST','Announcements'],['LOST_FOUND_UPDATE','Lost & Found']];
export default function FamilyNotifications({role}:{role:'student'|'parent'}){
 const {items,loading,error,unreadCount,mark,markAll,linkedCount}=useLiveNotifications(role);
 const [filter,setFilter]=useState('all');
 const filtered=items.filter(n=>filter==='all'||(filter==='unread'?!n.read:n.type===filter));
 return <div className="space-y-6"><div className="flex items-center justify-between flex-wrap gap-3"><div><h1 className="text-2xl font-black">Notifications 🔔</h1><p className="text-gray-400 text-sm mt-1">{loading||error?'Unread count unavailable':unreadCount+' unread notifications'}</p></div>
 <button disabled={!unreadCount} onClick={()=>void markAll()} className="glass text-sm text-gray-400 hover:text-white px-4 py-2 rounded-xl transition-all disabled:opacity-50">Mark all read</button></div>
 <div className="flex gap-2 flex-wrap" aria-label="Notification filters">{filters.map(([f,label])=><button key={f} onClick={()=>setFilter(f)} aria-pressed={filter===f} className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${filter===f?'bg-[#00C853] text-black':'glass text-gray-400 hover:text-white'}`}>{label}</button>)}</div>
 {loading&&<p role="status">Loading notifications…</p>}{error&&<p role="alert">{error}</p>}{linkedCount===0&&<p className="text-sm text-gray-500">No linked student profile. Attendance updates require an administrator assignment.</p>}
 <ul className="space-y-3" aria-label="Live notifications">{filtered.map(n=><li key={n.id} data-testid={'notification-'+n.id} className={`rounded-2xl p-4 flex items-start gap-4 hover-card ${!n.read?'glass-green':'glass opacity-70'}`}><span className="text-2xl mt-0.5">{n.type==='STUDENT_PICKED_UP'||n.type==='STUDENT_DROPPED_OFF'?'🚌':'ℹ️'}</span><div className="flex-1 min-w-0"><div className="flex items-center gap-2 mb-1"><h2 className="text-sm font-bold text-[#059669]">{n.title}</h2>{!n.read&&<span className="w-2 h-2 rounded-full bg-[#00C853]"/>}</div><p className="text-gray-300 text-sm break-words">{n.message}</p><div className="flex items-center gap-3 mt-2"><time className="text-xs text-gray-500">{new Date(n.timestamp).toLocaleString()}</time><span className="text-xs text-gray-500">{n.read?"Read":"Unread"}</span></div></div>{!n.read&&<button aria-label="Mark read" onClick={()=>void mark(n.id)} className="text-gray-600 hover:text-white transition-colors text-lg">×</button>}</li>)}</ul>
 {!loading&&!error&&!filtered.length&&<div className="text-center py-12 text-gray-500"><div className="text-4xl mb-3">🔕</div><p>No notifications in this category</p></div>}
 <div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">⚙️ Notification Preferences</h3><p className="text-sm text-gray-500">In-app attendance, route, assignment and announcements are available. Background push and individual delivery preferences are not configured.</p></div>
 </div>;
}
