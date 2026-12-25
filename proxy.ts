import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  // This is a navigation shortcut. The Node.js portal layout verifies the token.
  if (request.cookies.has('campbus_portal_session')) return NextResponse.next();
  // No token or identity is logged. This differentiates missing-cookie navigation from a server verification failure.
  console.warn('CampBus auth: portal-navigation-cookie-missing');
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = {
  matcher: ['/admin/:path*', '/driver/:path*', '/parent/:path*', '/student/:path*'],
};
