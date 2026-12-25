import { NextRequest, NextResponse } from 'next/server';
import { authorizeRequest, setPortalToken, USER_ROLES } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  const result = await authorizeRequest(request, USER_ROLES);
  const response = result.ok
    ? NextResponse.json({ message: 'Logged out successfully' }, { headers: { 'Cache-Control': 'no-store' } })
    : result.response;
  return setPortalToken(request, response);
}
