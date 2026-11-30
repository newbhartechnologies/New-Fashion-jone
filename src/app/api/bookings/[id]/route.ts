
import { NextRequest, NextResponse } from 'next/server';
import { closureJson, databaseMessage, storeClosedResponse } from '@/lib/store-closures';
import {
  getBookingByCancelToken,
  updateBookingStatus,
  getBookings,
  archiveBooking,
} from '@/lib/storage';
import { BookingStatus } from '@/types';
import { isBookingCapacityConflict, SLOT_CONFLICT_MESSAGE } from '@/lib/booking-conflict';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  if (!await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }
  try {
    const { id } = await params;
    if (!await archiveBooking(id)) {
      return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete booking', error);
    return NextResponse.json({ success: false, error: 'Could not delete booking' }, { status: 500 });
  }
}

export async function GET(
  req: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;

    const token = req.headers.get('x-booking-token');
    let booking = token ? await getBookingByCancelToken(token) : null;
    if (booking?.booking_reference !== id) booking = null;

    if (!booking && await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value)) {
      const all = await getBookings();
      booking = all.find((b) => b.id === id) || null;
    }

    if (!booking) {
      return NextResponse.json(
        { success: false, error: 'Booking not found' },
        { status: 404 }
      );
    }

    const { cancellation_token_hash, ...details } = booking;
    return NextResponse.json({ success: true, booking: details }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch booking' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { status } = body;

    const validStatuses: BookingStatus[] = [
      'confirmed',
      'completed',
      'cancelled',
      'no_show',
    ];

    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
        },
        { status: 400 }
      );
    }

    const updated = await updateBookingStatus(id, status, body.paymentConfirmed === true);

    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Booking not found or unavailable for this update' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, booking: updated });
  } catch (error: any) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    if (databaseMessage(error).startsWith('STORE_CLOSURE_CANCELLED:')) {
      return closureJson({ success: false, error: 'This appointment was cancelled by a store closure. Create a new booking.' }, 409);
    }
    if (isBookingCapacityConflict(error)) {
      return closureJson({ success: false, code: 'SLOT_FULL', error: SLOT_CONFLICT_MESSAGE }, 409);
    }
    if (databaseMessage(error).startsWith('DUPLICATE_BOOKING:')) {
      return closureJson({ success: false, error: 'This phone number already has a confirmed booking for this time.' }, 409);
    }
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update booking status' },
      { status: 500 }
    );
  }
}
