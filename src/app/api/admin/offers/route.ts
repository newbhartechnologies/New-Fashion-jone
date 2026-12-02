import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, getAdminUser } from '@/lib/admin-session';
import { getDatabase } from '@/lib/supabase';
import { readOffers, readOfferSettings } from '@/lib/offers-server';
import { displayDefaults, settingsDefaults } from '@/lib/offers';
import { getServices } from '@/lib/storage';
import { isDate } from '@/lib/closure-dates';

const headers = { 'Cache-Control': 'no-store' };
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });
const admin = (req: NextRequest) => getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const integer = (value: unknown, fallback: number | null = null) => Number.isInteger(value) ? Number(value) : fallback;

export async function GET(req: NextRequest) {
  if (!await admin(req)) return json({ error: 'Authentication required.' }, 401);
  try {
    const db = getDatabase();
    if (!db) throw new Error('Database unavailable');
    const { searchParams } = req.nextUrl;
    const from = searchParams.get('from');
    const through = searchParams.get('through');
    const id = searchParams.get('id');
    const report = db.rpc('salon_offer_report', {
      p_from: isDate(from) ? from : null, p_through: isDate(through) ? through : null,
      p_offer: id && uuid.test(id) ? id : null,
    });
    const [offers, settings, services, { data, error }] = await Promise.all([readOffers(db), readOfferSettings(db), getServices(), report]);
    if (error) console.error('Offer reporting unavailable', { code: error.code });
    return json({ offers, settings, services, report: data, reportNotice: error
      ? error.code === 'PGRST202'
        ? 'Redemption reports are unavailable until Supabase migration 20261202020000 is applied.'
        : 'Redemption reports are temporarily unavailable.'
      : null, now: Date.now() });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    console.error('Offer management unavailable', { code });
    return json({ error: code === 'PGRST205' || code === '42P01'
      ? 'The offer tables are unavailable. Apply Supabase migration 20261202010000 to the connected project.'
      : 'Unable to load promotion management.' }, 503);
  }
}

export async function POST(req: NextRequest) {
  if (!await admin(req)) return json({ error: 'Authentication required.' }, 401);
  try {
    const db = getDatabase();
    if (!db) throw new Error('Database unavailable');
    const body = await req.json();
    if (body.settings && typeof body.settings === 'object') {
      const options = { ...settingsDefaults };
      for (const key of Object.keys(settingsDefaults) as (keyof typeof settingsDefaults)[]) {
        if (typeof settingsDefaults[key] === 'boolean' && typeof body.settings[key] === 'boolean') Object.assign(options, { [key]: body.settings[key] });
      }
      options.limit = Math.max(1, Math.min(12, integer(body.settings.limit, 4)!));
      if (['left', 'right'].includes(body.settings.position)) options.position = body.settings.position;
      if (['subtle', 'medium', 'strong'].includes(body.settings.intensity)) options.intensity = body.settings.intensity;
      if (['glow', 'shine', 'pulse', 'static'].includes(body.settings.animation)) options.animation = body.settings.animation;
      if (['priority', 'savings', 'ending'].includes(body.settings.order)) options.order = body.settings.order;
      await db.from('salon_offer_settings').update({ options }).eq('id', true).throwOnError();
      return json({ success: true });
    }
    if (body.action && typeof body.id === 'string' && uuid.test(body.id)) {
      if (!['disabled', 'archived'].includes(body.action)) return json({ error: 'Unknown offer action.' }, 400);
      const { data } = await db.from('salon_offers').update({ state: body.action, updated_at: new Date().toISOString() })
        .eq('id', body.id).neq('state', 'archived').select('id').maybeSingle().throwOnError();
      return data ? json({ success: true }) : json({ error: 'This offer is unavailable.' }, 404);
    }
    const o = body.offer;
    if (!o || !Array.isArray(o.service_ids) || o.service_ids.some((id: unknown) => typeof id !== 'string' || !uuid.test(id)) ||
      (o.id && (typeof o.id !== 'string' || !uuid.test(o.id))) ||
      !['draft', 'published', 'disabled'].includes(o.state) ||
      !['percentage', 'fixed', 'package', 'combo_percentage'].includes(o.kind) ||
      !['standard', 'festival', 'weekday', 'flash', 'first'].includes(o.theme) ||
      !['booking', 'appointment'].includes(o.basis) || !Number.isFinite(Date.parse(o.starts_at)) ||
      (o.ends_at && !(Date.parse(o.ends_at) > Date.parse(o.starts_at)))) {
      return json({ error: 'Check the services, discount type and offer schedule.' }, 400);
    }
    const image = text(o.image_url, 500);
    if (image && !/^\/salon\/[\w-]+\.(webp|avif|jpg|png)$/.test(image) &&
        !/^https:\/\/[^\s]+$/.test(image)) return json({ error: 'Enter an HTTPS image URL or select a salon photo.' }, 400);
    const display = Object.fromEntries(Object.entries(displayDefaults).map(([key, value]) =>
      [key, typeof o.display?.[key] === 'boolean' ? o.display[key] : value]));
    const { error } = await db.rpc('save_salon_offer', { p_ids: o.service_ids, p_offer: {
      id: o.id || null, title: text(o.title, 120), description: text(o.description, 350),
      details: text(o.details, 2000), image_url: image, label: text(o.label, 32),
      theme: o.theme, kind: o.kind, value: integer(o.value), coupon: text(o.coupon, 32).toUpperCase() || null,
      starts_at: o.starts_at, ends_at: o.ends_at || null, basis: o.basis,
      weekdays: Array.isArray(o.weekdays) ? o.weekdays.filter((day: number) => Number.isInteger(day) && day >= 0 && day <= 6) : [],
      hour_start: o.hour_start || null, hour_end: o.hour_end || null, state: o.state,
      priority: integer(o.priority, 0), max_uses: integer(o.max_uses), max_per_customer: integer(o.max_per_customer),
      first_only: o.first_only === true, minimum: integer(o.minimum, 0), cap: integer(o.cap), stack: o.stack === true, display,
    } });
    if (error?.message.startsWith('INVALID_OFFER:')) return json({ error: error.message.split(': ')[1] }, 400);
    if (error && ['23514', '23502', '22007', '22003'].includes(error.code)) {
      return json({ error: 'Check the offer title, discount, usage limits and appointment hours.' }, 400);
    }
    if (error) throw error;
    return json({ success: true });
  } catch {
    return json({ error: 'Unable to save the offer.' }, 503);
  }
}
