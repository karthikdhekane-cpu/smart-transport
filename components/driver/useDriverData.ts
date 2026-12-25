'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiRequest } from '@/lib/api-client';

export function usePortalPoll<T>(endpoint: string, interval = 5_000) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;
  const [epoch, setEpoch] = useState(0);
  const key = JSON.stringify([uid,endpoint,epoch]);
  const [result,setResult] = useState<{ key:string; data:T|null; error:string|null } | null>(null);
  useEffect(() => {
    if (!uid) return;
    const controller = new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const data = await apiRequest<T>(endpoint, {signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8_000)])});
        if (!controller.signal.aborted) setResult({key,data,error:null});
      } catch (error) {
        if (!controller.signal.aborted) setResult({key,data:null,error:error instanceof Error ? error.message : 'Connection unavailable'});
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load,interval);
      }
    };
    void load();
    return () => {controller.abort();clearTimeout(timer)};
  }, [uid,endpoint,interval,key]);
  const current = uid && result?.key === key ? result : null;
  return {data:current?.data ?? null,error:current?.error ?? null,loading:!current,refresh:()=>setEpoch(x=>x+1)};
}

export const driverNav = [
  { href:'/driver', icon:'🏠', label:'Dashboard' },
  { href:'/driver/trip', icon:'🚌', label:'Trip Control' },
  { href:'/driver/attendance', icon:'📋', label:'Attendance' },
  { href:'/driver/trip-history', icon:'📅', label:'Trip History' },
  { href:'/driver/analytics', icon:'📊', label:'My Analytics' },
  { href:'/driver/safety', icon:'🛡️', label:'Safety' },
  { href:'/driver/lost-found', icon:'📦', label:'Lost & Found' },
  { href:'/driver/notifications', icon:'🔔', label:'Notifications' },
  { href:'/driver/chat', icon:'💬', label:'Messages' },
];
