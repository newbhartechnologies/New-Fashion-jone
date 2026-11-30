BEGIN;

ALTER TABLE public.bookings ADD COLUMN selected_services jsonb;

CREATE FUNCTION public.book_appointment_atomic(
    p_full_name TEXT,
    p_phone TEXT,
    p_service_ids UUID[],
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
    v_services JSONB;
    v_is_blocked BOOLEAN;
    v_is_break BOOLEAN;
    v_duration BIGINT;
    v_closing_time TIME;
    v_computed_end TIME;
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

    -- 3. Validate the selection and calculate the appointment duration.
    SELECT jsonb_agg(to_jsonb(s) ORDER BY array_position(p_service_ids, s.id)),
           sum(s.duration_minutes)
    INTO v_services, v_duration
    FROM public.services s
    WHERE s.id = ANY(p_service_ids) AND s.is_active;

    IF v_services IS NULL OR jsonb_array_length(v_services) <> cardinality(p_service_ids) THEN
        RAISE EXCEPTION 'INVALID_SERVICE: Select available salon services without duplicates.';
    END IF;

    IF extract(epoch FROM p_start_time) + v_duration * 60 >= 86400 THEN
        RAISE EXCEPTION 'INVALID_SLOT: The services must finish on the appointment date.';
    END IF;

    v_computed_end := p_start_time + make_interval(mins => v_duration::integer);
    IF cardinality(p_service_ids) > 1 THEN
        SELECT closing_time INTO v_closing_time
        FROM public.availability_settings ORDER BY id LIMIT 1;

        IF v_computed_end > v_closing_time THEN
            RAISE EXCEPTION 'INVALID_SLOT: The selected services would run past closing time.';
        END IF;
    ELSE
        v_services := NULL;
    END IF;

    -- 4. Check if slot is explicitly blocked
    SELECT EXISTS (
        SELECT 1 FROM public.blocked_slots
        WHERE slot_date = p_appointment_date
        AND (
            start_time = p_start_time OR
            (v_services IS NOT NULL AND p_start_time < end_time AND v_computed_end > start_time)
        )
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
        selected_services,
        appointment_date,
        start_time,
        end_time,
        status,
        cancellation_token_hash,
        notes
    ) VALUES (
        p_booking_ref,
        v_customer_id,
        p_service_ids[1],
        v_services,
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
        'selected_services', v_services,
        'appointment_date', p_appointment_date,
        'start_time', p_start_time,
        'end_time', v_computed_end,
        'status', 'confirmed'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.book_appointment_atomic(text, text, uuid[], date, time, text, text, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_appointment_atomic(text, text, uuid[], date, time, text, text, text)
    TO service_role;

COMMIT;
