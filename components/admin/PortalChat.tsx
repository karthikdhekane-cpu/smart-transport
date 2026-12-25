'use client';
import { useEffect,useState } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { adminNav,dateLabel } from '@/components/admin/operations';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api-client';
type Role='student'|'driver'|'parent'|'admin';
type Contact={uid:string;name:string;role:string};
type Message={id:string;senderRole:Role;senderName:string;message:string;timestamp:number};
type Conversation={contact:Contact;messages:Message[];hasMore:boolean};
type Nav={href:string;icon:string;label:string};
const nav=(role:Role):Nav[]=>role==='admin'?adminNav:[{href:'/'+role,icon:'⌂',label:'Dashboard'},{href:'/'+role+'/chat',icon:'💬',label:'Support chat'}];
export default function PortalChat({role}:{role:Role}){
 const{currentUser}=useAuth();const[contacts,setContacts]=useState<Contact[]>([]);const[contactLimit,setContactLimit]=useState(false);const[thread,setThread]=useState('');const[data,setData]=useState<Conversation|null>(null);const[error,setError]=useState('');const[message,setMessage]=useState('');const[busy,setBusy]=useState(false);const[notice,setNotice]=useState('');const[revision,setRevision]=useState(0);
 const selected=role==='admin'?thread:currentUser?.uid;
 useEffect(()=>{if(!currentUser?.uid||role!=='admin')return;let active=true;const ctrl=new AbortController();apiRequest<{contacts:Contact[];hasMore:boolean}>('/api/chat',{signal:ctrl.signal}).then(d=>{if(active){setContacts(d.contacts);setContactLimit(d.hasMore)}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false;ctrl.abort()}},[currentUser?.uid,role,revision]);
 useEffect(()=>{setData(null);setNotice('');if(!selected)return;let active=true;let timer:ReturnType<typeof setTimeout>;let ctrl:AbortController;
 const load=async()=>{ctrl=new AbortController();try{const d=await apiRequest<Conversation>('/api/chat?thread='+encodeURIComponent(selected),{signal:ctrl.signal});if(active){setData(d);setError('')}}catch(e){if(active){setData(null);setError(e instanceof Error?e.message:'Conversation unavailable')}}finally{if(active)timer=setTimeout(load,15000)}};void load();
 return()=>{active=false;clearTimeout(timer);ctrl?.abort()}},[selected,revision]);
 const visible=data?.contact.uid===selected?data:null;
 return <DashboardLayout role={role} navItems={nav(role)}><div className="space-y-4">
 <header><h1 className="text-2xl font-black">CampBus support chat</h1><p className="text-sm text-gray-400">Stored, private conversation between the selected user and authorized CampBus administrators. Not an emergency channel or external messaging service.</p></header>
 <div className={role==='admin'?'grid lg:grid-cols-[20rem_minmax(0,1fr)] gap-4':'space-y-4'}>
 {role==='admin'&&<aside className="glass rounded-2xl p-4 border-r border-white/10"><h2 className="font-bold text-white mb-4">Messages</h2><label className="block">Choose an enabled transport profile<select value={thread} onChange={e=>{setThread(e.target.value);setMessage('')}} className="block w-full border rounded-lg p-2"><option value="">Choose transport user</option>{contacts.map(c=><option key={c.uid} value={c.uid}>{c.name} ({c.role})</option>)}</select>{contactLimit&&<p className="text-sm">Showing up to 200 profiles and recent conversations.</p>}</label><div className="space-y-2 mt-4 max-h-[50vh] overflow-y-auto">{contacts.map(c=><button key={c.uid} type="button" onClick={()=>{setThread(c.uid);setMessage('')}} className={`w-full glass rounded-xl p-3 text-left transition-all ${selected===c.uid?'border border-[#00C853]/50':''}`}><p className="font-bold text-white">{c.name}</p><p className="text-xs text-gray-400">{c.role}</p></button>)}</div></aside>}
 <div className="min-w-0 space-y-4">{error&&<p role="alert" className="text-red-500">{error}</p>}{notice&&<p role="status">{notice}</p>}{selected&&<section className="glass rounded-2xl p-4 space-y-4 min-h-64"><div className="max-h-[55vh] min-h-40 overflow-y-auto space-y-3" aria-label="Conversation messages">{visible?(visible.messages.length?visible.messages.map(m=><article key={m.id} className={'rounded-xl p-3 break-words '+(m.senderRole===role?'bg-emerald-500/15 ml-8':'bg-gray-500/10 mr-8')}><p className="font-semibold text-sm">{m.senderName}</p><p className="whitespace-pre-wrap">{m.message}</p><p className="text-xs text-gray-400">{dateLabel(m.timestamp)}</p></article>):<p>No messages yet. Start your support conversation below.</p>):<p>Loading conversation…</p>}</div>
 {visible?.hasMore&&<p className="text-sm text-gray-400">Showing the most recent 100 messages.</p>}
 <form className="space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await apiRequest('/api/chat',{method:'POST',body:{thread:selected,message}});setMessage('');setRevision(n=>n+1);setNotice('Message stored.') }catch(e){setError(e instanceof Error?e.message:'Could not send message')}finally{setBusy(false)}}}><label className="block">Message<textarea className="block w-full border rounded-lg p-2" required maxLength={1000} value={message} onChange={e=>setMessage(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy||!visible||!message.trim()}><span aria-hidden="true">↗</span>Send message</button><button type="button" className="btn-portal-secondary" onClick={()=>setRevision(n=>n+1)}><span aria-hidden="true">↻</span>Refresh conversation</button></div></form></section>}
 {!selected&&role==='admin'&&<div className="glass rounded-2xl flex items-center justify-center min-h-64 text-gray-500">Select a conversation</div>}</div></div>
 </div></DashboardLayout>
}
