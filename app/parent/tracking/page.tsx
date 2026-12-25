'use client';
import { FamilyTracking } from '@/components/journey/FamilyTracking';
import DashboardLayout from '@/components/layout/DashboardLayout';
const navItems = [
  { href:'/parent',          icon:'🏠', label:'Dashboard' },
  { href:'/parent/tracking', icon:'🗺️', label:'Bus Tracking' },
  { href:'/parent/notifications', icon:'🔔', label:'Notifications' },
];
export default function TrackingPage() { return <DashboardLayout role="parent" navItems={navItems}><FamilyTracking role="parent"/></DashboardLayout>; }
