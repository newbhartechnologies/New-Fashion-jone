import { NextRequest, NextResponse } from 'next/server';
import { getCustomerDetails } from '@/lib/storage';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  req: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const details = await getCustomerDetails(id);

    if (!details) {
      return NextResponse.json(
        { success: false, error: 'Customer not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, ...details });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to fetch customer details',
      },
      { status: 500 }
    );
  }
}
