import { NextRequest, NextResponse } from 'next/server';
import { getBreakTimes, addBreakTime, deleteBreakTime } from '@/lib/storage';

export async function GET() {
  try {
    const breaks = await getBreakTimes();
    return NextResponse.json({ success: true, breaks });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch break times' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { start_time, end_time, reason, slot_date } = body;

    if (!start_time || !end_time || !reason) {
      return NextResponse.json(
        { success: false, error: 'Start time, end time, and reason are required' },
        { status: 400 }
      );
    }

    const created = await addBreakTime({
      start_time,
      end_time,
      reason: reason.trim(),
      slot_date: slot_date || null,
      is_active: true,
    });

    return NextResponse.json({ success: true, breakTime: created }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to add break time' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Break ID is required' }, { status: 400 });
    }

    const deleted = await deleteBreakTime(id);
    return NextResponse.json({ success: deleted });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete break time' },
      { status: 500 }
    );
  }
}
