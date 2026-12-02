import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/supabase';
import { readOfferFeed } from '@/lib/offers-server';
import { isDate } from '@/lib/closure-dates';
import { cleanPhoneNumber, isValidIndianPhone } from '@/lib/timezone';

const headers = { 'Cache-Control': 'no-store' };
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await readOfferFeed(), { headers });
  } catch {
    return NextResponse.json({ error: 'Offers are temporarily unavailable.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  try {
    const { ids, date, time, phone, coupon } = await request.json();
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length ||
      ids.some(id => typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) ||
      !isDate(date) || typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(time)) {
      return NextResponse.json({ error: 'Choose valid services and an appointment time.' }, { status: 400, headers });
    }
    const db = getDatabase();
    if (!db) return NextResponse.json({ quote: null }, { headers });
    const { data, error } = await db.rpc('salon_offer_quote', {
      p_ids: ids, p_date: date, p_time: time,
      p_phone: typeof phone === 'string' && isValidIndianPhone(phone) ? cleanPhoneNumber(phone) : null,
      p_coupon: typeof coupon === 'string' ? coupon.trim().toUpperCase().slice(0, 32) : null,
    });
    if (error?.message.startsWith('INVALID_SERVICE:')) {
      return NextResponse.json({ error: 'A selected service is no longer available.' }, { status: 400, headers });
    }
    if (error) throw error;
    return NextResponse.json({ quote: data }, { headers });
  } catch {
    return NextResponse.json({ error: 'Unable to check the current price.' }, { status: 503, headers });
  }
}
