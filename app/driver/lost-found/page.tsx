'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import LiveLostFoundPage from '@/features/lost-found/LiveLostFoundPage';

const navItems = [
  { href:'/driver',          icon:'🏠', label:'Dashboard' },
  { href:'/driver/trip',     icon:'🚌', label:'Trip Control' },
  { href:'/driver/analytics',icon:'📊', label:'My Analytics' },
  { href:'/driver/safety',   icon:'🛡️', label:'Safety Score' },
  { href:'/driver/trip-history', icon:'📅', label:'Trip History' },
  { href:'/driver/attendance', icon:'📋', label:'Attendance' },
  {href:'/driver/lost-found',icon:'📦',label:'Lost & Found'},
  {href:'/driver/notifications',icon:'🔔',label:'Notifications'},
];
export default function LostFoundPage() {return <DashboardLayout role="driver" navItems={navItems}><LiveLostFoundPage role="driver"/></DashboardLayout>;}
