import assert from 'node:assert/strict';

const origin = process.env.SALON_TEST_URL || 'http://127.0.0.1:8787';
const request = (path, options) => fetch(new URL(path, origin), { redirect: 'manual', ...options });
const post = (path, body, headers) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

const homepage = await request('/');
assert.equal(homepage.status, 200);
assert.match(await homepage.text(), /salon/i);
for (const path of [
  '/api/customers', '/api/bookings', '/api/analytics', '/api/services?all=true', '/api/settings',
  '/api/store-closures', '/api/store-closures/history', '/api/store-closures/00000000-0000-0000-0000-000000000000',
]) {
  assert.equal((await request(path, { headers: { Cookie: 'fz_admin_session=invalid' } })).status, 401, path);
}
for (const path of ['/api/store-closures', '/api/store-closures/preview', '/api/store-closures/reopen']) {
  assert.equal((await post(path, {})).status, 401, path);
}
assert.equal((await request('/admin')).status, 307);
assert.equal((await request('/admin/store-closures')).status, 307);
assert.equal((await post('/api/bookings/cancel', { bookingId: 'test' })).status, 401);
assert.equal((await request('/api/bookings/test')).status, 404);
console.log('Homepage and anonymous-access checks passed');

if (process.env.SALON_TEST_STAGING_WRITES === 'true') {
  const { SALON_TEST_ADMIN_EMAIL: email, SALON_TEST_ADMIN_PASSWORD: password, SALON_TEST_PHONE: phone } = process.env;
  assert.ok(email && password && phone, 'Set staging admin credentials and a test phone number');
  const login = await post('/api/auth/login', { email, password });
  assert.equal(login.status, 200);
  const headers = { Cookie: login.headers.get('set-cookie').split(';')[0] };
  for (const path of ['/api/auth/me', '/api/analytics', '/api/bookings', '/api/customers', '/api/services?all=true',
    '/api/breaks', '/api/settings']) {
    assert.equal((await request(path, { headers })).status, 200, path);
  }
  const servicesResponse = await request('/api/services');
  assert.equal(servicesResponse.status, 200);
  const { services } = await servicesResponse.json();
  assert.ok(services?.length >= 2, 'Staging needs at least two active services');

  const datesResponse = await request('/api/slots');
  assert.equal(datesResponse.status, 200);
  const { allowedDays } = await datesResponse.json();
  const date = allowedDays.tomorrow.dateISO;
  const selectedServices = services.slice(0, 2);
  const duration = selectedServices.reduce((total, service) => total + service.duration_minutes, 0);
  const slotsUrl = `/api/slots?date=${date}&duration=${duration}`;
  const slotsResponse = await request(slotsUrl);
  assert.equal(slotsResponse.status, 200);
  const { slots } = await slotsResponse.json();
  const slot = slots.find((item) => item.capacity === 1 && !item.booked_count &&
    !item.is_full_for_duration && !item.is_blocked && !item.is_break);
  assert.ok(slot, 'Staging needs an available slot with capacity one tomorrow');
  const body = { full_name: 'Staging Smoke Test', phone, service_ids: selectedServices.map(({ id }) => id), appointment_date: date, start_time: slot.start_time };
  const results = await Promise.all([post('/api/bookings', body), post('/api/bookings', body)]);
  const tokens = [];
  try {
    for (const result of results) {
      if (result.status !== 201) continue;
      const { booking, cancellationToken } = await result.json();
      tokens.push(cancellationToken);
      assert.equal('customer_id' in booking, false);
      assert.equal('customer' in booking, false);
      const path = '/api/bookings/' + encodeURIComponent(booking.booking_reference);
      assert.equal((await request(path)).status, 404);
      assert.equal((await request(path, { headers: { 'x-booking-token': cancellationToken } })).status, 200);
    }
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
    const conflict = await results.find(result => result.status === 409).json();
    assert.equal(conflict.code, 'SLOT_FULL');
    assert.equal(conflict.error, 'Sorry! This slot has just been booked by another customer. Please select another available time.');
    const { slots: reservedSlots } = await (await request(slotsUrl)).json();
    const reserved = reservedSlots.find((item) => item.start_time === slot.start_time);
    assert.equal(reserved.booked_count, 1);
    assert.equal(reserved.is_full_for_duration, true);
  } finally {
    for (const token of tokens) assert.equal((await post('/api/bookings/cancel', { token })).status, 200);
  }
  const { slots: releasedSlots } = await (await request(slotsUrl)).json();
  const released = releasedSlots.find((item) => item.start_time === slot.start_time);
  assert.equal(released.booked_count, 0);
  assert.equal(released.is_full_for_duration, false);
  assert.equal((await post('/api/auth/logout', {}, headers)).status, 200);
  console.log('Staging admin, booking, capacity and cancellation checks passed');
}
