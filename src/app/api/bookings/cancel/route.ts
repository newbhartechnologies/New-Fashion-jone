import { NextRequest, NextResponse } from 'next/server';
import { getBookingByCancelToken, cancelBookingWithToken, updateBookingStatus } from '@/lib/storage';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.json({ success: false, error: 'Token is required' }, { status: 400 });
    }

    const booking = await getBookingByCancelToken(token);
    if (!booking) {
      return NextResponse.json({ success: false, error: 'Invalid or expired cancellation link' }, { status: 404 });
    }

    // Do not leak customer phone or private notes to public
    return NextResponse.json({
      success: true,
      booking: {
        booking_reference: booking.booking_reference,
        customer_name: booking.customer?.full_name,
        service_name: booking.service?.name,
        appointment_date: booking.appointment_date,
        start_time: booking.start_time,
        status: booking.status,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to inspect cancellation' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, bookingId } = body;

    if (typeof token === 'string' && token) {
      const cancelled = await cancelBookingWithToken(token);
      if (!cancelled) {
        return NextResponse.json(
          { success: false, error: 'Invalid cancellation token or booking not found' },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, message: 'Your booking has been cancelled successfully.' });
    }

    if (bookingId) {
      if (!await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value)) {
        return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
      }
      const updated = await updateBookingStatus(bookingId, 'cancelled');
      if (!updated) {
        return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: 'Booking has been cancelled by salon admin.' });
    }

    return NextResponse.json(
      { success: false, error: 'Cancellation token or bookingId is required' },
      { status: 400 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to cancel booking' },
      { status: 500 }
    );
  }
}
