import { NextRequest, NextResponse } from 'next/server';
import { getCustomers, getCustomerDetails } from '@/lib/storage';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const phone = searchParams.get('phone');

    if (!phone) {
      const customers = await getCustomers(searchParams.get('query')?.trim());
      return NextResponse.json({ success: true, customers });
    }

    const details = await getCustomerDetails(phone);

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
