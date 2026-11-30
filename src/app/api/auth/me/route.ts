import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';

export async function GET(req: NextRequest) {
  const user = await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value);
  if (!user) return NextResponse.json({ authenticated: false }, { status: 401 });
  return NextResponse.json({
    authenticated: true,
    admin: { email: user.email, full_name: 'Salon Admin', role: 'admin' },
  });
}
