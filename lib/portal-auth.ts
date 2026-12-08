import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authorizeToken, USER_ROLES } from '@/lib/api-auth';
import type { UserRole } from '@/features/backend/types';

export async function requirePortalRole(role: UserRole) {
  const result = await authorizeToken((await cookies()).get('auth_token')?.value, USER_ROLES);
  if (!result.ok) redirect('/login');
  if (result.user.role !== role) redirect('/' + result.user.role);
}
