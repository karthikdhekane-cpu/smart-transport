'use client';
import DashboardLayout from '@/components/layout/DashboardLayout';
import LiveAssignments from '@/components/journey/LiveAssignments';
import { adminNav } from '@/components/admin/operations';

export default function StudentsPage() {
  return <DashboardLayout role="admin" navItems={adminNav}>
    <LiveAssignments mode="student"/>
  </DashboardLayout>;
}
