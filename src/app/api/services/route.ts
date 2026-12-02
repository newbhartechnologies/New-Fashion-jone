import { NextRequest, NextResponse } from 'next/server';
import { getServices, getAllServices, saveService, deleteService } from '@/lib/storage';
import { catalogueCategories } from '@/lib/service-catalogue';
import { isSalonPhoto } from '@/components/SalonPhoto';

function invalidCatalogueMetadata(body: Record<string, unknown>) {
  return (body.catalogue_category != null && !catalogueCategories.includes(String(body.catalogue_category)))
    || (body.catalogue_photo != null && !isSalonPhoto(body.catalogue_photo));
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const includeAll = searchParams.get('all') === 'true';

    const services = includeAll ? await getAllServices() : await getServices();
    return NextResponse.json({ success: true, services });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch services' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.name || body.price == null || !body.duration_minutes) {
      return NextResponse.json(
        { success: false, error: 'Name, price, and duration are required' },
        { status: 400 }
      );
    }
    if (invalidCatalogueMetadata(body)) return NextResponse.json({ success: false, error: 'Choose a valid service category and photo.' }, { status: 400 });

    const created = await saveService({
      name: body.name.trim(),
      description: body.description?.trim() || '',
      price: Number(body.price),
      duration_minutes: Number(body.duration_minutes),
      is_active: body.is_active !== undefined ? body.is_active : true,
      catalogue_category: body.catalogue_category,
      catalogue_photo: body.catalogue_photo,
    });

    return NextResponse.json({ success: true, service: created }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create service' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: 'Service ID is required' }, { status: 400 });
    }
    if (invalidCatalogueMetadata(body)) return NextResponse.json({ success: false, error: 'Choose a valid service category and photo.' }, { status: 400 });

    const updated = await saveService(body);
    return NextResponse.json({ success: true, service: updated });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update service' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Service ID is required' }, { status: 400 });
    }

    const deleted = await deleteService(id);
    return deleted
      ? NextResponse.json({ success: true })
      : NextResponse.json({ success: false, error: 'Service not found' }, { status: 404 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to archive service' },
      { status: 500 }
    );
  }
}
