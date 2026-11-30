import { NextRequest, NextResponse } from 'next/server';
import { bulkGenerateSlots } from '@/lib/storage';
import { isValidBookingDate } from '@/lib/timezone';
import { assertDateOpen, storeClosedResponse } from '@/lib/store-closures';
import { isDate } from '@/lib/closure-dates';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { date, openingTime, closingTime, intervalMinutes, capacity } = body;

    const time = /^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/;
    const interval = Number(intervalMinutes);
    const slotCapacity = Number(capacity ?? 1);
    if (!date || !time.test(openingTime) || !time.test(closingTime) ||
      !Number.isInteger(interval) || interval < 1 || interval > 1440 ||
      !Number.isInteger(slotCapacity) || slotCapacity < 1 || slotCapacity > 2147483647 ||
      Date.parse(`2000-01-01T${closingTime.slice(0, 5)}:00Z`) -
        Date.parse(`2000-01-01T${openingTime.slice(0, 5)}:00Z`) < interval * 60000) {
      return NextResponse.json(
        { success: false, error: 'Choose valid opening hours, a slot interval that fits, and a positive capacity.' },
        { status: 400 }
      );
    }

    if (isDate(date)) await assertDateOpen(date);
    if (!isValidBookingDate(date)) {
      return NextResponse.json(
        { success: false, error: 'Can only generate slots for Today or Tomorrow' },
        { status: 400 }
      );
    }

    const slots = await bulkGenerateSlots(
      date,
      openingTime,
      closingTime,
      interval,
      slotCapacity
    );

    return NextResponse.json({ success: true, count: slots.length, slots });
  } catch (error: any) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to generate slots' },
      { status: 500 }
    );
  }
}
