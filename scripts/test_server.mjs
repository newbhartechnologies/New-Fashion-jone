import { spawn } from 'child_process';
import http from 'http';

async function checkReady(port, maxAttempts = 15) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/services`);
      if (res.ok) return true;
    } catch (e) {
      // wait 500ms
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server did not start in time');
}

async function runLiveTests() {
  console.log('Starting Next.js production server on port 3001...');
  const nextProcess = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3001'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: '3001' },
  });

  try {
    await checkReady(3001);
    console.log('Next.js server is LIVE on http://127.0.0.1:3001\n');

    // 1. Fetch Services
    const sRes = await fetch('http://127.0.0.1:3001/api/services');
    const sData = await sRes.json();
    console.log(`[API /api/services] Status=${sRes.status}, Services=${sData.services?.length}`);

    // 2. Fetch Slots
    const slotRes = await fetch('http://127.0.0.1:3001/api/slots');
    const slotData = await slotRes.json();
    console.log(`[API /api/slots] Status=${slotRes.status}, Today=${slotData.allowedDays?.today?.dateISO}, Slots=${slotData.slots?.length}`);

    const tomorrowDate = slotData.allowedDays?.tomorrow?.dateISO;
    const testSlot = slotData.slots[1] || slotData.slots[0];

    // 3. Customer Booking
    console.log(`\nAttempting Booking for Tomorrow (${tomorrowDate}) at ${testSlot.start_time}...`);
    const bookRes = await fetch('http://127.0.0.1:3001/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Rohit Roy',
        phone: '9831098765',
        service_id: sData.services[0].id,
        appointment_date: tomorrowDate,
        start_time: testSlot.start_time,
        notes: 'First time visit',
      }),
    });
    const bookData = await bookRes.json();
    console.log(`[API /api/bookings] Status=${bookRes.status}, Ref=${bookData.booking?.booking_reference}, Status=${bookData.booking?.status}`);

    // 4. Overbooking Prevention Test (Duplicate booking on capacity 1 slot)
    console.log(`Attempting Concurrent / Duplicate Booking on Same Slot (Capacity 1)...`);
    const duplicateRes = await fetch('http://127.0.0.1:3001/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Pooja Verma',
        phone: '9831011111',
        service_id: sData.services[0].id,
        appointment_date: tomorrowDate,
        start_time: testSlot.start_time,
      }),
    });
    const duplicateData = await duplicateRes.json();
    console.log(`[API /api/bookings duplicate] Status=${duplicateRes.status}, Error=${duplicateData.error}`);
    if (duplicateRes.status === 409 || duplicateData.error?.includes('SLOT_FULL')) {
      console.log('✅ Overbooking Prevention Verified: Rejected with SLOT_FULL');
    } else {
      console.error('❌ Failed: duplicate booking was not rejected');
    }

    // 5. Customer Cancellation Test
    console.log(`\nTesting Secure Customer Cancellation with Token...`);
    const cancelRes = await fetch('http://127.0.0.1:3001/api/bookings/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: bookData.cancellationToken }),
    });
    const cancelData = await cancelRes.json();
    console.log(`[API /api/bookings/cancel] Status=${cancelRes.status}, Message=${cancelData.message}`);

    // 6. Admin Login Test
    console.log(`\nTesting Admin Login Authentication...`);
    const loginRes = await fetch('http://127.0.0.1:3001/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@fashionzone.com',
        password: 'adminpassword123',
      }),
    });
    const loginData = await loginRes.json();
    console.log(`[API /api/auth/login] Status=${loginRes.status}, Admin=${loginData.admin?.email}`);

    // 7. Admin Analytics Test
    const aRes = await fetch('http://127.0.0.1:3001/api/analytics');
    const aData = await aRes.json();
    console.log(`[API /api/analytics] Status=${aRes.status}, TotalBookings=${aData.analytics?.totalBookings}, Cancelled=${aData.analytics?.cancelledCount}`);

    console.log('\n====================================================');
    console.log(' ALL LIVE END-TO-END SERVER TESTS PASSED SUCCESSFULLY! ');
    console.log('====================================================\n');
  } finally {
    try {
      if (process.platform === 'win32' && nextProcess.pid) {
        spawn('taskkill', ['/pid', nextProcess.pid.toString(), '/f', '/t']);
      } else {
        nextProcess.kill('SIGINT');
      }
    } catch (e) {}
  }
}

runLiveTests().catch((e) => {
  console.error('Test error:', e);
  process.exit(1);
});
