BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;

-- Serialize cutover with booking writes. Existing booking data is never deleted.
ALTER TABLE public.bookings ADD COLUMN capacity_unit integer;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_capacity_unit_positive
    CHECK (capacity_unit IS NULL OR capacity_unit > 0);
ALTER TABLE public.bookings ADD CONSTRAINT bookings_capacity_no_overlap
    EXCLUDE USING gist (
        capacity_unit WITH =,
        tsrange(appointment_date + start_time, appointment_date + end_time, '[)') WITH &&
    ) WHERE (status = 'confirmed' AND deleted_at IS NULL AND capacity_unit IS NOT NULL);

-- Each starting slot makes units 1 through capacity eligible. Find the first
-- gap in the overlapping units without scanning a potentially large capacity.
CREATE FUNCTION public.free_salon_capacity_unit(
    p_date date, p_start time, p_end time, p_capacity integer, p_ignore uuid
) RETURNS integer
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
    WITH occupied AS (
        SELECT DISTINCT b.capacity_unit AS unit
        FROM public.bookings b
        WHERE b.status = 'confirmed' AND b.deleted_at IS NULL
          AND b.capacity_unit BETWEEN 1 AND p_capacity
          AND b.id IS DISTINCT FROM p_ignore
          AND tsrange(b.appointment_date + b.start_time, b.appointment_date + b.end_time, '[)')
              && tsrange(p_date + p_start, p_date + p_end, '[)')
    ), numbered AS (
        SELECT unit, row_number() OVER (ORDER BY unit) AS expected FROM occupied
    )
    SELECT COALESCE(min(expected) FILTER (WHERE expected <> unit), count(*) + 1)::integer
    FROM numbered
    HAVING COALESCE(min(expected) FILTER (WHERE expected <> unit), count(*) + 1) <= p_capacity;
$$;

-- Preserve historical records as-is. Abort atomically if live appointments
-- cannot fit the configured resources so the operator can reconcile them.
DO $$
DECLARE
    b record;
    v_unit integer;
BEGIN
    FOR b IN
        SELECT a.*, s.capacity
        FROM public.bookings a
        LEFT JOIN public.time_slots s ON s.slot_date = a.appointment_date AND s.start_time = a.start_time
        WHERE a.status = 'confirmed' AND a.deleted_at IS NULL
          AND a.appointment_date + a.end_time > statement_timestamp() AT TIME ZONE 'Asia/Kolkata'
        ORDER BY a.appointment_date, a.start_time, a.end_time DESC, a.id
    LOOP
        IF b.end_time <= b.start_time THEN
            RAISE EXCEPTION 'Existing booking % ends before or at its start time. Review it before retrying.', b.booking_reference;
        END IF;
        v_unit := public.free_salon_capacity_unit(
            b.appointment_date, b.start_time, b.end_time, b.capacity, b.id);
        IF v_unit IS NULL THEN
            RAISE EXCEPTION 'Cannot allocate capacity for existing booking %. Review its schedule and overlapping appointments before retrying.', b.booking_reference;
        END IF;
        UPDATE public.bookings SET capacity_unit = v_unit WHERE id = b.id;
    END LOOP;
END;
$$;

CREATE FUNCTION public.allocate_salon_booking_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
    v_capacity integer;
BEGIN
    IF NEW.status <> 'confirmed' OR NEW.deleted_at IS NOT NULL THEN
        NEW.capacity_unit := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF (NEW.status, NEW.deleted_at, NEW.appointment_date, NEW.start_time, NEW.end_time)
            IS NOT DISTINCT FROM (OLD.status, OLD.deleted_at, OLD.appointment_date, OLD.start_time, OLD.end_time) THEN
            NEW.capacity_unit := OLD.capacity_unit;
            RETURN NEW;
        END IF;
    END IF;

    IF NEW.end_time <= NEW.start_time THEN
        RAISE EXCEPTION 'INVALID_SLOT: The appointment must end after it starts.';
    END IF;

    PERFORM pg_advisory_xact_lock(81720, NEW.appointment_date - DATE '2000-01-01');
    SELECT capacity INTO v_capacity FROM public.time_slots
    WHERE slot_date = NEW.appointment_date AND start_time = NEW.start_time AND is_active;

    NEW.capacity_unit := public.free_salon_capacity_unit(
        NEW.appointment_date, NEW.start_time, NEW.end_time, v_capacity, NEW.id);
    IF NEW.capacity_unit IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = '23P01', MESSAGE = 'SLOT_FULL: Salon capacity is exhausted.',
            CONSTRAINT = 'bookings_capacity_no_overlap';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER reserve_salon_booking_capacity
    BEFORE INSERT OR UPDATE OF status, deleted_at, appointment_date, start_time, end_time, capacity_unit
    ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.allocate_salon_booking_capacity();

CREATE FUNCTION public.get_full_salon_slots(p_date date, p_duration integer)
RETURNS SETOF time LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
    SELECT s.start_time
    FROM public.time_slots s
    WHERE s.slot_date = p_date AND s.is_active AND
        CASE
            WHEN p_duration NOT BETWEEN 1 AND 1439
                OR extract(epoch FROM s.start_time) + p_duration::bigint * 60 >= 86400 THEN true
            ELSE public.free_salon_capacity_unit(p_date, s.start_time,
                s.start_time + make_interval(mins => p_duration), s.capacity, NULL) IS NULL
        END;
$$;

REVOKE ALL ON FUNCTION public.free_salon_capacity_unit(date, time, time, integer, uuid),
    public.allocate_salon_booking_capacity(), public.get_full_salon_slots(date, integer)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.free_salon_capacity_unit(date, time, time, integer, uuid),
    public.get_full_salon_slots(date, integer) TO service_role;

COMMIT;
