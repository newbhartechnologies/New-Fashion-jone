import { NextRequest, NextResponse } from 'next/server';
import { blockSlot, unblockSlot } from '@/lib/storage';
import { isValidBookingDate } from '@/lib/timezone';
import { assertDateOpen, storeClosedResponse } from '@/lib/store-closures';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { date, startTime, endTime, reason } = body;

    if (!date || !startTime) {
      return NextResponse.json(
        { success: false, error: 'Date and Start Time are required' },
        { status: 400 }
      );
    }

    if (!isValidBookingDate(date)) {
      return NextResponse.json(
        { success: false, error: 'Can only block slots for Today or Tomorrow' },
        { status: 400 }
      );
    }

    await assertDateOpen(date);
    const blocked = await blockSlot(date, startTime, endTime || startTime, reason);
    return NextResponse.json({ success: true, blocked });
  } catch (error: any) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to block slot' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const startTime = searchParams.get('startTime');

    if (!date || !startTime) {
      return NextResponse.json(
        { success: false, error: 'Date and startTime query params are required' },
        { status: 400 }
      );
    }

    if (!isValidBookingDate(date)) {
      return NextResponse.json({ success: false, error: 'Choose Today or Tomorrow.' }, { status: 400 });
    }
    await assertDateOpen(date);
    const unblocked = await unblockSlot(date, startTime);
    return NextResponse.json({ success: unblocked });
  } catch (error: any) {
    const closed = storeClosedResponse(error);
    if (closed) return closed;
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to unblock slot' },
      { status: 500 }
    );
  }
}
