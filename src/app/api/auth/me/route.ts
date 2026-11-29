import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const sessionCookie = req.cookies.get('fz_admin_session');

  if (!sessionCookie?.value) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    admin: {
      email: process.env.ADMIN_EMAIL || 'admin@fashionzone.com',
      full_name: 'Store Admin',
      role: 'admin',
    },
  });
}
