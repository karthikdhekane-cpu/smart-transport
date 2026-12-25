'use client';

import DashboardLayout from '@/components/layout/DashboardLayout';
import { FamilyEtaPage } from '@/components/journey/FamilyEtaPage';

const navItems = [
  { href:'/student', icon:'🏠', label:'Dashboard' },
  { href:'/student/tracking', icon:'🗺️', label:'Live Tracking' },
  { href:'/student/eta', icon:'⏱️', label:'ETA & Alarm' },
  { href:'/student/notifications', icon:'🔔', label:'Notifications' },
  { href:'/student/lost-found', icon:'📦', label:'Lost & Found' },
  { href:'/student/safety', icon:'🛡️', label:'Safety' },
];

export default function ETAPage() {
  return <DashboardLayout role="student" navItems={navItems}>
    <div className="space-y-6"><div><h1 className="text-2xl font-black">AI ETA Engine ⏱️</h1>
    <p className="text-gray-400 text-sm mt-1">Arrival estimate from verified GPS motion; machine learning is not configured.</p></div>
    <FamilyEtaPage enableAlarm /></div>
  </DashboardLayout>;
}
