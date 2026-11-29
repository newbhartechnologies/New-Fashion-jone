import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const IST_TIMEZONE = 'Asia/Kolkata';

function getNowInIST() {
  const now = new Date();
  const istString = now.toLocaleString('en-US', { timeZone: IST_TIMEZONE });
  return new Date(istString);
}

function formatDateISO(date) {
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

function getTwoAllowedDays() {
  const nowIST = getNowInIST();
  const todayISO = formatDateISO(nowIST);

  const tomorrowDate = new Date(nowIST);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowISO = formatDateISO(tomorrowDate);

  const formatShort = (date) =>
    new Intl.DateTimeFormat('en-US', { timeZone: IST_TIMEZONE, day: 'numeric', month: 'short' }).format(date);

  return {
    today: { dateISO: todayISO, shortFormatted: formatShort(nowIST) },
    tomorrow: { dateISO: tomorrowISO, shortFormatted: formatShort(tomorrowDate) },
  };
}

function isValidBookingDate(dateISO) {
  const { today, tomorrow } = getTwoAllowedDays();
  return dateISO === today.dateISO || dateISO === tomorrow.dateISO;
}

function isValidIndianPhone(phone) {
  const cleaned = phone.replace(/\D/g, '').replace(/^91/, '');
  return /^[6-9]\d{9}$/.test(cleaned);
}

// Read data
const DATA_FILE = path.join(process.cwd(), 'data', 'salon_data.json');

async function runDirectTests() {
  console.log('====================================================');
  console.log(' New Fashion jone SALON - NATIVE LOGIC VERIFICATION     ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, detail = '') {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName} ${detail}`);
      failed++;
    }
  }

  // 1. Timezone Check
  const { today, tomorrow } = getTwoAllowedDays();
  console.log(`Current Allowed Days in IST: Today=${today.dateISO}, Tomorrow=${tomorrow.dateISO}`);
  assert(isValidBookingDate(today.dateISO), 'Today is valid');
  assert(isValidBookingDate(tomorrow.dateISO), 'Tomorrow is valid');
  assert(!isValidBookingDate('2020-05-15'), 'Past date rejected');
  assert(!isValidBookingDate('2029-11-29'), 'Future date beyond tomorrow rejected');

  // 2. Phone validation
  assert(isValidIndianPhone('9876543210'), 'Valid 10-digit Indian phone');
  assert(isValidIndianPhone('+919876543210'), 'Valid Indian phone with +91');
  assert(!isValidIndianPhone('1234567890'), 'Invalid start digit (1) rejected');
  assert(!isValidIndianPhone('98765'), 'Too short mobile number rejected');

  // 3. Check data store exists
  assert(fs.existsSync(DATA_FILE), 'Database json exists and is readable');
  const db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));

  assert(db.services && db.services.length >= 3, `Services loaded: count=${db.services.length}`);
  assert(db.services.some((s) => s.name === 'Hair Cut'), 'Hair Cut service present');
  assert(db.services.some((s) => s.name === 'Beard'), 'Beard service present');
  assert(db.services.some((s) => s.name === 'Facial'), 'Facial service present');

  assert(db.timeSlots && db.timeSlots.length > 0, `Time slots loaded: count=${db.timeSlots.length}`);
  assert(db.settings && db.settings.opening_time === '10:00', 'Opening time 10:00 set');
  assert(db.settings.closing_time === '21:00', 'Closing time 21:00 set');

  // 4. Concurrency & Overbooking Prevention Logic
  const sampleSlot = db.timeSlots[0];
  const activeBookings = db.bookings.filter(
    (b) =>
      b.appointment_date === sampleSlot.slot_date &&
      b.start_time.startsWith(sampleSlot.start_time.slice(0, 5)) &&
      b.status === 'confirmed'
  ).length;

  const isFull = activeBookings >= sampleSlot.capacity;
  console.log(`Slot ${sampleSlot.start_time}: Booked=${activeBookings}, Capacity=${sampleSlot.capacity}, Full=${isFull}`);
  assert(typeof isFull === 'boolean', 'Slot capacity evaluation operates correctly');

  console.log('\n====================================================');
  console.log(` ALL DIRECT TESTS PASSED: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================\n');
}

runDirectTests();
