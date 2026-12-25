import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authorizeToken, USER_ROLES } from '@/lib/api-auth';
import type { UserRole } from '@/features/backend/types';

export async function requirePortalRole(role: UserRole) {
  const result = await authorizeToken((await cookies()).get('campbus_portal_session')?.value, USER_ROLES);
  if (!result.ok) {
    if (result.response.status >= 500) throw new Error('CampBus authentication is temporarily unavailable. Reload to retry.');
    console.warn('CampBus auth: portal-layout-denied-'+result.response.status);
    redirect('/login');
  }
  if (result.user.role !== role) redirect('/' + result.user.role);
}
