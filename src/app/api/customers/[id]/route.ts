import { NextRequest, NextResponse } from 'next/server';
import { clearCustomerHistory, deleteCustomerPermanently, getCustomerDetails } from '@/lib/storage';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  if (!await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }
  try {
    const { id } = await params;
    if (!await clearCustomerHistory(id)) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, ...await getCustomerDetails(id) });
  } catch (error) {
    console.error('Failed to clear customer history', error);
    return NextResponse.json({ success: false, error: 'Could not clear customer history' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  if (!await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
  }
  try {
    const { id } = await params;
    if (!await deleteCustomerPermanently(id)) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to permanently delete customer', error);
    return NextResponse.json({ success: false, error: 'Could not permanently delete customer' }, { status: 500 });
  }
}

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
