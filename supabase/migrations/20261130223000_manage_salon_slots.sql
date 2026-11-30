CREATE FUNCTION public.manage_salon_slot(
    p_date date, p_original_start time, p_start time, p_end time, p_capacity integer
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_slot public.time_slots%ROWTYPE;
    v_confirmed integer;
BEGIN
    PERFORM pg_advisory_xact_lock(81720, p_date - DATE '2000-01-01');
    SELECT * INTO v_slot FROM public.time_slots
    WHERE slot_date = p_date AND start_time = p_original_start AND is_active;
    IF NOT FOUND THEN
        IF p_start IS NULL THEN RETURN NULL; END IF;
        RETURN 'This slot no longer exists.';
    END IF;

    SELECT count(*) INTO v_confirmed FROM public.bookings
    WHERE appointment_date = p_date AND start_time = p_original_start AND status = 'confirmed';
    IF v_confirmed > 0 AND (p_start IS DISTINCT FROM p_original_start OR p_end IS DISTINCT FROM v_slot.end_time) THEN
        RETURN 'Cancel the confirmed bookings before changing the slot time or deleting it.';
    END IF;
    IF p_start IS NOT NULL THEN
        IF p_end IS NULL OR p_end <= p_start OR p_capacity IS NULL OR p_capacity < 1 THEN
            RETURN 'Choose a valid slot time range and capacity.';
        END IF;
        IF p_capacity < v_confirmed THEN
            RETURN 'Capacity cannot be lower than the number of confirmed bookings.';
        END IF;
    END IF;

    IF p_start IS NULL THEN
        UPDATE public.time_slots SET is_active = false WHERE id = v_slot.id;
    ELSIF p_start = p_original_start THEN
        UPDATE public.time_slots SET end_time = p_end, capacity = p_capacity WHERE id = v_slot.id;
    ELSE
        INSERT INTO public.time_slots AS s (slot_date, start_time, end_time, capacity, is_active)
        VALUES (p_date, p_start, p_end, p_capacity, true)
        ON CONFLICT (slot_date, start_time) DO UPDATE
        SET end_time = EXCLUDED.end_time, capacity = EXCLUDED.capacity, is_active = true
        WHERE NOT s.is_active;
        IF NOT FOUND THEN RETURN 'A slot already starts at that time.'; END IF;
        UPDATE public.time_slots SET is_active = false WHERE id = v_slot.id;
    END IF;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_salon_slot(date, time, time, time, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_salon_slot(date, time, time, time, integer) TO service_role;
