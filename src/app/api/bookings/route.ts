import { NextRequest, NextResponse } from 'next/server';
import { bookAppointment, getBookings } from '@/lib/storage';
import { assertDateOpen, storeClosedResponse } from '@/lib/store-closures';
import { isDate } from '@/lib/closure-dates';
import { isBookingCapacityConflict, SLOT_CONFLICT_MESSAGE } from '@/lib/booking-conflict';
import { isValidIndianPhone, cleanPhoneNumber, isValidBookingDate, isTimeSlotExpired } from '@/lib/timezone';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date') || undefined;
    const status = searchParams.get('status') || undefined;
    const query = searchParams.get('query') || undefined;

    const bookings = await getBookings({ date, status, query });
    return NextResponse.json({ success: true, bookings });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch bookings' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { full_name, phone, service_id, service_ids, appointment_date, start_time, notes } = body;

    // 1. Validate full_name
    if (!full_name || typeof full_name !== 'string' || full_name.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid customer name (at least 2 characters).' },
        { status: 400 }
      );
    }

    // 2. Validate phone number (Indian 10-digit mobile number)
    if (typeof phone !== 'string' || !isValidIndianPhone(phone)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).',
        },
        { status: 400 }
      );
    }

    // 3. Validate service selection
    const selectedIds = service_ids === undefined ? [service_id] : service_ids;
    if (!Array.isArray(selectedIds) || selectedIds.length === 0 ||
        selectedIds.some((id) => typeof id !== 'string' || !/^[\w-]+$/.test(id)) ||
        new Set(selectedIds).size !== selectedIds.length) {
      return NextResponse.json(
        { success: false, error: 'Please select at least one valid salon service.' },
        { status: 400 }
      );
    }

    if (isDate(appointment_date)) await assertDateOpen(appointment_date);

    // 4. Validate appointment date (Strictly Today or Tomorrow)
    if (!appointment_date || !isValidBookingDate(appointment_date)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Bookings are strictly restricted to Today and Tomorrow only.',
        },
        { status: 400 }
      );
    }

    // 5. Validate appointment time
    if (typeof start_time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(start_time)) {
      return NextResponse.json(
        { success: false, error: 'Please choose an available appointment time slot.' },
        { status: 400 }
      );
    }

    // 6. Check if slot is expired for today
    if (isTimeSlotExpired(appointment_date, start_time)) {
      return NextResponse.json(
        {
          success: false,
          error: 'The selected time slot has already passed for today. Please pick an upcoming time.',
        },
        { status: 400 }
      );
    }

    // 7. Atomic reservation through booking engine
    const cleanedPhone = cleanPhoneNumber(phone);
    const result = await bookAppointment({
      full_name: full_name.trim(),
      phone: cleanedPhone,
      service_ids: selectedIds,
      appointment_date,
      start_time,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 1000) : undefined,
      coupon: typeof body.coupon === 'string' ? body.coupon.trim().toUpperCase().slice(0, 32) : undefined,
      expected_quote: body.expected_quote && typeof body.expected_quote === 'object' ? body.expected_quote : undefined,
    });

    return NextResponse.json(
      {
        success: true,
        booking: {
          booking_reference: result.booking.booking_reference,
          appointment_date: result.booking.appointment_date,
          start_time: result.booking.start_time,
          end_time: result.booking.end_time,
          status: result.booking.status,
        },
        cancellationToken: result.cancellationToken,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    if (error instanceof Error && 'quote' in error) {
      return NextResponse.json({ success: false, code: 'PRICE_CHANGED', quote: error.quote, error: error.message },
        { status: 409, headers: { 'Cache-Control': 'no-store' } });
    }
    const fields = error && typeof error === 'object'
      ? error as Partial<Record<'code' | 'message' | 'details' | 'hint', unknown>>
      : {};
    const message = typeof fields.message === 'string' ? fields.message : 'Unknown booking error';
    const isDuplicate = message.startsWith('DUPLICATE_BOOKING:');
    const isCapacityConflict = isBookingCapacityConflict(error);
    const status = isDuplicate || isCapacityConflict
      ? 409
      : /^(SLOT_BLOCKED|PAST_TIME_SLOT|SLOT_IN_BREAK|INVALID_SLOT|INVALID_SERVICE|INVALID_COUPON|BOOKING_DATE_OUT_OF_RANGE|OFFER_EXPIRED):/.test(message)
      ? 400
      : 500;

    const diagnostics = process.env.NODE_ENV === 'development' && status !== 409 ? {
      code: fields.code ?? null,
      message,
      details: fields.details ?? null,
      hint: fields.hint ?? null,
    } : undefined;
    if (diagnostics) {
      console.error('Booking submission failed', diagnostics);
    } else if (status === 500) {
      console.error('Booking submission failed', { code: fields.code || 'BOOKING_BACKEND_ERROR' });
    }

    const customerMessage = isCapacityConflict ? SLOT_CONFLICT_MESSAGE : isDuplicate
      ? 'This phone number already has a confirmed booking for this time. Choose another time or use the existing booking.'
      : status === 500 ? 'Failed to complete booking' : message;
    return NextResponse.json(
      { success: false, error: customerMessage.replace(/^(OFFER_EXPIRED|INVALID_COUPON): /, ''), code: isCapacityConflict ? 'SLOT_FULL'
        : message.startsWith('OFFER_EXPIRED:') ? 'OFFER_EXPIRED' : undefined, diagnostics },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
