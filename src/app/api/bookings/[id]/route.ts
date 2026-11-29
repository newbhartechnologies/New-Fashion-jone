
import { NextRequest, NextResponse } from 'next/server';
import {
  getBookingByReference,
  updateBookingStatus,
  getBookings,
} from '@/lib/storage';
import { BookingStatus } from '@/types';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  req: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;

    let booking = await getBookingByReference(id);

    if (!booking) {
      const all = await getBookings();
      booking = all.find((b) => b.id === id) || null;
    }

    if (!booking) {
      return NextResponse.json(
        { success: false, error: 'Booking not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, booking });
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

    const updated = await updateBookingStatus(id, status);

    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Booking not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, booking: updated });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update booking status' },
      { status: 500 }
    );
  }
}
