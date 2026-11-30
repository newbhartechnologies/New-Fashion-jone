import { NextRequest, NextResponse } from 'next/server';
import { manageSlot } from '@/lib/storage';
import { isValidBookingDate } from '@/lib/timezone';
import { assertDateOpen, storeClosedResponse } from '@/lib/store-closures';

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

async function changeSlot(request: NextRequest) {
  const input = await request.json().catch(() => null);
  const { date, originalStart, start, end, capacity } = input ?? {};
  const deleting = request.method === 'DELETE';
  if (typeof date !== 'string' || !isValidBookingDate(date) ||
      typeof originalStart !== 'string' || !timePattern.test(originalStart) ||
      (!deleting && (typeof start !== 'string' || typeof end !== 'string' ||
        !timePattern.test(start) || !timePattern.test(end) || end <= start ||
        !Number.isInteger(capacity) || capacity < 1 || capacity > 2147483647))) {
    return NextResponse.json({ success: false, error: 'Choose a valid slot, time range and capacity.' }, { status: 400 });
  }

  try {
    await assertDateOpen(date);
    const conflict = await manageSlot(date, originalStart, deleting ? null : { start, end, capacity });
    if (conflict) return NextResponse.json({ success: false, error: conflict }, { status: 409 });
    return NextResponse.json({ success: true });
  } catch (error) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    console.error('Slot change failed', error);
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'PGRST202') {
      return NextResponse.json({
        success: false,
        error: 'Slot editing is unavailable. Apply the manage_salon_slots migration in Supabase, then try again.',
      }, { status: 503 });
    }
    return NextResponse.json({ success: false, error: 'Failed to save slot changes.' }, { status: 500 });
  }
}

export const PATCH = changeSlot;
export const DELETE = changeSlot;
