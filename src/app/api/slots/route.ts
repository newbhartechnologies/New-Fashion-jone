import { NextRequest, NextResponse } from 'next/server';
import { getSlotsForDate, getSlotSummary } from '@/lib/storage';
import { getTwoAllowedDays, isValidBookingDate } from '@/lib/timezone';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const { today, tomorrow } = getTwoAllowedDays();
    let date = searchParams.get('date') || today.dateISO;

    if (!isValidBookingDate(date)) {
      return NextResponse.json(
        {
          success: false,
          error: `Slots are strictly available only for Today (${today.shortFormatted}) and Tomorrow (${tomorrow.shortFormatted})`,
        },
        { status: 400 }
      );
    }

    const [slots, summary] = await Promise.all([
      getSlotsForDate(date),
      getSlotSummary(date),
    ]);

    return NextResponse.json({
      success: true,
      date,
      slots,
      summary,
      allowedDays: { today, tomorrow },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch slots' },
      { status: 500 }
    );
  }
}
