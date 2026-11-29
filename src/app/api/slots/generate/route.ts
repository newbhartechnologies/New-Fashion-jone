import { NextRequest, NextResponse } from 'next/server';
import { bulkGenerateSlots } from '@/lib/storage';
import { isValidBookingDate } from '@/lib/timezone';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { date, openingTime, closingTime, intervalMinutes, capacity } = body;

    if (!date || !openingTime || !closingTime || !intervalMinutes) {
      return NextResponse.json(
        { success: false, error: 'Date, openingTime, closingTime, and intervalMinutes are required' },
        { status: 400 }
      );
    }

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
      Number(intervalMinutes),
      Number(capacity) || 1
    );

    return NextResponse.json({ success: true, count: slots.length, slots });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to generate slots' },
      { status: 500 }
    );
  }
}
