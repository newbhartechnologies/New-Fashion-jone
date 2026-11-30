import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const adminPage = pathname.startsWith('/admin') && pathname !== '/admin/login';
  const adminApi =
    pathname.startsWith('/api/customers') ||
    ((pathname === '/api/store-closures' || pathname.startsWith('/api/store-closures/')) &&
      !(pathname === '/api/store-closures/availability' && request.method === 'GET')) ||
    ['/api/analytics', '/api/breaks', '/api/settings'].includes(pathname) ||
    pathname.startsWith('/api/slots/') ||
    (pathname === '/api/services' && (request.method !== 'GET' || searchParams.get('all') === 'true')) ||
    (pathname === '/api/bookings' && request.method === 'GET') ||
    (pathname.startsWith('/api/bookings/') && ['PATCH', 'DELETE'].includes(request.method));

  if ((!adminPage && !adminApi) || await getAdminUser(request.cookies.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.next();
  }
  if (adminApi) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }
  const loginUrl = new URL('/admin/login', request.url);
  loginUrl.searchParams.set('redirect', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = { matcher: ['/admin/:path*', '/api/:path*'] };
