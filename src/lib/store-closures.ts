import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, getAdminUser } from './admin-session';
import { isDate, nextOpenDay, shiftDay, type ClosureGroup, type ClosurePreview, type PublicClosure } from './closure-dates';
import { getDatabase } from './supabase';
import { formatDateISO } from './timezone';

export const closedMessage = 'The salon is closed on the selected date. Please choose another available date.';

export async function closureRpc<T>(name: string, args = {}) {
  const db = getDatabase();
  if (!db) throw new Error('Store closures require Supabase');
  const { data } = await db.rpc(name, args).throwOnError();
  return data as T;
}

export async function publicClosures(from: string) {
  if (!getDatabase()) return [];
  return closureRpc<PublicClosure[]>('get_public_store_closures', { p_from: from });
}

export async function assertDateOpen(date: string) {
  if (getDatabase()) await closureRpc('assert_salon_date_open', { p_date: date });
}

export function salonStatus(closures: PublicClosure[], settings: { opening_time: string; closing_time: string }, now = new Date()) {
  const today = formatDateISO(now);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', timeStyle: 'medium', hourCycle: 'h23' }).format(now);
  const closed = new Set(closures.map(({ date }) => date));
  const nextOpening = nextOpenDay(time >= settings.closing_time.slice(0, 5) + ':00' ? shiftDay(today, 1) : today, closed);
  return {
    open: !closed.has(today) && time >= settings.opening_time.slice(0, 5) + ':00' && time < settings.closing_time.slice(0, 5) + ':00',
    today, nextOpening, nextClosure: closures[0]?.date, upcomingDays: closures.length,
  };
}

export function closureJson(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function databaseMessage(error: unknown) {
  return error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
}

export function storeClosedResponse(error: unknown) {
  if (!databaseMessage(error).startsWith('STORE_CLOSED:')) return null;
  return closureJson({ success: false, code: 'STORE_CLOSED', message: closedMessage, error: closedMessage }, 409);
}

export function closureFailure(error: unknown) {
  const message = databaseMessage(error);
  const [code] = message.split(':');
  if (['INVALID_CLOSURE', 'CLOSURE_CONFLICT'].includes(code)) {
    return closureJson({ success: false, code, error: message.slice(code.length + 1).trim() }, code === 'INVALID_CLOSURE' ? 400 : 409);
  }
  console.error('Store closure request failed', error);
  return closureJson({ success: false, error: 'Store closures could not be loaded or saved.' }, 500);
}

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export function validDates(value: unknown): string[] | null {
  const today = formatDateISO(new Date());
  const limit = shiftDay(today, 3660);
  if (!Array.isArray(value) || value.length > 366 || value.some(date => !isDate(date) || date < today || date > limit)) return null;
  return [...new Set<string>(value)].sort();
}

export function getClosureGroups(id: string | null = null) {
  return closureRpc<ClosureGroup[]>('get_store_closure_groups', { p_id: id });
}

export async function saveClosure(req: NextRequest, action: 'create' | 'edit' | 'reopen', groupId?: string) {
  try {
    const admin = await getAdminUser(req.cookies.get(ADMIN_COOKIE)?.value);
    if (!admin) return closureJson({ success: false, error: 'Authentication required.' }, 401);
    const body = await req.json().catch(() => null);
    const dates = validDates(body?.dates);
    const id = groupId ?? body?.id;
    if (!isUuid(id) || !isUuid(body?.requestId) || !dates?.length ||
        (action !== 'create' && (typeof body.version !== 'string' || !Number.isFinite(Date.parse(body.version)))) ||
        (action !== 'reopen' && (
          !['single', 'multiple', 'range'].includes(body.selection) ||
          typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 160 ||
          (body.notice != null && (typeof body.notice !== 'string' || body.notice.length > 1000)) ||
          typeof body.token !== 'string' || !/^[a-f0-9]{32}$/.test(body.token)
        ))) {
      return closureJson({ success: false, error: 'Check the selected dates and closure details.' }, 400);
    }
    const result = await closureRpc<{ id?: string; preview?: ClosurePreview }>('save_store_closure', {
      p_id: id, p_request: body.requestId, p_actor: admin.id, p_action: action,
      p_version: body.version ?? null, p_dates: dates, p_selection: body.selection ?? null,
      p_reason: body.reason ?? null, p_notice: body.notice ?? null, p_preview: body.token ?? null,
    });
    if (result.preview) return closureJson({
      success: false, code: 'PREVIEW_CHANGED', error: 'Appointments changed. Review the updated preview and confirm again.', preview: result.preview,
    }, 409);
    return closureJson({ success: true, id: result.id }, action === 'create' ? 201 : 200);
  } catch (error) {
    return closureFailure(error);
  }
}
