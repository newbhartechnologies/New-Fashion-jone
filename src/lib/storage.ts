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
  getNowInIST,
  formatDateISO,
} from './timezone';
import { supabase, supabaseAdmin, isSupabaseConfigured } from './supabase';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'salon_data.json');

interface LocalDB {
  services: Service[];
  customers: Customer[];
  timeSlots: TimeSlot[];
  bookings: Booking[];
  blockedSlots: BlockedSlot[];
  breakTimes: BreakTime[];
  settings: AvailabilitySettings;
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

  let slotIndex = 1;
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
    slotIndex++;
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
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const { today, tomorrow } = getTwoAllowedDays();

  if (!fs.existsSync(DATA_FILE)) {
    const initialSlots = [
      ...generateDefaultSlotsForDate(today.dateISO),
      ...generateDefaultSlotsForDate(tomorrow.dateISO),
    ];

    const initialDB: LocalDB = {
      services: DEFAULT_SERVICES,
      customers: [],
      timeSlots: initialSlots,
      bookings: [],
      blockedSlots: [],
      breakTimes: DEFAULT_BREAKS,
      settings: DEFAULT_SETTINGS,
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initialDB, null, 2), 'utf-8');
    return initialDB;
  }

  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const data: LocalDB = JSON.parse(raw);

    // Ensure slots for today and tomorrow exist
    const hasTodaySlots = data.timeSlots.some((s) => s.slot_date === today.dateISO);
    const hasTomorrowSlots = data.timeSlots.some((s) => s.slot_date === tomorrow.dateISO);

    let updated = false;
    if (!hasTodaySlots) {
      data.timeSlots.push(...generateDefaultSlotsForDate(today.dateISO, data.settings));
      updated = true;
    }
    if (!hasTomorrowSlots) {
      data.timeSlots.push(...generateDefaultSlotsForDate(tomorrow.dateISO, data.settings));
      updated = true;
    }

    if (updated) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
    }

    return data;
  } catch (e) {
    const fallbackDB: LocalDB = {
      services: DEFAULT_SERVICES,
      customers: [],
      timeSlots: [
        ...generateDefaultSlotsForDate(today.dateISO),
        ...generateDefaultSlotsForDate(tomorrow.dateISO),
      ],
      bookings: [],
      blockedSlots: [],
      breakTimes: DEFAULT_BREAKS,
      settings: DEFAULT_SETTINGS,
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(fallbackDB, null, 2), 'utf-8');
    return fallbackDB;
  }
}

function writeLocalDB(data: LocalDB): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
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
  if (isSupabaseConfigured() && supabase) {
    const { data, error } = await supabase
      .from('services')
      .select('*')
      .eq('is_active', true)
      .order('price', { ascending: true });
    if (!error && data && data.length > 0) {
      return data;
    }
  }

  const db = readLocalDB();
  return db.services.filter((s) => s.is_active);
}

export async function getAllServices(): Promise<Service[]> {
  if (isSupabaseConfigured() && supabase) {
    const { data, error } = await supabase.from('services').select('*').order('created_at', { ascending: true });
    if (!error && data) return data;
  }

  const db = readLocalDB();
  return db.services;
}

export async function saveService(service: Partial<Service>): Promise<Service> {
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    if (service.id) {
      const idx = db.services.findIndex((s) => s.id === service.id);
      if (idx !== -1) {
        db.services[idx] = {
          ...db.services[idx],
          ...service,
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
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const idx = db.services.findIndex((s) => s.id === id);
    if (idx !== -1) {
      // Soft-delete / deactivate to avoid breaking historical records
      db.services[idx].is_active = false;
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
  if (isSupabaseConfigured() && supabase) {
    const { data } = await supabase.from('availability_settings').select('*').limit(1).single();
    if (data) return data;
  }
  const db = readLocalDB();
  return db.settings;
}

export async function updateSettings(settings: Partial<AvailabilitySettings>): Promise<AvailabilitySettings> {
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
  const db = readLocalDB();
  return db.breakTimes;
}

export async function addBreakTime(breakTime: Omit<BreakTime, 'id'>): Promise<BreakTime> {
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

export async function getSlotsForDate(dateISO: string): Promise<TimeSlot[]> {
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

      return {
        ...slot,
        booked_count: bookedCount,
        is_blocked: !!blockedItem,
        block_reason: blockedItem?.reason,
        is_break: !!breakItem,
        break_reason: breakItem?.reason,
        is_expired: isExpired,
      };
    });
}

export async function getSlotSummary(dateISO: string): Promise<SlotAvailabilitySummary> {
  const slots = await getSlotsForDate(dateISO);
  let total = slots.length;
  let booked = 0;
  let blocked = 0;
  let available = 0;

  for (const slot of slots) {
    if (slot.is_blocked || slot.is_break) {
      blocked++;
    } else if ((slot.booked_count || 0) >= slot.capacity) {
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
  const { today, tomorrow } = getTwoAllowedDays();
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const todaySlots = db.timeSlots.filter((s) => s.slot_date === today.dateISO);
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

export async function bookAppointment(request: BookingRequest): Promise<{
  booking: Booking;
  cancellationToken: string;
}> {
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
    const service = db.services.find((s) => s.id === request.service_id && s.is_active);
    if (!service) {
      throw new Error('INVALID_SERVICE: Selected salon service is inactive or not found.');
    }

    // 4. Verify slot is not blocked
    const isBlocked = db.blockedSlots.some(
      (b) =>
        b.slot_date === request.appointment_date &&
        b.start_time.slice(0, 5) === request.start_time.slice(0, 5)
    );
    if (isBlocked) {
      throw new Error('SLOT_BLOCKED: This appointment slot is currently blocked by the salon.');
    }

    // 5. Verify break time
    const isBreak = db.breakTimes.some((br) => {
      if (!br.is_active) return false;
      if (br.slot_date && br.slot_date !== request.appointment_date) return false;
      const reqStart = request.start_time.slice(0, 5);
      return reqStart >= br.start_time.slice(0, 5) && reqStart < br.end_time.slice(0, 5);
    });
    if (isBreak) {
      throw new Error('SLOT_IN_BREAK: Selected slot falls inside salon break time.');
    }

    // 6. Find or create slot and check capacity atomically
    let slot = db.timeSlots.find(
      (s) =>
        s.slot_date === request.appointment_date &&
        s.start_time.slice(0, 5) === request.start_time.slice(0, 5)
    );

    if (!slot) {
      slot = {
        id: `slot_${request.appointment_date}_${request.start_time.replace(':', '')}`,
        slot_date: request.appointment_date,
        start_time: request.start_time,
        end_time: request.end_time || request.start_time,
        capacity: db.settings.default_capacity || 1,
        is_active: true,
      };
      db.timeSlots.push(slot);
    }

    const activeBookingsCount = db.bookings.filter(
      (b) =>
        b.appointment_date === request.appointment_date &&
        b.start_time.slice(0, 5) === request.start_time.slice(0, 5) &&
        b.status === 'confirmed'
    ).length;

    if (activeBookingsCount >= slot.capacity) {
      throw new Error('SLOT_FULL: All slots for this time are currently booked. Please choose another time.');
    }

    // 7. Find or create customer
    const cleanPhone = request.phone.trim();
    let customer = db.customers.find((c) => c.phone === cleanPhone);
    if (!customer) {
      customer = {
        id: `cust_${Date.now()}`,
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

    // Calculate end time based on service duration
    const [h, m] = request.start_time.split(':').map(Number);
    const endMinutes = h * 60 + (m || 0) + (service.duration_minutes || 30);
    const endH = Math.floor(endMinutes / 60);
    const endM = endMinutes % 60;
    const computedEndTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

    const newBooking: Booking = {
      id: `bk_${Date.now()}`,
      booking_reference: bookingRef,
      customer_id: customer.id,
      service_id: service.id,
      appointment_date: request.appointment_date,
      start_time: request.start_time.slice(0, 5),
      end_time: computedEndTime,
      status: 'confirmed',
      cancellation_token_hash: tokenHash,
      notes: request.notes,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      customer,
      service,
    };

    db.bookings.push(newBooking);
    writeLocalDB(db);

    return {
      booking: newBooking,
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
  const db = readLocalDB();
  let list = db.bookings.map((b) => {
    const customer = db.customers.find((c) => c.id === b.customer_id);
    const service = db.services.find((s) => s.id === b.service_id);
    return { ...b, customer, service };
  });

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
  const db = readLocalDB();
  const booking = db.bookings.find(
    (b) => b.booking_reference.toUpperCase() === reference.trim().toUpperCase()
  );
  if (!booking) return null;

  const customer = db.customers.find((c) => c.id === booking.customer_id);
  const service = db.services.find((s) => s.id === booking.service_id);
  return { ...booking, customer, service };
}

export async function getBookingByCancelToken(token: string): Promise<Booking | null> {
  const tokenHash = hashToken(token);
  const db = readLocalDB();
  const booking = db.bookings.find((b) => b.cancellation_token_hash === tokenHash);
  if (!booking) return null;

  const customer = db.customers.find((c) => c.id === booking.customer_id);
  const service = db.services.find((s) => s.id === booking.service_id);
  return { ...booking, customer, service };
}

export async function cancelBookingWithToken(token: string): Promise<boolean> {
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

export async function updateBookingStatus(
  bookingId: string,
  status: BookingStatus
): Promise<Booking | null> {
  const release = await acquireLock();
  try {
    const db = readLocalDB();
    const booking = db.bookings.find((b) => b.id === bookingId);
    if (!booking) return null;

    booking.status = status;
    booking.updated_at = new Date().toISOString();
    writeLocalDB(db);

    const customer = db.customers.find((c) => c.id === booking.customer_id);
    const service = db.services.find((s) => s.id === booking.service_id);
    return { ...booking, customer, service };
  } finally {
    release();
  }
}

// ----------------------------------------------------------------------
// CUSTOMER MANAGEMENT
// ----------------------------------------------------------------------

export async function getCustomers(searchQuery?: string): Promise<Customer[]> {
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
  });

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    customers = customers.filter(
      (c) => c.full_name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }

  return customers.sort((a, b) => (b.total_bookings || 0) - (a.total_bookings || 0));
}

export async function getCustomerDetails(customerId: string): Promise<{
  customer: Customer;
  bookings: Booking[];
} | null> {
  const db = readLocalDB();
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) return null;

  const bookings = db.bookings
    .filter((b) => b.customer_id === customerId)
    .map((b) => ({
      ...b,
      service: db.services.find((s) => s.id === b.service_id),
    }))
    .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date));

  return { customer, bookings };
}

// ----------------------------------------------------------------------
// ANALYTICS
// ----------------------------------------------------------------------

export async function getAdminAnalytics() {
  const { today, tomorrow } = getTwoAllowedDays();
  const db = readLocalDB();

  const todayBookings = db.bookings.filter((b) => b.appointment_date === today.dateISO);
  const tomorrowBookings = db.bookings.filter((b) => b.appointment_date === tomorrow.dateISO);
  const completedBookings = db.bookings.filter((b) => b.status === 'completed');
  const cancelledBookings = db.bookings.filter((b) => b.status === 'cancelled');

  // Service breakdown
  const serviceStats: Record<string, number> = {};
  for (const b of db.bookings) {
    const s = db.services.find((srv) => srv.id === b.service_id);
    const sName = s?.name || 'Other';
    serviceStats[sName] = (serviceStats[sName] || 0) + 1;
  }

  return {
    todayCount: todayBookings.length,
    tomorrowCount: tomorrowBookings.length,
    completedCount: completedBookings.length,
    cancelledCount: cancelledBookings.length,
    totalBookings: db.bookings.length,
    totalCustomers: db.customers.length,
    serviceStats,
    todayISO: today.dateISO,
    tomorrowISO: tomorrow.dateISO,
  };
}
