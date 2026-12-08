import type { ReactNode } from 'react';
import { requirePortalRole } from '@/lib/portal-auth';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  await requirePortalRole('student');
  return children;
}
