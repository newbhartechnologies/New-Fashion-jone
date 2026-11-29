/**
 * Timezone utilities for Asia/Kolkata (IST)
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns current Date in Asia/Kolkata timezone
 */
export function getNowInIST(): Date {
  const now = new Date();
  const istString = now.toLocaleString('en-US', { timeZone: IST_TIMEZONE });
  return new Date(istString);
}

/**
 * Formats a Date object to YYYY-MM-DD in Asia/Kolkata
 */
export function formatDateISO(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  return `${year}-${month}-${day}`;
}

export interface DayOption {
  type: 'today' | 'tomorrow';
  dateISO: string; // "2026-11-29"
  dayName: string; // "Sunday"
  dateFormatted: string; // "29 November"
  shortFormatted: string; // "29 Nov"
  fullLabel: string; // "Today, 29 Nov"
}

/**
 * Returns the exact two permitted booking days: Today and Tomorrow in Asia/Kolkata
 */
export function getTwoAllowedDays(): { today: DayOption; tomorrow: DayOption } {
  const nowIST = getNowInIST();

  const todayISO = formatDateISO(nowIST);

  // Tomorrow
  const tomorrowDate = new Date(nowIST);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowISO = formatDateISO(tomorrowDate);

  const formatDay = (date: Date) =>
    new Intl.DateTimeFormat('en-US', { timeZone: IST_TIMEZONE, weekday: 'long' }).format(date);

  const formatDateMonth = (date: Date) =>
    new Intl.DateTimeFormat('en-US', { timeZone: IST_TIMEZONE, day: 'numeric', month: 'long' }).format(date);

  const formatShort = (date: Date) =>
    new Intl.DateTimeFormat('en-US', { timeZone: IST_TIMEZONE, day: 'numeric', month: 'short' }).format(date);

  return {
    today: {
      type: 'today',
      dateISO: todayISO,
      dayName: formatDay(nowIST),
      dateFormatted: formatDateMonth(nowIST),
      shortFormatted: formatShort(nowIST),
      fullLabel: `Today, ${formatShort(nowIST)}`,
    },
    tomorrow: {
      type: 'tomorrow',
      dateISO: tomorrowISO,
      dayName: formatDay(tomorrowDate),
      dateFormatted: formatDateMonth(tomorrowDate),
      shortFormatted: formatShort(tomorrowDate),
      fullLabel: `Tomorrow, ${formatShort(tomorrowDate)}`,
    },
  };
}

/**
 * Validates if the given date ISO is strictly Today or Tomorrow in Asia/Kolkata
 */
export function isValidBookingDate(dateISO: string): boolean {
  const { today, tomorrow } = getTwoAllowedDays();
  return dateISO === today.dateISO || dateISO === tomorrow.dateISO;
}

/**
 * Checks if a time slot has already expired today
 * @param dateISO YYYY-MM-DD
 * @param timeStr HH:mm or HH:mm:ss
 */
export function isTimeSlotExpired(dateISO: string, timeStr: string): boolean {
  const { today } = getTwoAllowedDays();
  if (dateISO !== today.dateISO) {
    // Tomorrow slots are not expired
    return false;
  }

  const nowIST = getNowInIST();
  const currentHours = nowIST.getHours();
  const currentMinutes = nowIST.getMinutes();

  const [hours, minutes] = timeStr.split(':').map(Number);

  if (hours < currentHours) return true;
  if (hours === currentHours && minutes <= currentMinutes) return true;
  return false;
}

/**
 * Converts 24h time "14:00" or "14:00:00" to "02:00 PM"
 */
export function formatTime12h(timeStr: string): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  h = h ? h : 12; // 0 becomes 12
  const formattedH = h < 10 ? `0${h}` : `${h}`;
  return `${formattedH}:${m} ${ampm}`;
}

/**
 * Validates Indian 10-digit mobile number format
 */
export function isValidIndianPhone(phone: string): boolean {
  // Strip spaces, dashes, +91 prefix
  const cleaned = phone.replace(/\D/g, '').replace(/^91/, '');
  return /^[6-9]\d{9}$/.test(cleaned);
}

/**
 * Cleans phone number to 10 digits
 */
export function cleanPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 12 && cleaned.startsWith('91')) {
    return cleaned.slice(2);
  }
  return cleaned;
}
