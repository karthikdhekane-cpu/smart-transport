import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  // This is a navigation shortcut. The Node.js portal layout verifies the token.
  if (request.cookies.has('auth_token')) return NextResponse.next();
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = {
  matcher: ['/admin/:path*', '/driver/:path*', '/parent/:path*', '/student/:path*'],
};
