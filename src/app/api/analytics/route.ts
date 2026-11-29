import { NextResponse } from 'next/server';
import { getAdminAnalytics } from '@/lib/storage';

export async function GET() {
  try {
    const analytics = await getAdminAnalytics();
    return NextResponse.json({ success: true, analytics });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch analytics' },
      { status: 500 }
    );
  }
}
