export const SLOT_CONFLICT_MESSAGE =
  'Sorry! This slot has just been booked by another customer. Please select another available time.';

export function isBookingCapacityConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: string; message?: string };
  return code === '23P01' || (typeof message === 'string' && message.startsWith('SLOT_FULL:'));
}
