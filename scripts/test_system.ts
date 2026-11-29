import {
  getTwoAllowedDays,
  isValidBookingDate,
  isTimeSlotExpired,
  isValidIndianPhone,
  cleanPhoneNumber,
  formatTime12h,
} from '../src/lib/timezone';
import {
  bookAppointment,
  getSlotsForDate,
  blockSlot,
  unblockSlot,
  cancelBookingWithToken,
  getServices,
  getAdminAnalytics,
  getBookingByReference,
} from '../src/lib/storage';

async function runTests() {
  console.log('====================================================');
  console.log(' New Fashion jone SALON SYSTEM - COMPREHENSIVE TEST RUN ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // 1. Timezone & Allowed Days Test
  const { today, tomorrow } = getTwoAllowedDays();
  console.log(`Current Allowed Days (Asia/Kolkata): Today=${today.dateISO}, Tomorrow=${tomorrow.dateISO}`);
  assert(isValidBookingDate(today.dateISO), 'Today is valid booking date');
  assert(isValidBookingDate(tomorrow.dateISO), 'Tomorrow is valid booking date');
  assert(!isValidBookingDate('2020-01-01'), 'Past date (2020-01-01) rejected');
  assert(!isValidBookingDate('2030-12-31'), 'Future date beyond tomorrow rejected');

  // 2. Indian Phone Validation Test
  assert(isValidIndianPhone('9876543210'), 'Valid 10-digit Indian phone (9876543210)');
  assert(isValidIndianPhone('+919876543210'), 'Valid phone with +91 (+919876543210)');
  assert(!isValidIndianPhone('1234567890'), 'Invalid start digit (1234567890) rejected');
  assert(!isValidIndianPhone('98765'), 'Short phone number rejected');

  // 3. Service Loading Test
  const services = await getServices();
  assert(services.length >= 3, 'Default services loaded (Hair Cut, Beard, Facial)', `Found ${services.length}`);
  const hairCut = services.find((s) => s.name === 'Hair Cut') || services[0];

  // 4. Time Slot Fetching Test
  const tomorrowSlots = await getSlotsForDate(tomorrow.dateISO);
  assert(tomorrowSlots.length > 0, `Tomorrow slots generated (${tomorrowSlots.length} slots)`);
  const testSlot = tomorrowSlots[0];
  console.log(`Using slot: ${testSlot.start_time} on ${tomorrow.dateISO}`);

  // 5. Booking Creation Test
  const customerName = 'Amit Kumar';
  const customerPhone = '9876543210';
  const bookingResult = await bookAppointment({
    full_name: customerName,
    phone: customerPhone,
    service_id: hairCut.id,
    appointment_date: tomorrow.dateISO,
    start_time: testSlot.start_time,
  });

  assert(!!bookingResult.booking.booking_reference, `Booking created with ref: ${bookingResult.booking.booking_reference}`);
  assert(bookingResult.booking.customer?.full_name === customerName, 'Customer name saved correctly');
  assert(bookingResult.booking.status === 'confirmed', 'Booking status confirmed');

  // 6. Concurrency & Capacity Test (Attempt second booking on full capacity 1 slot)
  let overbookErrorCaught = false;
  try {
    await bookAppointment({
      full_name: 'Simultaneous Customer 2',
      phone: '9888877777',
      service_id: hairCut.id,
      appointment_date: tomorrow.dateISO,
      start_time: testSlot.start_time,
    });
  } catch (err: any) {
    if (err.message?.includes('SLOT_FULL')) {
      overbookErrorCaught = true;
    }
  }
  assert(overbookErrorCaught, 'Concurrency Protection: Overbooking rejected with SLOT_FULL error');

  // 7. Booking Lookup by Reference Test
  const foundBooking = await getBookingByReference(bookingResult.booking.booking_reference);
  assert(!!foundBooking && foundBooking.id === bookingResult.booking.id, 'Lookup booking by reference works');

  // 8. Cancellation Test
  const cancelSuccess = await cancelBookingWithToken(bookingResult.cancellationToken);
  assert(cancelSuccess, 'Cancellation with secure token succeeds');

  const afterCancelBooking = await getBookingByReference(bookingResult.booking.booking_reference);
  assert(afterCancelBooking?.status === 'cancelled', 'Booking status updated to cancelled');

  // 9. Capacity Restoration Test (Slot should be bookable again now)
  let rebookSuccess = false;
  try {
    const rebook = await bookAppointment({
      full_name: 'Customer Re-booking Slot',
      phone: '9999988888',
      service_id: hairCut.id,
      appointment_date: tomorrow.dateISO,
      start_time: testSlot.start_time,
    });
    if (rebook.booking.status === 'confirmed') {
      rebookSuccess = true;
    }
  } catch (err) {
    rebookSuccess = false;
  }
  assert(rebookSuccess, 'Capacity released: Slot bookable again after cancellation');

  // 10. Slot Blocking Test
  const secondSlot = tomorrowSlots[1];
  await blockSlot(tomorrow.dateISO, secondSlot.start_time, secondSlot.end_time, 'Maintenance');
  let blockTestPassed = false;
  try {
    await bookAppointment({
      full_name: 'Blocked Slot Tester',
      phone: '9876543210',
      service_id: hairCut.id,
      appointment_date: tomorrow.dateISO,
      start_time: secondSlot.start_time,
    });
  } catch (err: any) {
    if (err.message?.includes('SLOT_BLOCKED')) {
      blockTestPassed = true;
    }
  }
  assert(blockTestPassed, 'Slot blocking: Booking rejected on blocked slot with SLOT_BLOCKED');

  // 11. Unblock Slot Test
  await unblockSlot(tomorrow.dateISO, secondSlot.start_time);
  const slotsAfterUnblock = await getSlotsForDate(tomorrow.dateISO);
  const unblockedSlotItem = slotsAfterUnblock.find((s) => s.start_time === secondSlot.start_time);
  assert(!unblockedSlotItem?.is_blocked, 'Unblock Slot: Slot successfully unblocked');

  // 12. Admin Analytics Test
  const analytics = await getAdminAnalytics();
  assert(typeof analytics.todayCount === 'number', 'Analytics: todayCount is valid');
  assert(typeof analytics.tomorrowCount === 'number', 'Analytics: tomorrowCount is valid');
  assert(analytics.cancelledCount >= 1, 'Analytics: includes cancelled count');

  console.log('\n====================================================');
  console.log(` TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Test runner fatal error:', e);
  process.exit(1);
});
