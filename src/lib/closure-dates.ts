export const closureReasons = ['Holiday', 'Festival', 'Personal Leave', 'Family Function', 'Maintenance', 'Emergency', 'Other'];

export function shiftDay(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T12:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function displayDay(date?: string | null) {
  return date ? date.split('-').reverse().join('-') : '—';
}

export function dateSpan(first: string, second: string) {
  const [start, end] = [first, second].sort();
  const length = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  return length <= 366 ? Array.from({ length }, (_, offset) => shiftDay(start, offset)) : [];
}

export type Selection = 'single' | 'multiple' | 'range';
export type ClosureDate = {
  id: string; closure_date: string; is_active: boolean; affected_count: number;
  cancelled_count: number; reopened_at: string | null; reopened_by: string | null;
};
export type ClosureGroup = {
  id: string; selection_type: Selection; reason: string; customer_notice: string | null;
  created_by: string; created_at: string; updated_at: string; dates: ClosureDate[];
};
export type ClosurePreview = {
  total: number; active: number; completed: number; cancelled: number; value: number; token: string;
  bookings: { id: string; date: string; time: string; status: string; customer: string; service: string; amount: number }[];
};
export type PublicClosure = { date: string; notice: string | null };
export type SalonStatus = { open: boolean; today: string; nextClosure?: string; nextOpening: string; upcomingDays: number };

export function nextOpenDay(from: string, closed: Set<string>) {
  let date = from;
  while (closed.has(date)) date = shiftDay(date, 1);
  return date;
}
