import { NextRequest, NextResponse } from 'next/server';
import { getSlotsForDate, getSlotSummary } from '@/lib/storage';
import { getTwoAllowedDays, isValidBookingDate } from '@/lib/timezone';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const { today, tomorrow } = getTwoAllowedDays();
    const date = searchParams.get('date') || today.dateISO;

    if (!isValidBookingDate(date)) {
      return NextResponse.json(
        {
          success: false,
          error: `Slots are strictly available only for Today (${today.shortFormatted}) and Tomorrow (${tomorrow.shortFormatted})`,
        },
        { status: 400 }
      );
    }

    const slots = await getSlotsForDate(date);
    const summary = getSlotSummary(slots);

    return NextResponse.json({
      success: true,
      date,
      slots,
      summary,
      allowedDays: { today, tomorrow },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch slots' },
      { status: 500 }
    );
  }
}
