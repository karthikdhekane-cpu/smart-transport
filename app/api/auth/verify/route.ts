import { NextRequest, NextResponse } from 'next/server';
import { apiError, authorizeToken, setPortalToken, USER_ROLES } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== 'string' || Object.keys(body).length !== 1) {
    return setPortalToken(request, apiError(400, 'Expected a token'));
  }

  const result = await authorizeToken(body.token, USER_ROLES);
  if (!result.ok) return setPortalToken(request, result.response);
  const { uid, role, email, exp } = result.user;
  const response = NextResponse.json({ valid: true, uid, role, email, exp }, {
    headers: { 'Cache-Control': 'no-store' },
  });
  return setPortalToken(request, response, body.token, Math.max(0, exp - Math.floor(Date.now() / 1000)));
}
