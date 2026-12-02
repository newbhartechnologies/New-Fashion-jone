import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { dateSpan, isDate, nextOpenDay, shiftDay } from '../src/lib/closure-dates.ts';
import { verifyOffers } from './test_offers.mjs';

assert.equal(dateSpan('2026-12-03', '2026-12-07').length, 5);
assert.deepEqual(dateSpan('2027-01-02', '2026-12-30'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
assert.equal(isDate('2026-02-29'), false);
assert.equal(nextOpenDay('2026-12-03', new Set(['2026-12-03', '2026-12-05'])), '2026-12-04');
console.log('Calendar checks passed');

const runtime = process.argv[2];
assert.ok(runtime, 'Pass the path to the PGlite or embedded-postgres entry point.');
const native = process.argv.includes('--native');
const driver = await import(pathToFileURL(runtime).href);
let cluster;
let db;
if (native) {
  const files = resolve('.wrangler/closure-verification');
  await mkdir(files, { recursive: true });
  const databaseDir = await mkdtemp(resolve(files, 'pg-'));
  const socket = createServer();
  await new Promise((ready, fail) => socket.listen(0, '127.0.0.1', ready).once('error', fail));
  const { port } = socket.address();
  await new Promise((done, fail) => socket.close(error => error ? fail(error) : done()));
  cluster = new driver.default({
    databaseDir, port, password: crypto.randomUUID(), persistent: true,
    onLog: () => {}, postgresFlags: ['-h', '127.0.0.1', '-c', 'max_connections=120'],
  });
  await cluster.initialise();
  await cluster.start();
  db = cluster.getPgClient('postgres', '127.0.0.1');
  try {
    await db.connect();
  } catch (error) {
    await cluster.stop();
    throw error;
  }
  db.exec = sql => db.query(sql);
  db.close = () => db.end();
} else {
  const { btree_gist } = await import(new URL('./contrib/btree_gist.js', pathToFileURL(runtime)));
  db = new driver.PGlite({ extensions: { btree_gist } });
}
const query = async (sql, params) => (await db.query(sql, params)).rows;
const scalar = async (sql, params) => (await query(sql, params))[0]?.value;
const actor = crypto.randomUUID();

try {
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  const capacityMigration = '20261201000600_prevent_double_bookings.sql';
  for (const file of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
    if (file === capacityMigration) {
      await db.exec(`
        INSERT INTO public.time_slots(slot_date,start_time,end_time,capacity)
        VALUES ((now() AT TIME ZONE 'Asia/Kolkata')::date + 100, '09:00','09:30',1);
        WITH customer AS (
          INSERT INTO public.customers(full_name,phone) VALUES ('Backfill fixture','9999999997') RETURNING id
        ), service AS (SELECT id FROM public.services LIMIT 1)
        INSERT INTO public.bookings(booking_reference,customer_id,service_id,appointment_date,
          start_time,end_time,status,cancellation_token_hash)
        SELECT fixture.reference, customer.id, service.id,
          (now() AT TIME ZONE 'Asia/Kolkata')::date + fixture.day,
          '09:00','09:30','confirmed','test'
        FROM customer, service, (VALUES ('BACKFILL-LIVE', 100), ('BACKFILL-HISTORY', -1)) AS fixture(reference, day);
      `);
    }
    const sql = await readFile(new URL(file, migrations), 'utf8');
    // PGlite supplies gen_random_uuid in core and loads btree_gist as a contrib extension.
    await db.exec(native ? sql : sql.replace(/^CREATE EXTENSION IF NOT EXISTS "(pgcrypto|uuid-ossp)";$/gmi, ''));
    if (file === capacityMigration) {
      assert.deepEqual(await query(`SELECT booking_reference, capacity_unit FROM public.bookings
        WHERE booking_reference LIKE 'BACKFILL-%' ORDER BY booking_reference`), [
        { booking_reference: 'BACKFILL-HISTORY', capacity_unit: null },
        { booking_reference: 'BACKFILL-LIVE', capacity_unit: 1 },
      ]);
    }
  }
  const today = await scalar("SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date)::text AS value");
  const first = shiftDay(today, 1);
  const range = dateSpan(first, shiftDay(first, 4));
  const outside = shiftDay(first, 5);
  const single = shiftDay(first, 10);
  const multiple = [shiftDay(first, 12), shiftDay(first, 14)];
  const service = await scalar('SELECT id AS value FROM public.services LIMIT 1');
  const [previousService] = await query('SELECT name, price, duration_minutes, is_active FROM public.services WHERE id = $1', [service]);
  await query("UPDATE public.services SET catalogue_category = 'Hair Services', catalogue_photo = 'haircut' WHERE id = $1", [service]);
  assert.deepEqual((await query('SELECT name, price, duration_minutes, is_active FROM public.services WHERE id = $1', [service]))[0], previousService);
  await assert.rejects(query("UPDATE public.services SET catalogue_category = 'missing' WHERE id = $1", [service]), { code: '23514' });
  await assert.rejects(query("UPDATE public.services SET catalogue_photo = '../invalid' WHERE id = $1", [service]), { code: '23514' });
  await query('UPDATE public.services SET catalogue_category = NULL, catalogue_photo = NULL WHERE id = $1', [service]);
  console.log('Optional catalogue metadata checks passed');
  const customer = await scalar("INSERT INTO public.customers(full_name, phone) VALUES ('Closure Fixture', '9999999999') RETURNING id AS value");
  async function booking(date, status, time = '10:00') {
    if (status === 'confirmed' && time === '10:00') {
      const closed = await scalar('SELECT EXISTS (SELECT 1 FROM public.store_closures WHERE closure_date = $1 AND is_active) AS value', [date]);
      if (!closed) await query(`INSERT INTO public.time_slots(slot_date,start_time,end_time,capacity)
        VALUES ($1,'10:00','11:00',3) ON CONFLICT (slot_date,start_time) DO NOTHING`, [date]);
    }
    return scalar(`INSERT INTO public.bookings(booking_reference, customer_id, service_id, appointment_date,
      start_time, end_time, status, cancellation_token_hash) VALUES ($1,$2,$3,$4,$5,'11:00',$6,'test') RETURNING id AS value`,
    [crypto.randomUUID().slice(0, 30), customer, service, date, time, status]);
  }
  async function preview(dates) {
    return scalar('SELECT public.preview_store_closure($1::date[]) AS value', [dates]);
  }
  async function save({ id, request = crypto.randomUUID(), action = 'create', version = null,
    dates, mode = 'multiple', token = null, reason = 'Private fixture reason' }) {
    return scalar('SELECT public.save_store_closure($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS value',
      [id, request, actor, action, version, dates, mode, reason, 'Public fixture notice', token]);
  }
  const group = async id => (await scalar('SELECT public.get_store_closure_groups($1) AS value', [id]))[0];

  const active = await booking(first, 'confirmed');
  const completed = await booking(first, 'completed', '11:00');
  const cancelled = await booking(first, 'cancelled', '12:00');
  const unaffected = await booking(outside, 'confirmed');
  await query("UPDATE public.bookings SET paid_at = now(), paid_amount = 250 WHERE id = $1", [completed]);
  await query("INSERT INTO public.blocked_slots(slot_date,start_time,end_time,reason) VALUES ($1,'10:00','11:00','Fixture block')", [first]);

  const original = await preview(range);
  assert.deepEqual([original.total, original.active, original.completed, original.cancelled], [3, 1, 1, 1]);
  assert.equal(original.bookings[0].customer, 'Closure Fixture');
  assert.ok(original.value > 0);
  const second = await booking(range[2], 'confirmed');
  const id = crypto.randomUUID();
  const request = crypto.randomUUID();
  const stale = await save({ id, request, dates: range, mode: 'range', token: original.token });
  assert.equal(stale.preview.active, 2);
  assert.equal(await group(id), undefined);
  const create = { id, request, dates: range, mode: 'range', token: stale.preview.token };
  assert.equal((await save(create)).id, id);
  assert.equal((await save(create)).id, id);
  assert.equal((await group(id)).dates.length, 5);
  const statuses = await query('SELECT id, status FROM public.bookings');
  const status = new Map(statuses.map(row => [row.id, row.status]));
  assert.equal(status.get(active), 'cancelled');
  assert.equal(status.get(second), 'cancelled');
  assert.equal(status.get(completed), 'completed');
  assert.equal(status.get(cancelled), 'cancelled');
  assert.equal(status.get(unaffected), 'confirmed');
  assert.equal(await scalar('SELECT count(*)::int AS value FROM public.store_closure_cancellations'), 2);
  assert.equal(Number(await scalar('SELECT public.get_total_booking_income() AS value')), 250);
  assert.equal(Number(await scalar('SELECT public.get_booking_income($1) AS value', [today])), 250);

  await assert.rejects(booking(first, 'confirmed'), /STORE_CLOSED/);
  await assert.rejects(query("UPDATE public.bookings SET appointment_date = $1 WHERE id = $2", [first, unaffected]), /STORE_CLOSED/);
  await assert.rejects(query('SELECT public.replace_salon_schedule($1,$2::jsonb)', [
    first, JSON.stringify([{ start_time: '10:00', end_time: '11:00', capacity: 1 }]),
  ]), /STORE_CLOSED/);
  await assert.rejects(query("DELETE FROM public.blocked_slots WHERE slot_date = $1", [first]), /STORE_CLOSED/);
  await assert.rejects(save({ id: crypto.randomUUID(), dates: range, token: original.token }), /CLOSURE_CONFLICT/);
  const publicData = await scalar('SELECT public.get_public_store_closures($1) AS value', [today]);
  assert.deepEqual(publicData[0], { date: first, notice: 'Public fixture notice' });
  for (const role of ['anon', 'authenticated']) {
    await db.exec('SET ROLE ' + role);
    await assert.rejects(preview(range), /permission denied/);
    await assert.rejects(query('SELECT * FROM public.store_closure_groups'), /permission denied/);
    await db.exec('RESET ROLE');
  }

  await save({ id, action: 'reopen', version: (await group(id)).updated_at, dates: [range[2]] });
  await query('SELECT public.assert_salon_date_open($1)', [range[2]]);
  assert.equal(await scalar('SELECT status AS value FROM public.bookings WHERE id = $1', [second]), 'cancelled');
  await assert.rejects(query("UPDATE public.bookings SET status = 'confirmed' WHERE id = $1", [second]), /STORE_CLOSURE_CANCELLED/);
  await save({ id, action: 'reopen', version: (await group(id)).updated_at, dates: [range[0], range[3]] });
  assert.equal(await scalar('SELECT capacity AS value FROM public.time_slots WHERE slot_date = $1', [first]), 3);
  assert.equal(await scalar('SELECT reason AS value FROM public.blocked_slots WHERE slot_date = $1', [first]), 'Fixture block');
  assert.equal(await scalar('SELECT count(*)::int AS value FROM public.break_times'), 1);

  const editedDates = [range[1], outside];
  const version = (await group(id)).updated_at;
  await save({ id, action: 'edit', version, dates: editedDates, token: (await preview([outside])).token, reason: 'Updated fixture' });
  const updated = await group(id);
  assert.equal(updated.reason, 'Updated fixture');
  assert.deepEqual(updated.dates.filter(day => day.is_active).map(day => day.closure_date), editedDates);
  assert.equal(await scalar('SELECT status AS value FROM public.bookings WHERE id = $1', [unaffected]), 'cancelled');
  await assert.rejects(save({ id, action: 'reopen', version, dates: editedDates }), /CLOSURE_CONFLICT/);
  for (const [mode, dates] of [['single', [single]], ['multiple', multiple]]) {
    const groupId = crypto.randomUUID();
    await save({ id: groupId, dates, mode, token: (await preview(dates)).token });
    assert.deepEqual((await group(groupId)).dates.map(day => day.closure_date), dates);
  }
  assert.equal(await scalar('SELECT count(*)::int AS value FROM public.store_closure_changes WHERE closure_group_id = $1', [id]), 4);
  const rollbackDate = shiftDay(first, 18);
  const rollbackBooking = await booking(rollbackDate, 'confirmed');
  const rollbackGroup = crypto.randomUUID();
  await db.exec(`
    CREATE FUNCTION public.reject_test_closure_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Fixture audit write failed'; END;
    $$;
    CREATE TRIGGER reject_test_closure_audit BEFORE INSERT ON public.store_closure_changes
      FOR EACH ROW EXECUTE FUNCTION public.reject_test_closure_audit();
  `);
  await assert.rejects(save({ id: rollbackGroup, dates: [rollbackDate], token: (await preview([rollbackDate])).token }), /Fixture audit write failed/);
  assert.equal(await group(rollbackGroup), undefined);
  assert.equal(await scalar('SELECT status AS value FROM public.bookings WHERE id = $1', [rollbackBooking]), 'confirmed');
  await db.exec('DROP TRIGGER reject_test_closure_audit ON public.store_closure_changes;');
  console.log('Isolated PostgreSQL migration, permissions, preview, cancellation, reopening, audit and income checks passed');

  const capacityConflict = error => error?.code === '23P01' || /^SLOT_FULL:/.test(error?.message ?? '');
  await query("UPDATE public.services SET duration_minutes = 60 WHERE id = $1", [service]);
  await query(`INSERT INTO public.time_slots(slot_date,start_time,end_time,capacity)
    VALUES ($1,'16:00','16:30',1), ($1,'16:30','17:00',1), ($1,'17:00','17:30',1),
      ($1,'18:00','18:30',3), ($1,'18:30','19:00',3), ($1,'19:00','19:30',3)`, [first]);
  let sequence = 0;
  const reserveCapacity = (client, start, phone = String(8000000000 + ++sequence)) => client.query(
    'SELECT public.book_appointment_atomic($1,$2,$3::uuid[],$4,$5,$6,$7,$8) AS value',
    ['Capacity fixture', phone, [service], first, start, crypto.randomUUID().slice(0, 30), 'test', null]
  ).then(result => result.rows[0].value);
  const long = await reserveCapacity(db, '16:00');
  assert.equal(long.end_time, '17:00:00');
  await assert.rejects(reserveCapacity(db, '16:30'), capacityConflict);
  assert.deepEqual((await query('SELECT public.get_full_salon_slots($1, 60)::text AS start', [first]))
    .map(row => row.start).filter(time => time.startsWith('16:')).sort(), ['16:00:00', '16:30:00']);
  assert.ok(await reserveCapacity(db, '17:00'));
  await query("UPDATE public.bookings SET status = 'cancelled' WHERE id = $1", [long.booking_id]);
  const replacement = await reserveCapacity(db, '16:00');
  await assert.rejects(query("UPDATE public.bookings SET status = 'confirmed' WHERE id = $1", [long.booking_id]), capacityConflict);
  await query('SELECT public.archive_booking($1)', [replacement.booking_id]);
  await query("UPDATE public.bookings SET status = 'confirmed' WHERE id = $1", [long.booking_id]);
  assert.equal(await scalar('SELECT capacity_unit AS value FROM public.bookings WHERE id = $1', [long.booking_id]), 1);
  await db.exec('ALTER TABLE public.bookings DISABLE TRIGGER reserve_salon_booking_capacity');
  try {
    await assert.rejects(query(`INSERT INTO public.bookings(booking_reference, customer_id, service_id,
      appointment_date, start_time, end_time, status, cancellation_token_hash, capacity_unit)
      VALUES ('CONSTRAINT-TEST',$1,$2,$3,'16:30','17:15','confirmed','test',1)`, [customer, service, first]),
    { code: '23P01', constraint: 'bookings_capacity_no_overlap' });
  } finally {
    await db.exec('ALTER TABLE public.bookings ENABLE TRIGGER reserve_salon_booking_capacity');
  }
  for (const role of ['anon', 'authenticated']) {
    await db.exec('SET ROLE ' + role);
    await assert.rejects(query('SELECT public.get_full_salon_slots($1, 60)', [first]), { code: '42501' });
    await db.exec('RESET ROLE');
  }
  console.log('Duration, boundary, exclusion constraint, permissions, cancellation and reconfirmation checks passed');

  await verifyOffers(db, cluster && (async () => {
    const client = cluster.getPgClient('postgres', '127.0.0.1');
    await client.connect();
    await client.query('SET ROLE service_role');
    return client;
  }));

  if (cluster) {
    for (const [count, capacity] of [[2, 1], [10, 3], [50, 3], [100, 3]]) {
      const clients = Array.from({ length: count }, () => cluster.getPgClient('postgres', '127.0.0.1'));
      const starts = capacity === 1 ? ['16:00', '16:30'] : ['18:00', '18:30'];
      await query("UPDATE public.bookings SET status = 'cancelled' WHERE appointment_date = $1 AND start_time >= '16:00'", [first]);
      try {
        await Promise.all(clients.map(async client => {
          await client.connect();
          await client.query('SET ROLE service_role');
        }));
        const outcomes = await Promise.allSettled(clients.map((client, index) =>
          reserveCapacity(client, starts[index % starts.length])));
        const confirmed = outcomes.filter(result => result.status === 'fulfilled');
        const rejected = outcomes.filter(result => result.status === 'rejected');
        assert.equal(confirmed.length, capacity, rejected.map(result => result.reason.message).slice(0, 5).join('\n'));
        assert.ok(rejected.every(result => capacityConflict(result.reason)));
        const persisted = await query(`SELECT b.capacity_unit FROM public.bookings b
          JOIN public.slot_bookings sb ON sb.booking_id = b.id
          WHERE b.appointment_date = $1 AND b.status = 'confirmed' AND b.start_time = ANY($2::time[])`, [first, starts]);
        assert.equal(persisted.length, capacity);
        assert.equal(new Set(persisted.map(row => row.capacity_unit)).size, capacity);
        console.log(`${count} concurrent booking requests: ${confirmed.length} confirmed, ${rejected.length} capacity conflicts`);
      } finally {
        await Promise.all(clients.map(client => client.end()));
      }
    }
    await query("UPDATE public.bookings SET status = 'cancelled' WHERE appointment_date = $1 AND start_time >= '16:00'", [first]);
    const other = cluster.getPgClient('postgres', '127.0.0.1');
    await other.connect();
    const raceDate = first;
    const reserve = client => client.query(
      'SELECT public.book_appointment_atomic($1,$2,$3::uuid[],$4,$5,$6,$7,$8) AS value',
      ['Race fixture', '9999999998', [service], raceDate, '11:00', crypto.randomUUID().slice(0, 30), 'test', null],
    );
    async function waitForDateLock() {
      for (let attempt = 0; attempt < 100; attempt++) {
        if (await scalar("SELECT EXISTS (SELECT 1 FROM pg_locks WHERE pid = $1 AND locktype = 'advisory' AND NOT granted) AS value", [other.processID])) return;
        await delay(25);
      }
      assert.fail('Expected the other session to wait on the date lock.');
    }
    try {
      await query("INSERT INTO public.time_slots(slot_date,start_time,end_time,capacity) VALUES ($1,'11:00','12:00',3)", [raceDate]);
      const raceId = crypto.randomUUID();
      const raceRequest = crypto.randomUUID();
      const token = (await preview([raceDate])).token;
      await db.exec('BEGIN');
      await reserve(db);
      const pendingClosure = other.query('SELECT public.save_store_closure($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS value',
        [raceId, raceRequest, actor, 'create', null, [raceDate], 'single', 'Race fixture', null, token]);
      const closureOutcome = pendingClosure.then(result => result.rows[0].value, error => error);
      await waitForDateLock();
      await db.exec('COMMIT');
      const result = await closureOutcome;
      assert.equal(result.preview.active, 1);
      assert.equal(await group(raceId), undefined);
      await db.exec('BEGIN');
      await save({ id: raceId, request: raceRequest, dates: [raceDate], mode: 'single', token: result.preview.token });
      const bookingOutcome = reserve(other).then(() => null, error => error);
      await waitForDateLock();
      await db.exec('COMMIT');
      assert.match((await bookingOutcome)?.message, /STORE_CLOSED/);
      assert.equal((await group(raceId)).dates[0].cancelled_count, 1);
      await db.end();
      db = cluster.getPgClient('postgres', '127.0.0.1');
      await db.connect();
      db.close = () => db.end();
      assert.equal((await group(raceId)).dates[0].is_active, true);
      console.log('Two-session concurrency and persistence checks passed');
    } finally {
      // Roll back before closing the waiter, even when a check fails.
      await db.query('ROLLBACK');
      await other.end();
    }
  }
} finally {
  await db.close();
  if (cluster) await cluster.stop();
}
