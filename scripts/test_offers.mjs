import assert from 'node:assert/strict';

// Called by the isolated PostgreSQL regression suite, never against hosted data.
export async function verifyOffers(db, connect) {
  const value = async (sql, params = []) => (await db.query(sql, params)).rows[0]?.value;
  const date = await value("SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date + 1)::text AS value");
  const weekday = await value('SELECT extract(dow FROM $1::date)::integer AS value', [date]);
  const start = '20:00';
  const id = await value(`INSERT INTO public.services (name,price,duration_minutes,is_active)
    VALUES ('Offer fixture',150,15,true) RETURNING id AS value`);
  const other = await value(`INSERT INTO public.services (name,price,duration_minutes,is_active)
    VALUES ('Combo fixture',100,15,true) RETURNING id AS value`);
  const base = {
    title: 'Offer fixture', description: '', details: '', image_url: '', label: '', kind: 'percentage', value: 2000,
    theme: 'standard', weekdays: [], state: 'published', basis: 'appointment', priority: 0, minimum: 0,
    first_only: false, stack: false, display: {},
    starts_at: await value("SELECT (now() - interval '1 day')::text AS value"),
  };
  const save = (fields = {}, ids = [id]) => value('SELECT public.save_salon_offer($1,$2) AS value', [{ ...base, ...fields }, ids]);
  const quote = (ids = [id], phone = '8000002000', coupon = null, time = start) =>
    value('SELECT public.salon_offer_quote($1,$2,$3,$4,$5) AS value', [ids, date, time, phone, coupon]);
  const state = (offer, next) => db.query('UPDATE public.salon_offers SET state=$2 WHERE id=$1', [offer, next]);
  const first = await save({ weekdays: [weekday], hour_start: start, hour_end: '21:00', cap: 2500 });
  assert.equal((await quote()).discount, 2500);
  assert.equal((await quote([id], '8000002000', null, '19:59')).discount, 0);
  await save({ starts_at: await value("SELECT (now() + interval '1 hour')::text AS value"), value: 9000 });
  await save({ ends_at: await value("SELECT (now() - interval '1 hour')::text AS value"), value: 9000 });
  assert.equal((await quote()).discount, 2500);
  const combo = await save({ kind: 'package', value: 16000 }, [id, other]);
  const fixed = await save({ kind: 'fixed', value: 5000, coupon: 'FIXED' }, [other]);
  assert.equal((await quote([id, other])).final, 16000);
  assert.equal((await quote([id])).applied[0].id, first);
  assert.equal((await quote([other], '8000002000', 'WRONG')).discount, 0);
  assert.equal((await quote([other], '8000002000', 'FIXED')).applied[0].id, fixed);
  await assert.rejects(save({ kind: 'fixed', value: 20000 }), /INVALID_OFFER/);
  await assert.rejects(save({ kind: 'package', value: 5000 }), /INVALID_OFFER/);
  await state(combo, 'disabled');
  await save({ id: first, stack: true, minimum: 20000 });
  await save({ id: fixed, kind: 'fixed', value: 5000, stack: true, coupon: 'FIXED' }, [other]);
  const combined = await quote([id, other], '8000002000', 'FIXED');
  assert.equal(combined.discount, 8000);
  assert.equal(combined.applied.length, 2);
  assert.equal((await quote([id])).discount, 0);
  await state(first, 'archived');
  await state(fixed, 'disabled');
  await assert.rejects(save({ id: first }), /Archived offers/);

  const limited = await save({ max_uses: 1, max_per_customer: 1, first_only: true });
  await db.query(`INSERT INTO public.time_slots (slot_date,start_time,end_time,capacity)
    VALUES ($1,'20:00','20:15',4), ($1,'20:15','20:30',4)`, [date]);
  const call = async (client, phone, ref, expected, time = start) => (await client.query(
    'SELECT public.book_salon_with_quote($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS value',
    ['Offer fixture', phone, [id], date, time, ref, 'fixture-token-' + ref, null, null, expected],
  )).rows[0].value;
  const expected = await quote();
  assert.equal(expected.final, 12000);
  const changed = await call(db, '8000002000', 'OFFER-UNREVIEWED', null);
  assert.deepEqual(changed.quote, expected);
  assert.equal(await value("SELECT count(*)::integer AS value FROM public.bookings WHERE booking_reference='OFFER-UNREVIEWED'"), 0);

  let confirmed;
  if (connect) {
    const clients = await Promise.all(Array.from({ length: 6 }, () => connect()));
    try {
      const results = await Promise.all(clients.map((client, index) =>
        call(client, String(8000002000 + index), `OFFER-RACE-${index}`, expected, index % 2 ? '20:15' : start)));
      assert.equal(results.filter(result => result.booking_id).length, 1);
      assert.equal(results.filter(result => result.quote?.discount === 0).length, 5);
      confirmed = results.find(result => result.booking_id);
      console.log('Concurrent offer redemption checks passed');
    } finally { await Promise.all(clients.map(client => client.end())); }
  } else {
    confirmed = await call(db, '8000002000', 'OFFER-PAID', expected);
    assert.equal((await call(db, '8000002001', 'OFFER-LIMIT', expected)).quote.discount, 0);
  }
  assert.equal(await value('SELECT count(*)::integer AS value FROM public.salon_offer_redemptions WHERE offer_id=$1', [limited]), 1);
  assert.equal(confirmed.offer_pricing.final, 12000);
  await assert.rejects(db.query("UPDATE public.bookings SET offer_pricing='{}' WHERE id=$1", [confirmed.booking_id]), /immutable/);
  await state(limited, 'archived');
  await db.query('UPDATE public.services SET price=500 WHERE id=$1', [id]);
  assert.equal(await value("SELECT selected_services->0->>'price' AS value FROM public.bookings WHERE id=$1", [confirmed.booking_id]), '150.00');
  assert.equal(await value("SELECT (offer_pricing->>'final')::integer AS value FROM public.bookings WHERE id=$1", [confirmed.booking_id]), 12000);
  await value('SELECT public.complete_paid_booking($1) AS value', [confirmed.booking_id]);
  const report = await value('SELECT public.salon_offer_report(NULL,NULL,$1) AS value', [limited]);
  assert.equal(report.completed, 1);
  assert.equal(report.revenue, 12000);
  assert.equal(report.discount, 3000);
  assert.equal(report.records.length, 1);
  const firstBooking = await save({ first_only: true, max_per_customer: 1 });
  assert.equal((await quote([id], confirmed.phone)).discount, 0);
  assert.equal((await quote([id], '8000002999')).applied[0].id, firstBooking);
  await db.query("UPDATE public.salon_offer_settings SET options='{\"enabled\":false}'");
  assert.equal((await quote()).discount, 0);
  for (const role of ['anon', 'authenticated']) {
    await db.exec('SET ROLE ' + role);
    await assert.rejects(db.query('SELECT coupon FROM public.salon_offers'), { code: '42501' });
    await assert.rejects(quote(), { code: '42501' });
    await db.exec('RESET ROLE');
  }
  console.log('Offer scheduling, quote review, coupons, stacking, limits, immutable pricing, income and permissions checks passed');
}
