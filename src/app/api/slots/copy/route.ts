import { NextResponse } from 'next/server';
import { copyTodaySlotsToTomorrow } from '@/lib/storage';
import { assertDateOpen, storeClosedResponse } from '@/lib/store-closures';
import { getTwoAllowedDays } from '@/lib/timezone';

export async function POST() {
  try {
    await assertDateOpen(getTwoAllowedDays().tomorrow.dateISO);
    const copied = await copyTodaySlotsToTomorrow();
    return NextResponse.json({ success: copied });
  } catch (error: any) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to copy slots' },
      { status: 500 }
    );
  }
}
