import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  Service,
  Customer,
  TimeSlot,
  Booking,
  BlockedSlot,
  BreakTime,
  AvailabilitySettings,
  BookingRequest,
  SlotAvailabilitySummary,
  BookingStatus,
} from '@/types';
import {
  getTwoAllowedDays,
  isValidBookingDate,
  isTimeSlotExpired,
  formatDateISO,
} from './timezone';
import { getDatabase } from './supabase';
import { publicClosures, salonStatus } from './store-closures';

const bookingSelect = 'id, booking_reference, customer_id, service_id, appointment_date, start_time, end_time, status, notes, created_at, updated_at, selected_services, offer_pricing, customer:customers(*), service:services(*)';

function getLocalDataFile() {
  const file = process.env.SALON_LOCAL_DATA_FILE;
  if (!file || process.env.NODE_ENV === 'production') {
    throw new Error('Local salon storage requires a development data file');
  }
  return path.resolve(file);
}

interface LocalDB {
  services: Service[];
  customers: Customer[];
  timeSlots: TimeSlot[];
  bookings: Booking[];
  blockedSlots: BlockedSlot[];
  breakTimes: BreakTime[];
  settings: AvailabilitySettings;
  incomeResets?: Record<string, string>;
}

const DEFAULT_SETTINGS: AvailabilitySettings = {
  opening_time: '10:00',
  closing_time: '21:00',
  slot_interval_minutes: 60,
  appointment_duration_minutes: 30,
  default_capacity: 1,
};

const DEFAULT_SERVICES: Service[] = [
  {
    id: 's1',
    name: 'Hair Cut',
    description: 'Precision haircut, hair wash, and professional blow-dry styling',
    duration_minutes: 30,
    price: 250,
    is_active: true,
  },
  {
    id: 's2',
    name: 'Beard',
    description: 'Beard shaping, trim, hot towel cleanse, and nourishing beard oil',
    duration_minutes: 20,
    price: 150,
    is_active: true,
  },
  {
    id: 's3',
    name: 'Facial',
    description: 'Deep cleansing, gentle exfoliating scrub, face massage, and glow mask',
    duration_minutes: 45,
    price: 600,
    is_active: true,
  },
];

const DEFAULT_BREAKS: BreakTime[] = [
  {
    id: 'b1',
    slot_date: null, // everyday
    start_time: '14:00',
    end_time: '15:00',
    reason: 'Lunch Break',
    is_active: true,
  },
];

// Helper to generate slots for a given date from settings
function generateDefaultSlotsForDate(
  dateISO: string,
  settings: AvailabilitySettings = DEFAULT_SETTINGS
): TimeSlot[] {
  const slots: TimeSlot[] = [];
  const [startH, startM] = settings.opening_time.split(':').map(Number);
  const [endH, endM] = settings.closing_time.split(':').map(Number);

  let currentMin = startH * 60 + (startM || 0);
  const closingMin = endH * 60 + (endM || 0);

  if (!Number.isInteger(settings.slot_interval_minutes) || settings.slot_interval_minutes <= 0) {
    throw new Error('The slot interval must be a positive number of minutes');
  }
  while (currentMin + settings.slot_interval_minutes <= closingMin) {
    const sH = Math.floor(currentMin / 60);
    const sM = currentMin % 60;
    const nextMin = currentMin + settings.slot_interval_minutes;
    const eH = Math.floor(nextMin / 60);
    const eM = nextMin % 60;

    const startTime = `${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')}`;
    const endTime = `${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}`;

    slots.push({
      id: `slot_${dateISO}_${startTime.replace(':', '')}`,
      slot_date: dateISO,
      start_time: startTime,
      end_time: endTime,
      capacity: settings.default_capacity,
      is_active: true,
    });

    currentMin = nextMin;
  }

  return slots;
}

// In-memory mutex for concurrency prevention
let lockPromise: Promise<void> = Promise.resolve();
function acquireLock(): Promise<() => void> {
  let release: () => void;
  const newLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  const currentLock = lockPromise;
  lockPromise = lockPromise.then(() => newLock);
  return currentLock.then(() => release!);
}

function readLocalDB(): LocalDB {
  const file = getLocalDataFile();
  const { today, tomorrow } = getTwoAllowedDays();

  if (!fs.existsSync(file)) {
    const initialDB: LocalDB = {
      services: DEFAULT_SERVICES,
      customers: [],
      bookings: [],
      timeSlots: [today, tomorrow].flatMap(({ dateISO }) => generateDefaultSlotsForDate(dateISO)),
      blockedSlots: [],
      breakTimes: DEFAULT_BREAKS,
      settings: DEFAULT_SETTINGS,
    };
    writeLocalDB(initialDB);
    return initialDB;
  }

  const data: LocalDB = JSON.parse(fs.readFileSync(file, 'utf-8'));
  const missingDays = [today, tomorrow].filter(({ dateISO }) =>
    !data.timeSlots.some((slot) => slot.slot_date === dateISO));
  if (missingDays.length) {
    data.timeSlots.push(...missingDays.flatMap(({ dateISO }) => generateDefaultSlotsForDate(dateISO, data.settings)));
    writeLocalDB(data);
  }
  return data;
}

function writeLocalDB(data: LocalDB): void {
  const file = getLocalDataFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

/**
 * Hash cancellation token securely with SHA-256
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generates a random alphanumeric token
 */
export function generateToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

/**
 * Generates a human-friendly booking reference: FZ-XXXXXX
 */
export function generateBookingReference(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let ref = 'FZ-';
  for (let i = 0; i < 6; i++) {
    ref += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return ref;
}

// ----------------------------------------------------------------------
// EXPORTED SERVICES
// ----------------------------------------------------------------------

export async function getServices(): Promise<Service[]> {
  const dbClient = getDatabase();
  if (dbClient) return (await dbClient.from('services').select('*').eq('is_active', true).order('price').throwOnError()).data ?? [];
  const db = readLocalDB();
  return db.services.filter((s) => s.is_active && !s.deleted_at);
}

export async function getAllServices(): Promise<Service[]> {
  const dbClient = getDatabase();
  if (dbClient) return (await dbClient.from('services').select('*').is('deleted_at', null).order('created_at').throwOnError()).data ?? [];
  const db = readLocalDB();
  return db.services.filter((service) => !service.deleted_at);
}

export async function saveService(service: Partial<Service>): Promise<Service> {
  const client = getDatabase();
  if (client) {
    const { id, name, description, price, duration_minutes, is_active, catalogue_category, catalogue_photo } = service;
    const fields = { name, description, price, duration_minutes, is_active, catalogue_category, catalogue_photo };
    const query = id ? client.from('services').update(fields).eq('id', id).is('deleted_at', null) : client.from('services').insert(fields);
    return (await query.select().single().throwOnError()).data;
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    if (service.id) {
      const idx = db.services.findIndex((s) => s.id === service.id);
      if (idx !== -1) {
        if (db.services[idx].deleted_at) throw new Error('Service was deleted');
        const { deleted_at: _deletedAt, ...fields } = service;
        db.services[idx] = {
          ...db.services[idx],
          ...fields,
          updated_at: new Date().toISOString(),
        } as Service;
        writeLocalDB(db);
        return db.services[idx];
      }
    }

    const newService: Service = {
      id: service.id || `srv_${Date.now()}`,
      name: service.name || 'New Service',
      description: service.description || '',
      duration_minutes: Number(service.duration_minutes) || 30,
      price: Number(service.price) || 0,
      is_active: service.is_active !== undefined ? service.is_active : true,
      catalogue_category: service.catalogue_category,
      catalogue_photo: service.catalogue_photo,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.services.push(newService);
    writeLocalDB(db);
    return newService;
  } finally {
    release();
  }
}

export async function deleteService(id: string): Promise<boolean> {
  const client = getDatabase();
  const deletedAt = new Date().toISOString();
  if (client) {
    const { data: archived } = await client.from('services')
      .update({ is_active: false, deleted_at: deletedAt }).eq('id', id).is('deleted_at', null)
      .select('id').maybeSingle().throwOnError();
    if (archived) return true;
    const { data: existing } = await client.from('services').select('deleted_at').eq('id', id).maybeSingle().throwOnError();
    return Boolean(existing?.deleted_at);
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const idx = db.services.findIndex((s) => s.id === id);
    if (idx !== -1) {
      if (db.services[idx].deleted_at) return true;
      db.services[idx].is_active = false;
      db.services[idx].deleted_at = deletedAt;
      writeLocalDB(db);
      return true;
    }
    return false;
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// SETTINGS
// ----------------------------------------------------------------------

export async function getSettings(): Promise<AvailabilitySettings> {
  const client = getDatabase();
  if (client) return (await client.from('availability_settings').select('*').order('id').limit(1).single().throwOnError()).data;
  const db = readLocalDB();
  return db.settings;
}

export async function updateSettings(settings: Partial<AvailabilitySettings>): Promise<AvailabilitySettings> {
  const client = getDatabase();
  if (client) {
    const current = await getSettings();
    const { opening_time, closing_time, slot_interval_minutes, appointment_duration_minutes, default_capacity } = settings;
    return (await client.from('availability_settings').update({
      opening_time, closing_time, slot_interval_minutes, appointment_duration_minutes, default_capacity,
    }).eq('id', current.id).select().single().throwOnError()).data;
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    db.settings = {
      ...db.settings,
      ...settings,
      updated_at: new Date().toISOString(),
    };
    writeLocalDB(db);
    return db.settings;
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// BREAK TIMES
// ----------------------------------------------------------------------

export async function getBreakTimes(): Promise<BreakTime[]> {
  const client = getDatabase();
  if (client) return (await client.from('break_times').select('*').order('start_time').throwOnError()).data ?? [];
  const db = readLocalDB();
  return db.breakTimes;
}

export async function addBreakTime(breakTime: Omit<BreakTime, 'id'>): Promise<BreakTime> {
  const client = getDatabase();
  if (client) return (await client.from('break_times').insert(breakTime).select().single().throwOnError()).data;
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const newBreak: BreakTime = {
      id: `brk_${Date.now()}`,
      ...breakTime,
      created_at: new Date().toISOString(),
    };
    db.breakTimes.push(newBreak);
    writeLocalDB(db);
    return newBreak;
  } finally {
    release();
  }
}

export async function deleteBreakTime(id: string): Promise<boolean> {
  const client = getDatabase();
  if (client) return Boolean((await client.from('break_times').delete().eq('id', id).select('id').maybeSingle().throwOnError()).data);
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    db.breakTimes = db.breakTimes.filter((b) => b.id !== id);
    writeLocalDB(db);
    return true;
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// TIME SLOTS & AVAILABILITY
// ----------------------------------------------------------------------

async function ensureDatabaseSchedule(client: NonNullable<ReturnType<typeof getDatabase>>, dateISO: string) {
  const readSlots = () => client.from('time_slots').select('*').eq('slot_date', dateISO).order('start_time').throwOnError();
  const { data: slots } = await readSlots();
  if (slots?.length) return slots;
  const defaults = generateDefaultSlotsForDate(dateISO, await getSettings());
  if (!defaults.length) return [];
  await client.rpc('replace_salon_schedule', {
    p_date: dateISO,
    p_slots: defaults.map(({ start_time, end_time, capacity }) => ({ start_time, end_time, capacity })),
    p_only_if_missing: true,
  }).throwOnError();
  return (await readSlots()).data ?? [];
}

function localCapacityUnit(bookings: Booking[], date: string, start: string, end: string, capacity: number, ignore?: string) {
  const overlaps = bookings.filter((booking) => booking.id !== ignore && booking.appointment_date === date &&
    booking.status === 'confirmed' && !booking.deleted_at &&
    booking.start_time.slice(0, 5) < end && booking.end_time.slice(0, 5) > start);
  const used = new Set(overlaps.flatMap((booking) => booking.capacity_unit ? [booking.capacity_unit] : []));
  // Local JSON files written before capacity allocation still count toward occupancy.
  for (const booking of overlaps) {
    if (booking.capacity_unit) continue;
    let unit = 1;
    while (used.has(unit)) unit++;
    used.add(unit);
  }
  let unit = 1;
  while (used.has(unit)) unit++;
  return unit <= capacity ? unit : null;
}

function localEndTime(start: string, duration: number) {
  const [hour, minute] = start.split(':').map(Number);
  const end = hour * 60 + minute + duration;
  if (end >= 24 * 60) return null;
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

export async function getSlotsForDate(dateISO: string, duration?: number): Promise<TimeSlot[]> {
  const client = getDatabase();
  if (client) {
    if (!isValidBookingDate(dateISO)) return [];
    const slots = await ensureDatabaseSchedule(client, dateISO);
    const [blocks, breaks, bookings, fullSlots] = await Promise.all([
      client.from('blocked_slots').select('start_time, reason').eq('slot_date', dateISO).throwOnError(),
      getBreakTimes(),
      client.from('bookings').select('start_time').eq('appointment_date', dateISO).eq('status', 'confirmed').throwOnError(),
      duration === undefined ? null : client.rpc('get_full_salon_slots', {
        p_date: dateISO, p_duration: duration,
      }).throwOnError(),
    ]);
    const fullStarts = new Set<string>(fullSlots?.data ?? []);
    return (slots ?? []).filter((slot) => slot.is_active).map((slot) => {
      const block = blocks.data?.find((entry) => entry.start_time === slot.start_time);
      const pause = breaks.find((entry) => entry.is_active && (!entry.slot_date || entry.slot_date === dateISO)
        && slot.start_time < entry.end_time && slot.end_time > entry.start_time);
      return {
        ...slot,
        booked_count: bookings.data?.filter((booking) => booking.start_time === slot.start_time).length ?? 0,
        is_full_for_duration: duration === undefined ? undefined : fullStarts.has(slot.start_time),
        is_blocked: Boolean(block),
        block_reason: block?.reason,
        is_break: Boolean(pause),
        break_reason: pause?.reason,
        is_expired: isTimeSlotExpired(dateISO, slot.start_time),
      };
    });
  }
  // Validate date is within Today/Tomorrow
  if (!isValidBookingDate(dateISO)) {
    return [];
  }

  const db = readLocalDB();
  let slots = db.timeSlots.filter((s) => s.slot_date === dateISO);

  if (slots.length === 0) {
    slots = generateDefaultSlotsForDate(dateISO, db.settings);
    db.timeSlots.push(...slots);
    writeLocalDB(db);
  }

  const blockedList = db.blockedSlots.filter((b) => b.slot_date === dateISO);
  const breaks = db.breakTimes.filter(
    (b) => b.is_active && (b.slot_date === null || b.slot_date === dateISO)
  );

  return slots
    .filter((slot) => slot.is_active)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .map((slot) => {
      // Count active confirmed bookings
      const bookedCount = db.bookings.filter(
        (b) =>
          b.appointment_date === dateISO &&
          b.start_time.startsWith(slot.start_time.slice(0, 5)) &&
          b.status === 'confirmed'
      ).length;

      const blockedItem = blockedList.find(
        (bl) => bl.start_time.slice(0, 5) === slot.start_time.slice(0, 5)
      );

      const breakItem = breaks.find((br) => {
        const slotStart = slot.start_time.slice(0, 5);
        const breakStart = br.start_time.slice(0, 5);
        const breakEnd = br.end_time.slice(0, 5);
        return slotStart >= breakStart && slotStart < breakEnd;
      });

      const isExpired = isTimeSlotExpired(dateISO, slot.start_time);
      const end = duration === undefined ? null : localEndTime(slot.start_time, duration);

      return {
        ...slot,
        booked_count: bookedCount,
        is_full_for_duration: duration === undefined ? undefined : !end ||
          localCapacityUnit(db.bookings, dateISO, slot.start_time.slice(0, 5), end, slot.capacity) === null,
        is_blocked: !!blockedItem,
        block_reason: blockedItem?.reason,
        is_break: !!breakItem,
        break_reason: breakItem?.reason,
        is_expired: isExpired,
      };
    });
}

export async function manageSlot(
  date: string,
  originalStart: string,
  edit: { start: string; end: string; capacity: number } | null
): Promise<string | null> {
  const client = getDatabase();
  if (client) {
    const { data } = await client.rpc('manage_salon_slot', {
      p_date: date, p_original_start: originalStart,
      p_start: edit?.start ?? null, p_end: edit?.end ?? null, p_capacity: edit?.capacity ?? null,
    }).throwOnError();
    return data;
  }

  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const findSlot = (start: string) => db.timeSlots.find(
      (slot) => slot.slot_date === date && slot.start_time.slice(0, 5) === start
    );
    const slot = findSlot(originalStart);
    if (!slot?.is_active) return edit ? 'This slot no longer exists.' : null;

    const confirmed = db.bookings.filter((booking) => booking.appointment_date === date &&
      booking.start_time.slice(0, 5) === originalStart && booking.status === 'confirmed').length;
    if (confirmed && (!edit || edit.start !== originalStart || edit.end !== slot.end_time.slice(0, 5))) {
      return 'Cancel the confirmed bookings before changing the slot time or deleting it.';
    }
    if (edit && edit.capacity < confirmed) return 'Capacity cannot be lower than the number of confirmed bookings.';

    if (!edit) {
      slot.is_active = false;
    } else if (edit.start === originalStart) {
      Object.assign(slot, { end_time: edit.end, capacity: edit.capacity });
    } else {
      const target = findSlot(edit.start);
      if (target?.is_active) return 'A slot already starts at that time.';
      const fields = { end_time: edit.end, capacity: edit.capacity, is_active: true };
      slot.is_active = false;
      if (target) Object.assign(target, fields);
      else db.timeSlots.push({
        ...fields, id: `slot_${date}_${edit.start.replace(':', '')}`, slot_date: date, start_time: edit.start,
      });
    }
    writeLocalDB(db);
    return null;
  } finally {
    release();
  }
}

export function getSlotSummary(slots: TimeSlot[]): SlotAvailabilitySummary {
  const total = slots.length;
  let booked = 0;
  let blocked = 0;
  let available = 0;

  for (const slot of slots) {
    if (slot.is_blocked || slot.is_break) {
      blocked++;
    } else if (slot.is_full_for_duration || (slot.booked_count || 0) >= slot.capacity) {
      booked++;
    } else if (!slot.is_expired) {
      available++;
    } else {
      // expired slot
      blocked++;
    }
  }

  return { total, booked, available, blocked };
}

export async function blockSlot(
  dateISO: string,
  startTime: string,
  endTime: string,
  reason: string = 'Blocked by Salon Admin'
): Promise<BlockedSlot> {
  const client = getDatabase();
  if (client) return (await client.from('blocked_slots').upsert({
    slot_date: dateISO, start_time: startTime, end_time: endTime, reason,
  }, { onConflict: 'slot_date,start_time' }).select().single().throwOnError()).data;
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const existingIdx = db.blockedSlots.findIndex(
      (b) => b.slot_date === dateISO && b.start_time.slice(0, 5) === startTime.slice(0, 5)
    );

    const blocked: BlockedSlot = {
      id: `blk_${Date.now()}`,
      slot_date: dateISO,
      start_time: startTime,
      end_time: endTime,
      reason,
      created_at: new Date().toISOString(),
    };

    if (existingIdx !== -1) {
      db.blockedSlots[existingIdx] = blocked;
    } else {
      db.blockedSlots.push(blocked);
    }

    writeLocalDB(db);
    return blocked;
  } finally {
    release();
  }
}

export async function unblockSlot(dateISO: string, startTime: string): Promise<boolean> {
  const client = getDatabase();
  if (client) return Boolean((await client.from('blocked_slots').delete().eq('slot_date', dateISO).eq('start_time', startTime).select('id').maybeSingle().throwOnError()).data);
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const initialLen = db.blockedSlots.length;
    db.blockedSlots = db.blockedSlots.filter(
      (b) => !(b.slot_date === dateISO && b.start_time.slice(0, 5) === startTime.slice(0, 5))
    );
    writeLocalDB(db);
    return db.blockedSlots.length < initialLen;
  } finally {
    release();
  }
}

export async function bulkGenerateSlots(
  dateISO: string,
  openingTime: string,
  closingTime: string,
  intervalMinutes: number,
  capacity: number
): Promise<TimeSlot[]> {
  const client = getDatabase();
  if (client) {
    const slots = generateDefaultSlotsForDate(dateISO, {
      opening_time: openingTime, closing_time: closingTime, slot_interval_minutes: intervalMinutes,
      appointment_duration_minutes: intervalMinutes, default_capacity: capacity,
    });
    await client.rpc('replace_salon_schedule', {
      p_date: dateISO,
      p_slots: slots.map(({ start_time, end_time, capacity: slotCapacity }) => ({ start_time, end_time, capacity: slotCapacity })),
    }).throwOnError();
    return getSlotsForDate(dateISO);
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    // Do not overwrite booked slots
    const bookedSlotTimes = new Set(
      db.bookings
        .filter((b) => b.appointment_date === dateISO && b.status === 'confirmed')
        .map((b) => b.start_time.slice(0, 5))
    );

    // Keep existing slots that have active bookings
    const preservedSlots = db.timeSlots.filter(
      (s) => s.slot_date === dateISO && bookedSlotTimes.has(s.start_time.slice(0, 5))
    );

    // Generate new schedule
    const newSlots = generateDefaultSlotsForDate(dateISO, {
      opening_time: openingTime,
      closing_time: closingTime,
      slot_interval_minutes: intervalMinutes,
      appointment_duration_minutes: intervalMinutes,
      default_capacity: capacity,
    });

    // Merge: if slot already has active booking, preserve its original capacity or keep it
    const finalSlots = newSlots.map((ns) => {
      const match = preservedSlots.find(
        (ps) => ps.start_time.slice(0, 5) === ns.start_time.slice(0, 5)
      );
      return match || ns;
    });

    // Remove old slots for this date and append new
    db.timeSlots = db.timeSlots.filter((s) => s.slot_date !== dateISO).concat(finalSlots);
    writeLocalDB(db);
    return finalSlots;
  } finally {
    release();
  }
}

export async function copyTodaySlotsToTomorrow(): Promise<boolean> {
  const client = getDatabase();
  if (client) {
    const { today, tomorrow } = getTwoAllowedDays();
    const slots = await getSlotsForDate(today.dateISO);
    if (!slots.length) return false;
    await client.rpc('replace_salon_schedule', {
      p_date: tomorrow.dateISO,
      p_slots: slots.map(({ start_time, end_time, capacity }) => ({ start_time, end_time, capacity })),
    }).throwOnError();
    return true;
  }
  const { today, tomorrow } = getTwoAllowedDays();
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const todaySlots = db.timeSlots.filter((s) => s.slot_date === today.dateISO && s.is_active);
    if (todaySlots.length === 0) return false;

    // Tomorrow's existing active booked times
    const tomorrowBookedTimes = new Set(
      db.bookings
        .filter((b) => b.appointment_date === tomorrow.dateISO && b.status === 'confirmed')
        .map((b) => b.start_time.slice(0, 5))
    );

    const copiedTomorrowSlots: TimeSlot[] = todaySlots.map((ts) => ({
      ...ts,
      id: `slot_${tomorrow.dateISO}_${ts.start_time.replace(':', '')}`,
      slot_date: tomorrow.dateISO,
    }));

    // Keep tomorrow's slots that are booked even if not in today's pattern
    const preservedTomorrowSlots = db.timeSlots.filter(
      (s) => s.slot_date === tomorrow.dateISO && tomorrowBookedTimes.has(s.start_time.slice(0, 5))
    );

    const merged = copiedTomorrowSlots.map((cs) => {
      const match = preservedTomorrowSlots.find(
        (ps) => ps.start_time.slice(0, 5) === cs.start_time.slice(0, 5)
      );
      return match || cs;
    });

    db.timeSlots = db.timeSlots.filter((s) => s.slot_date !== tomorrow.dateISO).concat(merged);
    writeLocalDB(db);
    return true;
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// BOOKING ATOMIC SUBMISSION & CONCURRENCY CONTROL
// ----------------------------------------------------------------------

function withSelectedServices(booking: Booking): Booking;
function withSelectedServices(booking: Booking | null): Booking | null;
function withSelectedServices(booking: Booking | null): Booking | null {
  const services = booking?.selected_services;
  if (!booking || !services?.length) return booking;

  return {
    ...booking,
    service: {
      ...services[0],
      name: services.map((service) => service.name).join(', '),
      price: booking.offer_pricing ? booking.offer_pricing.final / 100 : services.reduce((total, service) => total + service.price, 0),
      duration_minutes: services.reduce((total, service) => total + service.duration_minutes, 0),
    },
  };
}

export async function bookAppointment(request: BookingRequest): Promise<{
  booking: Booking;
  cancellationToken: string;
}> {
  const serviceIds = request.service_ids ?? [request.service_id];
  if (serviceIds.length === 0 || new Set(serviceIds).size !== serviceIds.length) {
    throw new Error('INVALID_SERVICE: Select at least one salon service without duplicates.');
  }

  const client = getDatabase();
  if (client) {
    if (serviceIds.some((id) => !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) {
      throw new Error('INVALID_SERVICE: Selected salon service is unavailable.');
    }
    if (isValidBookingDate(request.appointment_date)) await ensureDatabaseSchedule(client, request.appointment_date);
    const cancellationToken = generateToken();
    const reference = generateBookingReference();
    const { data } = await client.rpc('book_salon_with_quote', {
      p_full_name: request.full_name,
      p_phone: request.phone,
      p_service_ids: serviceIds,
      p_appointment_date: request.appointment_date,
      p_start_time: request.start_time,
      p_booking_ref: reference,
      p_token_hash: hashToken(cancellationToken),
      p_notes: request.notes ?? null,
      p_coupon: request.coupon ?? null,
      p_expected: request.expected_quote ?? null,
    }).throwOnError();
    if (data.quote) {
      throw Object.assign(new Error('The booking price has changed. Review the updated total before confirming.'), { quote: data.quote });
    }
    const booking: Booking = {
      id: data.booking_id,
      booking_reference: reference,
      customer_id: data.customer_id,
      service_id: serviceIds[0],
      selected_services: data.selected_services,
      offer_pricing: data.offer_pricing,
      appointment_date: data.appointment_date,
      start_time: data.start_time,
      end_time: data.end_time,
      status: 'confirmed',
    };
    return { booking: withSelectedServices(booking), cancellationToken };
  }
  const release = await acquireLock();
  try {
    const { today, tomorrow } = getTwoAllowedDays();

    // 1. Strict Two-Day Validation (Asia/Kolkata)
    if (!isValidBookingDate(request.appointment_date)) {
      throw new Error(
        `BOOKING_DATE_OUT_OF_RANGE: Bookings are strictly restricted to Today (${today.shortFormatted}) and Tomorrow (${tomorrow.shortFormatted}).`
      );
    }

    // 2. Validate past time for Today
    if (isTimeSlotExpired(request.appointment_date, request.start_time)) {
      throw new Error('PAST_TIME_SLOT: The selected appointment time has already passed.');
    }

    const db = readLocalDB();

    // 3. Verify service exists and active
    const services = serviceIds.map((id) => {
      const service = db.services.find((s) => s.id === id && s.is_active && !s.deleted_at);
      if (!service) {
        throw new Error('INVALID_SERVICE: Selected salon service is inactive or not found.');
      }
      return service;
    });
    const duration = services.reduce((total, service) => total + service.duration_minutes, 0);
    const computedEndTime = localEndTime(request.start_time, duration);
    if (!computedEndTime) {
      throw new Error('INVALID_SLOT: The services must finish on the appointment date.');
    }
    const startTime = request.start_time.slice(0, 5);
    if (services.length > 1 && computedEndTime > db.settings.closing_time.slice(0, 5)) {
      throw new Error('INVALID_SLOT: The selected services would run past closing time.');
    }

    // 4. Verify slot is not blocked
    const isBlocked = db.blockedSlots.some(
      (b) =>
        b.slot_date === request.appointment_date &&
        (services.length > 1
          ? startTime < b.end_time.slice(0, 5) && computedEndTime > b.start_time.slice(0, 5)
          : b.start_time.slice(0, 5) === startTime)
    );
    if (isBlocked) {
      throw new Error('SLOT_BLOCKED: This appointment slot is currently blocked by the salon.');
    }

    // 5. Verify break time
    const isBreak = db.breakTimes.some((br) => {
      if (!br.is_active) return false;
      if (br.slot_date && br.slot_date !== request.appointment_date) return false;
      return startTime < br.end_time.slice(0, 5) && computedEndTime > br.start_time.slice(0, 5);
    });
    if (isBreak) {
      throw new Error('SLOT_IN_BREAK: Selected slot falls inside salon break time.');
    }

    // 6. Find an active slot and check capacity atomically
    const slot = db.timeSlots.find(
      (s) =>
        s.is_active &&
        s.slot_date === request.appointment_date &&
        s.start_time.slice(0, 5) === request.start_time.slice(0, 5)
    );

    if (!slot) {
      throw new Error('INVALID_SLOT: Select an active appointment slot.');
    }

    const capacityUnit = localCapacityUnit(db.bookings, request.appointment_date, startTime, computedEndTime, slot.capacity);
    if (capacityUnit === null) {
      throw new Error('SLOT_FULL: All slots for this time are currently booked. Please choose another time.');
    }

    // 7. Find or create customer
    const cleanPhone = request.phone.trim();
    let customer = db.customers.find((c) => c.phone === cleanPhone);
    const existingCustomerId = customer?.id;
    if (existingCustomerId && db.bookings.some((booking) => booking.customer_id === existingCustomerId &&
      booking.appointment_date === request.appointment_date && booking.start_time.slice(0, 5) === startTime &&
      booking.status === 'confirmed' && !booking.deleted_at)) {
      throw new Error('DUPLICATE_BOOKING: This phone number already has a booking for the slot.');
    }
    if (!customer) {
      customer = {
        id: `cust_${crypto.randomUUID()}`,
        full_name: request.full_name.trim(),
        phone: cleanPhone,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.customers.push(customer);
    } else {
      customer.full_name = request.full_name.trim();
      customer.updated_at = new Date().toISOString();
    }

    // 8. Generate unique booking reference and secure cancellation token
    let bookingRef = generateBookingReference();
    while (db.bookings.some((b) => b.booking_reference === bookingRef)) {
      bookingRef = generateBookingReference();
    }

    const cancellationToken = generateToken();
    const tokenHash = hashToken(cancellationToken);

    const newBooking: Booking = {
      id: `bk_${crypto.randomUUID()}`,
      booking_reference: bookingRef,
      customer_id: customer.id,
      service_id: services[0].id,
      selected_services: services.length > 1 ? services : null,
      appointment_date: request.appointment_date,
      start_time: request.start_time.slice(0, 5),
      end_time: computedEndTime,
      status: 'confirmed',
      capacity_unit: capacityUnit,
      cancellation_token_hash: tokenHash,
      notes: request.notes,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      customer,
      service: services[0],
    };

    db.bookings.push(newBooking);
    writeLocalDB(db);

    return {
      booking: withSelectedServices(newBooking),
      cancellationToken,
    };
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// BOOKING MANAGEMENT
// ----------------------------------------------------------------------

export async function getBookings(params?: {
  date?: string;
  status?: string;
  query?: string;
  limit?: number;
}): Promise<Booking[]> {
  const client = getDatabase();
  let list: Booking[];
  if (client) {
    let query = client.from('bookings').select(bookingSelect).is('deleted_at', null)
      .order('appointment_date').order('start_time').order('id');
    if (params?.date) query = query.eq('appointment_date', params.date);
    if (params?.status && params.status !== 'all') query = query.eq('status', params.status);
    list = [];
    for (let offset = 0; ; offset += 500) {
      const { data } = await query.range(offset, offset + 499).throwOnError();
      if (!data?.length) break;
      list.push(...(data as unknown as Booking[]).map((booking) => withSelectedServices(booking)));
      if (data.length < 500) break;
    }
  } else {
    const db = readLocalDB();
    list = db.bookings.filter((b) => !b.deleted_at).map((b) => {
      const customer = db.customers.find((c) => c.id === b.customer_id);
      const service = db.services.find((s) => s.id === b.service_id);
      return withSelectedServices({ ...b, customer, service });
    });
  }

  if (params?.date) {
    list = list.filter((b) => b.appointment_date === params.date);
  }

  if (params?.status && params.status !== 'all') {
    list = list.filter((b) => b.status === params.status);
  }

  if (params?.query) {
    const q = params.query.toLowerCase();
    list = list.filter(
      (b) =>
        b.booking_reference.toLowerCase().includes(q) ||
        b.customer?.full_name.toLowerCase().includes(q) ||
        b.customer?.phone.includes(q) ||
        b.service?.name.toLowerCase().includes(q)
    );
  }

  // Sort by date desc, time asc
  return list.sort((a, b) => {
    if (a.appointment_date !== b.appointment_date) {
      return a.appointment_date.localeCompare(b.appointment_date);
    }
    return a.start_time.localeCompare(b.start_time);
  });
}

export async function getBookingByReference(reference: string): Promise<Booking | null> {
  const client = getDatabase();
  if (client) return withSelectedServices((await client.from('bookings').select(bookingSelect).eq('booking_reference', reference.trim().toUpperCase()).maybeSingle().overrideTypes<Booking, { merge: false }>().throwOnError()).data);
  const db = readLocalDB();
  const booking = db.bookings.find(
    (b) => b.booking_reference.toUpperCase() === reference.trim().toUpperCase()
  );
  if (!booking) return null;

  const customer = db.customers.find((c) => c.id === booking.customer_id);
  const service = db.services.find((s) => s.id === booking.service_id);
  return withSelectedServices({ ...booking, customer, service });
}

export async function getBookingByCancelToken(token: string): Promise<Booking | null> {
  const client = getDatabase();
  if (client) return withSelectedServices((await client.from('bookings').select(bookingSelect).eq('cancellation_token_hash', hashToken(token)).maybeSingle().overrideTypes<Booking, { merge: false }>().throwOnError()).data);
  const tokenHash = hashToken(token);
  const db = readLocalDB();
  const booking = db.bookings.find((b) => b.cancellation_token_hash === tokenHash);
  if (!booking) return null;

  const customer = db.customers.find((c) => c.id === booking.customer_id);
  const service = db.services.find((s) => s.id === booking.service_id);
  return withSelectedServices({ ...booking, customer, service });
}

export async function cancelBookingWithToken(token: string): Promise<boolean> {
  const client = getDatabase();
  if (client) {
    const booking = await getBookingByCancelToken(token);
    if (!booking) return false;
    if (booking.status === 'cancelled') return true;
    const updated = await client.from('bookings').update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', booking.id).eq('status', 'confirmed').select('id').maybeSingle().throwOnError();
    return Boolean(updated.data);
  }
  const release = await acquireLock();
  try {
    const tokenHash = hashToken(token);
    const db = readLocalDB();
    const booking = db.bookings.find((b) => b.cancellation_token_hash === tokenHash);
    if (!booking) return false;

    if (booking.status === 'cancelled') return true;

    booking.status = 'cancelled';
    booking.updated_at = new Date().toISOString();
    writeLocalDB(db);
    return true;
  } finally {
    release();
  }
}

export async function archiveBooking(bookingId: string): Promise<boolean> {
  const client = getDatabase();
  if (client) {
    const { data } = await client.rpc('archive_booking', { p_booking_id: bookingId }).throwOnError();
    return data === true;
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const booking = db.bookings.find((b) => b.id === bookingId);
    if (!booking) return false;
    if (booking.deleted_at) return true;
    booking.deleted_at = new Date().toISOString();
    booking.updated_at = booking.deleted_at;
    if (booking.status === 'confirmed') booking.status = 'cancelled';
    writeLocalDB(db);
    return true;
  } finally {
    release();
  }
}

export async function updateBookingStatus(
  bookingId: string,
  status: BookingStatus,
  paymentConfirmed = false
): Promise<Booking | null> {
  const client = getDatabase();
  const recordPayment = status === 'completed' && paymentConfirmed;
  if (client) {
    if (recordPayment) {
      const { data } = await client.rpc('complete_paid_booking', { p_booking_id: bookingId }).throwOnError();
      if (!data) return null;
      return withSelectedServices((await client.from('bookings').select(bookingSelect)
        .eq('id', bookingId).maybeSingle().overrideTypes<Booking, { merge: false }>().throwOnError()).data);
    }
    const query = client.from('bookings').update({ status, updated_at: new Date().toISOString() }).eq('id', bookingId);
    return withSelectedServices((await query.select(bookingSelect).maybeSingle().overrideTypes<Booking, { merge: false }>().throwOnError()).data);
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const booking = db.bookings.find((b) => b.id === bookingId);
    if (!booking || booking.deleted_at) return null;

    if (status === 'confirmed' && booking.status !== 'confirmed') {
      const start = booking.start_time.slice(0, 5);
      const slot = db.timeSlots.find((slot) => slot.slot_date === booking.appointment_date &&
        slot.start_time.slice(0, 5) === start && slot.is_active);
      const unit = localCapacityUnit(db.bookings, booking.appointment_date, start,
        booking.end_time.slice(0, 5), slot?.capacity ?? 0, booking.id);
      if (unit === null) throw new Error('SLOT_FULL: No capacity is available to reconfirm this booking.');
      booking.capacity_unit = unit;
    }

    const service = db.services.find((s) => s.id === booking.service_id);
    if (recordPayment) {
      if (booking.status !== 'confirmed' && booking.status !== 'completed') return null;
      if (!booking.paid_at) {
        const amount = withSelectedServices({ ...booking, service }).service?.price;
        if (amount === undefined) throw new Error('Booking service price is unavailable');
        booking.paid_at = new Date().toISOString();
        booking.paid_amount = amount;
      }
    }
    booking.status = status;
    booking.updated_at = new Date().toISOString();
    writeLocalDB(db);

    const customer = db.customers.find((c) => c.id === booking.customer_id);
    return withSelectedServices({ ...booking, customer, service });
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// CUSTOMER MANAGEMENT
// ----------------------------------------------------------------------

export async function getCustomers(searchQuery?: string): Promise<Customer[]> {
  const client = getDatabase();
  if (client) {
    const { data } = await client.from('customers').select('*, bookings!inner(appointment_date)').throwOnError();
    const query = searchQuery?.toLowerCase();
    return (data ?? [])
      .filter((customer) => !query || customer.full_name.toLowerCase().includes(query) || customer.phone.includes(query))
      .map(({ bookings, ...customer }) => ({
        ...customer,
        total_bookings: bookings.length,
        last_visit: bookings.map((booking: { appointment_date: string }) => booking.appointment_date).sort().at(-1),
      }))
      .sort((a, b) => b.total_bookings - a.total_bookings);
  }
  const db = readLocalDB();
  let customers = db.customers.map((c) => {
    const customerBookings = db.bookings.filter((b) => b.customer_id === c.id);
    const sorted = customerBookings.sort((a, b) =>
      b.appointment_date.localeCompare(a.appointment_date)
    );
    return {
      ...c,
      total_bookings: customerBookings.length,
      last_visit: sorted[0]?.appointment_date,
    };
  }).filter((customer) => customer.total_bookings > 0);

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    customers = customers.filter(
      (c) => c.full_name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }

  return customers.sort((a, b) => (b.total_bookings || 0) - (a.total_bookings || 0));
}

export async function deleteCustomerPermanently(customerId: string): Promise<boolean> {
  const client = getDatabase();
  if (client) {
    const { data } = await client.rpc('delete_customer_permanently', { p_customer_id: customerId }).throwOnError();
    return data === true;
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    if (!db.customers.some((customer) => customer.id === customerId)) return false;
    db.bookings = db.bookings.filter((booking) => booking.customer_id !== customerId);
    db.customers = db.customers.filter((customer) => customer.id !== customerId);
    writeLocalDB(db);
    return true;
  } finally {
    release();
  }
}

export async function clearCustomerHistory(customerId: string): Promise<boolean> {
  const client = getDatabase();
  if (client) {
    const { data } = await client.from('customers')
      .update({ history_cleared_at: new Date().toISOString() })
      .eq('id', customerId).select('id').maybeSingle().throwOnError();
    return Boolean(data);
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const customer = db.customers.find((item) => item.id === customerId);
    if (!customer) return false;
    customer.history_cleared_at = new Date().toISOString();
    writeLocalDB(db);
    return true;
  } finally {
    release();
  }
}

function isVisibleInCustomerHistory(booking: Booking, customer: Customer): boolean {
  if (booking.status === 'confirmed' || !customer.history_cleared_at) return true;
  return Date.parse(booking.updated_at ?? booking.created_at ?? '') > Date.parse(customer.history_cleared_at);
}

export async function getCustomerDetails(customerId: string): Promise<{
  customer: Customer;
  bookings: Booking[];
} | null> {
  const client = getDatabase();
  if (client) {
    const { data: customer } = await client.from('customers').select('*').eq('id', customerId).maybeSingle().throwOnError();
    if (!customer) return null;
    const { data: bookings } = await client.from('bookings').select(bookingSelect).eq('customer_id', customerId).order('appointment_date', { ascending: false }).throwOnError();
    return {
      customer,
      bookings: (bookings as unknown as Booking[])
        .filter((booking) => isVisibleInCustomerHistory(booking, customer))
        .map((booking) => withSelectedServices(booking)),
    };
  }
  const db = readLocalDB();
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) return null;

  const bookings = db.bookings
    .filter((b) => b.customer_id === customerId && isVisibleInCustomerHistory(b, customer))
    .map((b) => withSelectedServices({
      ...b,
      service: db.services.find((s) => s.id === b.service_id),
    }))
    .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date));

  return { customer, bookings };
}

// ----------------------------------------------------------------------
// ANALYTICS
// ----------------------------------------------------------------------

export async function clearTodayIncome() {
  const client = getDatabase();
  if (client) {
    await client.rpc('clear_today_income').throwOnError();
    return;
  }
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const now = new Date();
    db.incomeResets ??= {};
    db.incomeResets[formatDateISO(now)] = now.toISOString();
    writeLocalDB(db);
  } finally {
    release();
  }
}

export async function getAdminAnalytics() {
  const { today, tomorrow } = getTwoAllowedDays();
  const client = getDatabase();
  const [bookings, income, total, closures, settings] = await Promise.all([
    getBookings(),
    client?.rpc('get_booking_income', { p_day: today.dateISO }),
    client?.rpc('get_total_booking_income'),
    publicClosures(today.dateISO),
    getSettings(),
  ]);
  if (income?.error) {
    console.error('Failed to load booking income', income.error.code, income.error.message);
  }
  const localDB = client ? null : readLocalDB();
  const totalIncome = client ? total?.error ? null : Number(total?.data ?? 0) :
    localDB?.bookings.reduce((sum, booking) => sum + (booking.status === 'completed' ? booking.paid_amount ?? 0 : 0), 0) ?? 0;
  const totalCustomers = client
    ? (await client.from('customers').select('id', { head: true, count: 'exact' }).throwOnError()).count ?? 0
    : localDB?.customers.length ?? 0;

  const todayBookings = bookings.filter((b) => b.appointment_date === today.dateISO);
  const tomorrowBookings = bookings.filter((b) => b.appointment_date === tomorrow.dateISO);
  const completedBookings = bookings.filter((b) => b.status === 'completed');
  const clearedAt = localDB?.incomeResets?.[today.dateISO];
  const todayIncome = client
    ? income?.data == null || income.error ? null : Number(income.data)
    : localDB?.bookings.reduce((sum, booking) => (
      booking.status === 'completed' && booking.paid_at && formatDateISO(new Date(booking.paid_at)) === today.dateISO
        && (!clearedAt || booking.paid_at > clearedAt)
        ? sum + (booking.paid_amount ?? 0)
        : sum
    ), 0) ?? 0;
  const cancelledBookings = bookings.filter((b) => b.status === 'cancelled');

  // Service breakdown
  const serviceStats: Record<string, number> = {};
  for (const b of bookings) {
    const names = b.selected_services?.map((service) => service.name) ?? [b.service?.name || 'Other'];
    for (const name of names) {
      serviceStats[name] = (serviceStats[name] || 0) + 1;
    }
  }

  return {
    todayIncome,
    totalIncome,
    salonStatus: salonStatus(closures, settings),
    todayCount: todayBookings.length,
    tomorrowCount: tomorrowBookings.length,
    completedCount: completedBookings.length,
    cancelledCount: cancelledBookings.length,
    totalBookings: bookings.length,
    totalCustomers: totalCustomers,
    serviceStats,
    todayISO: today.dateISO,
    tomorrowISO: tomorrow.dateISO,
  };
}
