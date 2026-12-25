'use client';
import { useState } from 'react';
import { NotificationRole, useLiveNotifications } from './useLiveNotifications';

export default function LiveNotificationPage({role}:{role:NotificationRole}) {
  const {items,loading,error,unreadCount,mark,markAll,linkedCount}=useLiveNotifications(role);
  const [filter,setFilter]=useState('all');
  const filters=[['all','All'],['unread','Unread'],['STUDENT_PICKED_UP','Pickup'],['STUDENT_DROPPED_OFF','Drop-off'],['ROUTE_CHANGED','Route changes'],['ASSIGNMENT_CHANGED','Assignment changes'],['ADMIN_BROADCAST','Announcements'],['LOST_FOUND_UPDATE','Lost & Found']];
  const filtered=items.filter(item=>filter==='all'||(filter==='unread'?!item.read:item.type===filter));
  return <section className="space-y-4">
    <div className="flex justify-between gap-4 flex-wrap items-center"><div>
      <h1 className="text-2xl font-bold">Notifications</h1><p className="text-sm text-slate-500">{unreadCount} unread notifications</p>
    </div><button onClick={()=>void markAll()} disabled={!unreadCount} className="btn-primary disabled:opacity-50">Mark all read</button></div>
    <p className="text-sm text-slate-500">In-app notifications from recorded attendance, lost item updates and transport announcements. Delivery outside CampBus is not configured.</p>
    <div className="flex flex-wrap gap-2" aria-label="Notification filters">{filters.map(([id,label])=><button className={'rounded-lg px-4 py-2 border text-sm '+(filter===id?'bg-green-100 border-green-600 text-green-900':'bg-white text-slate-700')} aria-pressed={filter===id} onClick={()=>setFilter(id)} key={id}>{label}</button>)}</div>
    {loading && <p role="status">Loading notifications…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {linkedCount===0 && (role==='student'||role==='parent') && <p className="text-sm text-slate-600">No linked student profile. Attendance updates will appear after your transport administrator links your account.</p>}
    {!loading && !error && filtered.length===0 && <p className="rounded-xl bg-white p-6">No notifications to display.</p>}
    <ul className="space-y-3" aria-label="Live notifications">{filtered.map(item=><li key={item.id} className="glass rounded-xl p-4 border border-slate-200 space-y-1">
      <div className="flex justify-between gap-3 items-start"><h2 className="font-semibold text-slate-900">{item.title}</h2>{!item.read&&<button className="text-sm underline text-green-800" onClick={()=>void mark(item.id)}>Mark read</button>}</div>
      <p className="text-sm text-slate-700">{item.message}</p>
      <time className="text-xs text-slate-500" dateTime={new Date(item.timestamp).toISOString()}>{new Date(item.timestamp).toLocaleString()}</time>
      <span className="ml-3 text-xs text-slate-500">{item.read?'Read':'Unread'}</span>
    </li>)}</ul>
  </section>;
}
