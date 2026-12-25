'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {perform,type Overview} from './operations';

const field='w-full glass rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none text-sm';
const button='bg-[#00C853] hover:bg-[#009624] text-black font-bold px-5 py-2.5 rounded-xl text-sm transition-all disabled:opacity-50';
type Role='student'|'driver'|'parent';
type Run=(fn:()=>Promise<unknown>)=>Promise<boolean>;

// The existing secure link/update operation is shared by the canonical management screens.
export default function TransportProfileForm({data,role,run,busy,initialUid='',onCancel,onSaved}:{
 data:Overview;role:Role;run:Run;busy:boolean;initialUid?:string;onCancel?:()=>void;onSaved?:()=>void;
}){
 const titleRef=useRef<HTMLHeadingElement>(null);
 const inline=!!onCancel;
 useEffect(()=>{if(inline)titleRef.current?.focus();},[inline]);
 const profiles=data.profiles.filter(p=>p.role===role&&!p.disabled&&p.status!=='disabled');
 const initial=profiles.some(p=>p.id===initialUid)?initialUid:'';
 const [uid,setUid]=useState(initial);
 const [roll,setRoll]=useState(()=>data.students.find(s=>s.userId===initial)?.rollNo??'');
 const [license,setLicense]=useState(()=>data.drivers.find(d=>d.userId===initial)?.licenseNumber??'');
 const [studentIds,setStudentIds]=useState<string[]>(()=>data.parents.find(p=>p.userId===initial)?.studentIds??[]);
 const profileChanged=(value:string)=>{
   setUid(value);setRoll(data.students.find(s=>s.userId===value)?.rollNo??'');setLicense(data.drivers.find(d=>d.userId===value)?.licenseNumber??'');setStudentIds(data.parents.find(p=>p.userId===value)?.studentIds??[]);
 };
 const valid=profiles.some(p=>p.id===uid)&&(role==='student'?!!roll.trim():role==='driver'?!!license.trim():true);
 const link=async(e:FormEvent)=>{
   e.preventDefault();if(!valid||busy)return;
   if(await run(()=>perform({action:'link_'+role,userId:uid,...(role==='student'?{rollNo:roll}:role==='driver'?{licenseNumber:license}:{studentIds})})))onSaved?.();
 };
 const label=role[0].toUpperCase()+role.slice(1);
 const heading=role==='parent'?'Connect existing parent account':initialUid?`Edit ${label} Record`:`Add ${label} Record`;
 return <section className="glass rounded-2xl p-6 space-y-4" aria-label={heading}>
  <h2 ref={titleRef} tabIndex={-1} className="font-bold text-white focus:outline-none">{heading}</h2>
  <p className="text-sm text-gray-400">Choose an existing authenticated {role} profile. This creates or updates its transport record; it does not create a login or assign a bus.{role==='parent'?' Parent links must be selected by the administrator, not inferred.':''}</p>
  <form className="space-y-3" onSubmit={link}>
   <label className="block text-sm">Existing user profile<select aria-label="Existing user profile" className={field} required value={uid} onChange={e=>profileChanged(e.target.value)}><option value="">Select a profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>
   {role==='student'?<label className="block text-sm">Roll number<input className={field} required maxLength={120} value={roll} onChange={e=>setRoll(e.target.value)}/></label>:role==='driver'?<label className="block text-sm">Driver license number<input className={field} required maxLength={120} value={license} onChange={e=>setLicense(e.target.value)}/></label>:<fieldset className="space-y-2"><legend>Linked students</legend>{data.students.length?data.students.map(s=><label key={s.id} className="flex gap-2 items-center"><input type="checkbox" checked={studentIds.includes(s.id)} onChange={e=>setStudentIds(prev=>e.target.checked?[...prev,s.id]:prev.filter(id=>id!==s.id))}/>{s.name} ({s.rollNo})</label>):<p className="text-sm">Create a linked student record first.</p>}</fieldset>}
   <div className="flex gap-3 flex-wrap"><button className={button} disabled={busy||!valid}>Save transport record</button>{onCancel&&<button type="button" disabled={busy} onClick={onCancel} className="glass rounded-xl px-5 py-2.5 text-sm">Cancel</button>}</div>
  </form>
 </section>;
}
