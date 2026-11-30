import { NextRequest } from 'next/server';
import { closureFailure, closureJson, closureRpc, validDates } from '@/lib/store-closures';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const dates = validDates(body?.dates);
  if (!dates) return closureJson({ success: false, error: 'Select valid closure dates.' }, 400);
  try {
    const preview = await closureRpc('preview_store_closure', { p_dates: dates });
    return closureJson({ success: true, preview });
  } catch (error) {
    return closureFailure(error);
  }
}
