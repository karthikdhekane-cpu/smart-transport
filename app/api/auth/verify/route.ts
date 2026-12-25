import { NextRequest, NextResponse } from 'next/server';
import { apiError, authorizeToken, setPortalToken, USER_ROLES } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== 'string' || Object.keys(body).some(key => key !== 'token' && key !== 'expectedRole' && key !== 'refreshOnly') ||
      (body.expectedRole !== undefined && !USER_ROLES.includes(body.expectedRole)) ||
      (body.refreshOnly!==undefined && body.refreshOnly!==true) || (body.refreshOnly===true&&body.expectedRole!==undefined)) {
    return apiError(400, 'Expected a token');
  }

  const result = await authorizeToken(body.token, USER_ROLES);
  if (!result.ok) return body.refreshOnly||result.response.status>=500 ? result.response : setPortalToken(request,result.response);
  if(body.refreshOnly){
    const existing=await authorizeToken(request.cookies.get('campbus_portal_session')?.value,USER_ROLES);
    if(!existing.ok)return existing.response.status>=500?existing.response:apiError(409,'Portal session no longer belongs to this tab');
    if(existing.user.uid!==result.user.uid||existing.user.role!==result.user.role)return apiError(409,'Portal session belongs to another account');
  }
  const { uid, role, email, exp, profile } = result.user;
  if (body.expectedRole !== undefined && body.expectedRole !== role) {
    return setPortalToken(request, apiError(403, 'Selected portal does not match your account role'));
  }
  const name = typeof profile.name === 'string' ? profile.name.trim().slice(0, 120) : null;
  const response = NextResponse.json({ valid: true, uid, role, email, exp, name }, {
    headers: { 'Cache-Control': 'no-store' },
  });
  return setPortalToken(request, response, body.token, Math.max(0, exp - Math.floor(Date.now() / 1000)));
}

// Confirm the browser actually retained the HttpOnly cookie before navigation.
export async function GET(request: NextRequest) {
  const result = await authorizeToken(request.cookies.get('campbus_portal_session')?.value, USER_ROLES);
  if (!result.ok) return result.response;
  return NextResponse.json({ valid: true, uid: result.user.uid, role: result.user.role }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
