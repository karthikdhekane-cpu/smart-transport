'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import FamilyNotifications from '@/components/journey/FamilyNotifications';

const navItems = [
  { href:'/student',          icon:'🏠', label:'Dashboard' },
  { href:'/student/tracking', icon:'🗺️', label:'Live Tracking' },
  { href:'/student/eta',      icon:'⏱️', label:'ETA & Alarm' },
  { href:'/student/notifications', icon:'🔔', label:'Notifications' },
  { href:'/student/lost-found',    icon:'📦', label:'Lost & Found' },
  { href:'/student/safety',        icon:'🛡️', label:'Safety' },
];

export default function NotificationsPage() {
  return <DashboardLayout role="student" navItems={navItems}><FamilyNotifications role="student"/></DashboardLayout>;
}
