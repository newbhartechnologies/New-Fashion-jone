import { NextRequest, NextResponse } from 'next/server';
import { getCustomerDetails } from '@/lib/storage';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const details = await getCustomerDetails(params.id);
    if (!details) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, ...details });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch customer details' },
      { status: 500 }
    );
  }
}
