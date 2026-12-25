'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import LiveLostFoundPage from '@/features/lost-found/LiveLostFoundPage';

const navItems = [
  { href:'/admin',           icon:'🏠', label:'Dashboard' },
  { href:'/admin/fleet',     icon:'🚌', label:'Fleet Monitor' },
  { href:'/admin/trips',     icon:'📅', label:'Trips' },
  { href:'/admin/analytics', icon:'📊', label:'Analytics' },
  { href:'/admin/drivers',   icon:'👨‍✈️', label:'Drivers' },
  { href:'/admin/students',  icon:'🎓', label:'Students' },
  { href:'/admin/alerts',    icon:'🚨', label:'Alerts' },
  { href:'/admin/routes',    icon:'🗺️', label:'Routes' },
  {href:'/admin/lost-found',icon:'📦',label:'Lost & Found'},
  {href:'/admin/notifications',icon:'🔔',label:'Notifications'},
];
export default function LostFoundPage() {return <DashboardLayout role="admin" navItems={navItems}><LiveLostFoundPage role="admin"/></DashboardLayout>;}
