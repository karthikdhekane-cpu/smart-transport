'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import FamilyNotifications from '@/components/journey/FamilyNotifications';

const navItems = [
  { href:'/parent',          icon:'🏠', label:'Dashboard' },
  { href:'/parent/tracking', icon:'🗺️', label:'Bus Tracking' },
  { href:'/parent/notifications', icon:'🔔', label:'Notifications' },
];

export default function NotificationsPage() {
  return <DashboardLayout role="parent" navItems={navItems}><FamilyNotifications role="parent"/></DashboardLayout>;
}
