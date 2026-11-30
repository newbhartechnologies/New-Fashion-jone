import { NextRequest, NextResponse } from 'next/server';
import { clearTodayIncome, getAdminAnalytics } from '@/lib/storage';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';

export async function POST(req: NextRequest) {
  if (!await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }
  try {
    await clearTodayIncome();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to clear daily income', error);
    return NextResponse.json({ success: false, error: 'Could not clear income' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const analytics = await getAdminAnalytics();
    return NextResponse.json({ success: true, analytics }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch analytics' },
      { status: 500 }
    );
  }
}
