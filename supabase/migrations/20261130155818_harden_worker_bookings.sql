BEGIN;

-- Application routes use the server-only service role after authorization.
DROP POLICY IF EXISTS "Read booking by reference" ON public.bookings;
DROP POLICY IF EXISTS "Admin full access services" ON public.services;
DROP POLICY IF EXISTS "Admin full access time_slots" ON public.time_slots;
DROP POLICY IF EXISTS "Admin full access blocked_slots" ON public.blocked_slots;
DROP POLICY IF EXISTS "Admin full access break_times" ON public.break_times;
DROP POLICY IF EXISTS "Admin full access settings" ON public.availability_settings;
DROP POLICY IF EXISTS "Admin full access customers" ON public.customers;
DROP POLICY IF EXISTS "Admin full access bookings" ON public.bookings;
DROP POLICY IF EXISTS "Admin full access slot_bookings" ON public.slot_bookings;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers, public.services,
    public.bookings, public.time_slots, public.slot_bookings, public.blocked_slots,
    public.break_times, public.availability_settings TO service_role;

-- Retire the original public RPC signature.
DROP FUNCTION public.book_appointment_atomic(text, text, uuid, date, time, time, text, text);

CREATE OR REPLACE FUNCTION public.book_appointment_atomic(
    p_full_name TEXT,
    p_phone TEXT,
    p_service_id UUID,
    p_appointment_date DATE,
    p_start_time TIME,
    p_booking_ref TEXT,
    p_token_hash TEXT,
    p_notes TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_today_ist DATE;
    v_tomorrow_ist DATE;
    v_now_time_ist TIME;
    v_slot_id UUID;
    v_slot_capacity INTEGER;
    v_active_bookings_count INTEGER;
    v_customer_id UUID;
    v_booking_id UUID;
    v_service_exists BOOLEAN;
    v_is_blocked BOOLEAN;
    v_is_break BOOLEAN;
    v_duration INTEGER;
    v_computed_end TIME;
    v_service_name TEXT;
    v_service_price NUMERIC;
BEGIN
    IF p_appointment_date IS NULL OR p_start_time IS NULL THEN
        RAISE EXCEPTION 'INVALID_SLOT: An appointment date and start time are required.';
    END IF;
    PERFORM pg_advisory_xact_lock(81720, p_appointment_date - DATE '2000-01-01');
    -- 1. Determine current IST date and time
    v_today_ist := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
    v_tomorrow_ist := v_today_ist + INTERVAL '1 day';
    v_now_time_ist := (now() AT TIME ZONE 'Asia/Kolkata')::TIME;

    -- 2. Strict 2-Day Validation
    IF p_appointment_date < v_today_ist OR p_appointment_date > v_tomorrow_ist THEN
        RAISE EXCEPTION 'BOOKING_DATE_OUT_OF_RANGE: Bookings are strictly restricted to Today and Tomorrow.';
    END IF;

    -- If booking for today, past time slots are forbidden
    IF p_appointment_date = v_today_ist AND p_start_time <= v_now_time_ist THEN
        RAISE EXCEPTION 'PAST_TIME_SLOT: Selected time slot has already passed for today.';
    END IF;

    -- 3. Verify active service
    SELECT is_active, name, price, duration_minutes INTO v_service_exists, v_service_name, v_service_price, v_duration
    FROM public.services
    WHERE id = p_service_id;

    IF v_service_exists IS NULL OR v_service_exists = false THEN
        RAISE EXCEPTION 'INVALID_SERVICE: Selected service is unavailable or inactive.';
    END IF;

    v_computed_end := p_start_time + make_interval(mins => v_duration);
    IF v_computed_end <= p_start_time THEN
        RAISE EXCEPTION 'INVALID_SLOT: The service must finish on the appointment date.';
    END IF;

    -- 4. Check if slot is explicitly blocked
    SELECT EXISTS (
        SELECT 1 FROM public.blocked_slots
        WHERE slot_date = p_appointment_date
        AND start_time = p_start_time
    ) INTO v_is_blocked;

    IF v_is_blocked THEN
        RAISE EXCEPTION 'SLOT_BLOCKED: This appointment slot is currently blocked by the salon.';
    END IF;

    -- 5. Check if slot overlaps with break times
    SELECT EXISTS (
        SELECT 1 FROM public.break_times
        WHERE is_active = true
        AND (slot_date IS NULL OR slot_date = p_appointment_date)
        AND (p_start_time < end_time AND v_computed_end > start_time)
    ) INTO v_is_break;

    IF v_is_break THEN
        RAISE EXCEPTION 'SLOT_IN_BREAK: This time slot falls within salon break hours.';
    END IF;

    SELECT id, capacity INTO v_slot_id, v_slot_capacity
    FROM public.time_slots
    WHERE slot_date = p_appointment_date AND start_time = p_start_time AND is_active
    FOR UPDATE;

    IF v_slot_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_SLOT: Select an active appointment slot.';
    END IF;

    -- 7. Count active bookings for this slot
    SELECT COUNT(*) INTO v_active_bookings_count
    FROM public.bookings b
    WHERE b.appointment_date = p_appointment_date AND b.start_time = p_start_time
    AND b.status IN ('confirmed');

    IF v_active_bookings_count >= v_slot_capacity THEN
        RAISE EXCEPTION 'SLOT_FULL: This slot is fully booked. Please choose another slot.';
    END IF;

    -- 8. Customer record lookup or creation
    PERFORM pg_advisory_xact_lock(81721, hashtext(p_phone));
    SELECT id INTO v_customer_id
    FROM public.customers
    WHERE phone = p_phone
    ORDER BY created_at, id
    LIMIT 1;

    IF EXISTS (
        SELECT 1 FROM public.bookings b
        JOIN public.customers c ON c.id = b.customer_id
        WHERE c.phone = p_phone AND b.appointment_date = p_appointment_date
          AND b.start_time = p_start_time AND b.status = 'confirmed'
    ) THEN
        RAISE EXCEPTION 'DUPLICATE_BOOKING: This phone number already has a booking for the slot.';
    END IF;

    IF v_customer_id IS NULL THEN
        INSERT INTO public.customers (full_name, phone)
        VALUES (p_full_name, p_phone)
        RETURNING id INTO v_customer_id;
    ELSE
        UPDATE public.customers
        SET full_name = p_full_name, updated_at = now()
        WHERE id = v_customer_id;
    END IF;

    -- 9. Insert Booking
    INSERT INTO public.bookings (
        booking_reference,
        customer_id,
        service_id,
        appointment_date,
        start_time,
        end_time,
        status,
        cancellation_token_hash,
        notes
    ) VALUES (
        p_booking_ref,
        v_customer_id,
        p_service_id,
        p_appointment_date,
        p_start_time,
        v_computed_end,
        'confirmed',
        p_token_hash,
        p_notes
    ) RETURNING id INTO v_booking_id;

    -- 10. Link slot booking
    INSERT INTO public.slot_bookings (booking_id, time_slot_id)
    VALUES (v_booking_id, v_slot_id);

    -- 11. Return response JSON
    RETURN jsonb_build_object(
        'success', true,
        'booking_id', v_booking_id,
        'booking_reference', p_booking_ref,
        'customer_id', v_customer_id,
        'customer_name', p_full_name,
        'phone', p_phone,
        'service_name', v_service_name,
        'service_price', v_service_price,
        'appointment_date', p_appointment_date,
        'start_time', p_start_time,
        'end_time', v_computed_end,
        'status', 'confirmed'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.book_appointment_atomic(text, text, uuid, date, time, text, text, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_appointment_atomic(text, text, uuid, date, time, text, text, text)
    TO service_role;

CREATE FUNCTION public.replace_salon_schedule(p_date date, p_slots jsonb, p_only_if_missing boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF jsonb_array_length(p_slots) = 0 THEN
        RAISE EXCEPTION 'Schedule must contain at least one slot';
    END IF;
    PERFORM pg_advisory_xact_lock(81720, p_date - DATE '2000-01-01');
    IF p_only_if_missing AND EXISTS (SELECT 1 FROM public.time_slots WHERE slot_date = p_date) THEN
        RETURN;
    END IF;

    UPDATE public.time_slots s SET is_active = false
    WHERE s.slot_date = p_date
      AND NOT EXISTS (
          SELECT 1 FROM public.bookings b
          WHERE b.appointment_date = s.slot_date AND b.start_time = s.start_time
            AND b.status = 'confirmed'
      );

    INSERT INTO public.time_slots AS s (slot_date, start_time, end_time, capacity, is_active)
    SELECT p_date, x.start_time, x.end_time, x.capacity, true
    FROM jsonb_to_recordset(p_slots) AS x(start_time time, end_time time, capacity integer)
    ON CONFLICT (slot_date, start_time) DO UPDATE
    SET end_time = EXCLUDED.end_time, capacity = EXCLUDED.capacity, is_active = true
    WHERE NOT EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.appointment_date = s.slot_date AND b.start_time = s.start_time
          AND b.status = 'confirmed'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.replace_salon_schedule(date, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_salon_schedule(date, jsonb, boolean) TO service_role;

CREATE FUNCTION public.check_salon_booking_reconfirmation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    IF NEW.status <> 'confirmed' OR OLD.status = 'confirmed' THEN
        RETURN NEW;
    END IF;

    PERFORM pg_advisory_xact_lock(81720, NEW.appointment_date - DATE '2000-01-01');
    IF EXISTS (
        SELECT 1 FROM public.bookings b
        JOIN public.customers c ON c.id = b.customer_id
        WHERE b.appointment_date = NEW.appointment_date AND b.start_time = NEW.start_time
          AND b.id <> NEW.id AND b.status = 'confirmed'
          AND c.phone = (SELECT phone FROM public.customers WHERE id = NEW.customer_id)
    ) THEN
        RAISE EXCEPTION 'DUPLICATE_BOOKING: This phone number already has a booking for the slot.';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.time_slots s
        WHERE s.slot_date = NEW.appointment_date AND s.start_time = NEW.start_time AND s.is_active
          AND s.capacity > (
            SELECT count(*) FROM public.bookings b
            WHERE b.appointment_date = s.slot_date AND b.start_time = s.start_time
              AND b.status = 'confirmed'
          )
    ) THEN
        RAISE EXCEPTION 'SLOT_FULL: No capacity is available to reconfirm this booking.';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER check_salon_booking_reconfirmation
BEFORE UPDATE OF status ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.check_salon_booking_reconfirmation();

COMMIT;
