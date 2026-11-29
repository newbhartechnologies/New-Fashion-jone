import { NextResponse } from 'next/server';
import { copyTodaySlotsToTomorrow } from '@/lib/storage';

export async function POST() {
  try {
    const copied = await copyTodaySlotsToTomorrow();
    return NextResponse.json({ success: copied });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to copy slots' },
      { status: 500 }
    );
  }
}
