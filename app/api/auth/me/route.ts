import { NextRequest, NextResponse } from 'next/server';
import { authorizeRequest, USER_ROLES } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const result = await authorizeRequest(request, USER_ROLES);
  if (!result.ok) return result.response;
  const { uid, email, role, profile } = result.user;
  return NextResponse.json({
    uid, email, role,
    name: typeof profile.name === 'string' ? profile.name : '',
    phone: typeof profile.phone === 'string' ? profile.phone : '',
    permissions: [],
  }, { headers: { 'Cache-Control': 'no-store' } });
}
