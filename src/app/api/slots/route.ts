import { NextRequest, NextResponse } from 'next/server';
import { getSlotsForDate, getSlotSummary } from '@/lib/storage';
import { getTwoAllowedDays, isValidBookingDate } from '@/lib/timezone';
import { databaseMessage, publicClosures } from '@/lib/store-closures';
import { nextOpenDay, shiftDay } from '@/lib/closure-dates';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const { today, tomorrow } = getTwoAllowedDays();
    const date = searchParams.get('date') || today.dateISO;
    const durationParam = searchParams.get('duration');
    const duration = durationParam === null ? undefined : Number(durationParam);
    if (duration !== undefined && (!Number.isSafeInteger(duration) || duration < 1 || duration > 2147483647)) {
      return NextResponse.json({ success: false, error: 'Invalid appointment duration.' }, { status: 400 });
    }

    if (!isValidBookingDate(date)) {
      return NextResponse.json(
        {
          success: false,
          error: `Slots are strictly available only for Today (${today.shortFormatted}) and Tomorrow (${tomorrow.shortFormatted})`,
        },
        { status: 400 }
      );
    }

    let closures = await publicClosures(today.dateISO);
    let slots: Awaited<ReturnType<typeof getSlotsForDate>> = [];
    if (!closures.some(closure => closure.date === date)) {
      try {
        slots = await getSlotsForDate(date, duration);
      } catch (error) {
        if (!databaseMessage(error).startsWith('STORE_CLOSED:')) throw error;
      }
      closures = await publicClosures(today.dateISO);
    }
    const selectedClosure = closures.find(closure => closure.date === date);
    if (selectedClosure) slots = [];
    const summary = getSlotSummary(slots);
    const closedDays = new Set(closures.map(closure => closure.date));
    let tomorrowAvailable = false;
    if (closedDays.has(today.dateISO) && !closedDays.has(tomorrow.dateISO)) {
      try {
        tomorrowAvailable = (date === tomorrow.dateISO ? summary
          : getSlotSummary(await getSlotsForDate(tomorrow.dateISO))).available > 0;
      } catch (error) {
        if (!databaseMessage(error).startsWith('STORE_CLOSED:')) throw error;
        closedDays.add(tomorrow.dateISO);
      }
    }
    const closedDates = closures.filter(closure => closure.date <= tomorrow.dateISO).map(closure => ({
      ...closure,
      nextDate: nextOpenDay(shiftDay(closure.date, 1), closedDays),
      nextBookingDate: closure.date === today.dateISO && tomorrowAvailable ? tomorrow.dateISO : null,
    }));

    return NextResponse.json({
      success: true,
      date,
      slots,
      summary,
      allowedDays: { today, tomorrow },
      closedDates,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch slots' },
      { status: 500 }
    );
  }
}
