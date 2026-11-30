import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, createAuthClient, isAdminEmail } from '@/lib/admin-session';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!email || typeof password !== 'string' || !password) {
    return NextResponse.json({ success: false, error: 'Email and password are required' }, { status: 400 });
  }
  const client = createAuthClient();
  if (!client) {
    return NextResponse.json({ success: false, error: 'Authentication is unavailable' }, { status: 503 });
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session || !isAdminEmail(data.user?.email)) {
    return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 401 });
  }
  const response = NextResponse.json({
    success: true,
    admin: { id: data.user.id, email: data.user.email, full_name: 'Salon Admin', role: 'admin' },
  });
  response.cookies.set(ADMIN_COOKIE, data.session.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: data.session.expires_in,
  });
  return response;
}
