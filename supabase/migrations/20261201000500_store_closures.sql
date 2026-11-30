BEGIN;

CREATE TABLE public.store_closure_groups (
    id uuid PRIMARY KEY,
    selection_type text NOT NULL CHECK (selection_type IN ('single', 'multiple', 'range')),
    reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 160),
    customer_notice text CHECK (length(customer_notice) <= 1000),
    created_by uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.store_closures (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    closure_group_id uuid NOT NULL REFERENCES public.store_closure_groups(id),
    closure_date date NOT NULL,
    affected_count integer NOT NULL DEFAULT 0 CHECK (affected_count >= 0),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    reopened_at timestamptz,
    reopened_by uuid,
    CHECK ((is_active AND reopened_at IS NULL AND reopened_by IS NULL)
        OR (NOT is_active AND reopened_at IS NOT NULL AND reopened_by IS NOT NULL))
);
CREATE UNIQUE INDEX store_closures_active_date ON public.store_closures(closure_date) WHERE is_active;
CREATE INDEX store_closures_group ON public.store_closures(closure_group_id, closure_date);

CREATE TABLE public.store_closure_cancellations (
    booking_id uuid PRIMARY KEY,
    closure_id uuid NOT NULL REFERENCES public.store_closures(id),
    cancellation_reason text NOT NULL,
    cancelled_at timestamptz NOT NULL DEFAULT now(),
    cancelled_by uuid NOT NULL
);
CREATE INDEX store_closure_cancellations_closure ON public.store_closure_cancellations(closure_id);
-- Keep the booking identifier in the audit even if the existing customer erasure
-- workflow later deletes the booking. The audit stores no customer details.

CREATE TABLE public.store_closure_changes (
    request_id uuid PRIMARY KEY,
    closure_group_id uuid NOT NULL REFERENCES public.store_closure_groups(id),
    action text NOT NULL CHECK (action IN ('create', 'edit', 'reopen')),
    actor uuid NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now(),
    snapshot jsonb NOT NULL
);
CREATE INDEX store_closure_changes_group ON public.store_closure_changes(closure_group_id, changed_at);

ALTER TABLE public.store_closure_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_closure_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_closure_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_closure_groups, public.store_closures,
    public.store_closure_cancellations, public.store_closure_changes FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.store_closure_groups, public.store_closures TO service_role;
GRANT SELECT, INSERT ON public.store_closure_cancellations, public.store_closure_changes TO service_role;

CREATE FUNCTION public.assert_salon_date_open(p_date date) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(81720, p_date - DATE '2000-01-01');
    IF EXISTS (SELECT 1 FROM public.store_closures WHERE closure_date = p_date AND is_active) THEN
        RAISE EXCEPTION 'STORE_CLOSED: The salon is closed on the selected date. Please choose another available date.';
    END IF;
END;
$$;

CREATE FUNCTION public.guard_salon_booking_date() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF NEW.status = 'confirmed' THEN
        IF TG_OP = 'INSERT' THEN
            PERFORM public.assert_salon_date_open(NEW.appointment_date);
        ELSIF (NEW.appointment_date, NEW.start_time, NEW.status)
            IS DISTINCT FROM (OLD.appointment_date, OLD.start_time, OLD.status) THEN
            PERFORM public.assert_salon_date_open(NEW.appointment_date);
            IF EXISTS (SELECT 1 FROM public.store_closure_cancellations WHERE booking_id = NEW.id) THEN
                RAISE EXCEPTION 'STORE_CLOSURE_CANCELLED: This appointment was cancelled by a store closure. Create a new booking.';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER booking_closure_guard BEFORE INSERT OR UPDATE OF appointment_date, start_time, status
    ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.guard_salon_booking_date();

CREATE FUNCTION public.guard_salon_slot_date() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        PERFORM public.assert_salon_date_open(OLD.slot_date);
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    PERFORM public.assert_salon_date_open(NEW.slot_date);
    RETURN NEW;
END;
$$;
CREATE TRIGGER guard_salon_slot_date BEFORE INSERT OR UPDATE OR DELETE
    ON public.time_slots FOR EACH ROW EXECUTE FUNCTION public.guard_salon_slot_date();
CREATE TRIGGER guard_salon_block_date BEFORE INSERT OR UPDATE OR DELETE
    ON public.blocked_slots FOR EACH ROW EXECUTE FUNCTION public.guard_salon_slot_date();

CREATE FUNCTION public.preview_store_closure(p_dates date[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    WITH appointments AS (
        SELECT b.id, b.appointment_date AS date, b.start_time AS time, b.status,
            c.full_name AS customer,
            COALESCE((SELECT string_agg(s->>'name', ', ' ORDER BY ord)
                      FROM jsonb_array_elements(b.selected_services) WITH ORDINALITY AS items(s, ord)), svc.name) AS service,
            COALESCE(b.paid_amount, (SELECT sum((s->>'price')::numeric)
                     FROM jsonb_array_elements(b.selected_services) AS s), svc.price, 0) AS amount
        FROM public.bookings b JOIN public.customers c ON c.id = b.customer_id
        LEFT JOIN public.services svc ON svc.id = b.service_id
        WHERE b.appointment_date = ANY(p_dates)
    ), summary AS (
        SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY date, time, id), '[]'::jsonb) AS bookings,
            count(*) AS total, count(*) FILTER (WHERE status = 'confirmed') AS active,
            count(*) FILTER (WHERE status = 'completed') AS completed,
            count(*) FILTER (WHERE status = 'cancelled') AS cancelled,
            coalesce(sum(amount) FILTER (WHERE status = 'confirmed'), 0) AS value
        FROM appointments a
    )
    SELECT to_jsonb(summary) || jsonb_build_object('token', md5(jsonb_build_array(p_dates, bookings)::text)) FROM summary;
$$;

CREATE FUNCTION public.save_store_closure(
    p_id uuid, p_request uuid, p_actor uuid, p_action text, p_version timestamptz,
    p_dates date[], p_selection text, p_reason text, p_notice text, p_preview text
) RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
    v_group public.store_closure_groups%ROWTYPE;
    v_date date;
    v_current date[];
    v_added date[];
    v_removed date[];
    v_impact jsonb;
    v_previous uuid;
BEGIN
    IF p_id IS NULL OR p_request IS NULL OR p_actor IS NULL OR
        p_action IS NULL OR p_action NOT IN ('create', 'edit', 'reopen') OR
        p_dates IS NULL OR cardinality(p_dates) > 366 OR array_position(p_dates, NULL) IS NOT NULL OR
        EXISTS (SELECT 1 FROM unnest(p_dates) d WHERE d < v_today OR d > v_today + 3660) THEN
        RAISE EXCEPTION 'INVALID_CLOSURE: Select valid dates within the scheduling window.';
    END IF;
    SELECT ARRAY(SELECT DISTINCT d FROM unnest(p_dates) d ORDER BY d) INTO p_dates;
    IF p_action <> 'reopen' AND (
        p_selection IS NULL OR p_selection NOT IN ('single', 'multiple', 'range') OR
        length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 1 AND 160 OR length(p_notice) > 1000 OR
        cardinality(p_dates) = 0 OR (p_action = 'create' AND p_selection = 'single' AND cardinality(p_dates) <> 1) OR
        (p_action = 'create' AND p_selection = 'range' AND p_dates[cardinality(p_dates)] - p_dates[1] + 1 <> cardinality(p_dates))
    ) THEN
        RAISE EXCEPTION 'INVALID_CLOSURE: Select dates and enter a closing reason.';
    END IF;

    PERFORM pg_advisory_xact_lock(81722, hashtext(p_id::text));
    SELECT closure_group_id INTO v_previous FROM public.store_closure_changes WHERE request_id = p_request;
    IF FOUND THEN
        IF v_previous <> p_id THEN RAISE EXCEPTION 'CLOSURE_CONFLICT: Request already used.'; END IF;
        RETURN jsonb_build_object('id', p_id);
    END IF;
    SELECT * INTO v_group FROM public.store_closure_groups WHERE id = p_id;
    IF p_action = 'create' AND FOUND THEN
        RAISE EXCEPTION 'CLOSURE_CONFLICT: Closure already exists.';
    ELSIF p_action <> 'create' AND (v_group.id IS NULL OR v_group.updated_at IS DISTINCT FROM p_version) THEN
        RAISE EXCEPTION 'CLOSURE_CONFLICT: The closure changed. Refresh and try again.';
    END IF;
    v_current := ARRAY(SELECT closure_date FROM public.store_closures
        WHERE closure_group_id = p_id AND is_active AND closure_date >= v_today ORDER BY closure_date);
    IF p_action = 'reopen' AND (cardinality(p_dates) = 0 OR NOT p_dates <@ v_current) THEN
        RAISE EXCEPTION 'INVALID_CLOSURE: Select dates currently closed by this closure.';
    END IF;
    v_added := ARRAY(SELECT unnest(p_dates) EXCEPT SELECT unnest(v_current) ORDER BY 1);
    v_removed := CASE WHEN p_action = 'reopen' THEN p_dates
        ELSE ARRAY(SELECT unnest(v_current) EXCEPT SELECT unnest(p_dates) ORDER BY 1) END;
    FOREACH v_date IN ARRAY ARRAY(SELECT DISTINCT d FROM unnest(v_added || v_removed) d ORDER BY d)
    LOOP
        PERFORM pg_advisory_xact_lock(81720, v_date - DATE '2000-01-01');
    END LOOP;
    IF EXISTS (SELECT 1 FROM public.store_closures WHERE is_active AND closure_date = ANY(v_added)) THEN
        RAISE EXCEPTION 'CLOSURE_CONFLICT: One or more dates are already closed.';
    END IF;

    IF p_action <> 'reopen' THEN
        -- Stabilize existing rows against completing or cancelling during confirmation.
        PERFORM 1 FROM public.bookings WHERE appointment_date = ANY(v_added) ORDER BY id FOR UPDATE;
        v_impact := public.preview_store_closure(v_added);
        IF p_preview IS DISTINCT FROM v_impact->>'token' THEN
            RETURN jsonb_build_object('preview', v_impact);
        END IF;
    END IF;

    IF p_action = 'create' THEN
        INSERT INTO public.store_closure_groups(id, selection_type, reason, customer_notice, created_by)
        VALUES(p_id, p_selection, btrim(p_reason), nullif(btrim(p_notice), ''), p_actor);
    ELSIF p_action = 'edit' THEN
        UPDATE public.store_closure_groups SET selection_type = p_selection, reason = btrim(p_reason),
            customer_notice = nullif(btrim(p_notice), ''), updated_at = clock_timestamp() WHERE id = p_id;
    ELSE
        UPDATE public.store_closure_groups SET updated_at = clock_timestamp() WHERE id = p_id;
    END IF;

    UPDATE public.store_closures SET is_active = false, reopened_at = now(), reopened_by = p_actor
    WHERE closure_group_id = p_id AND is_active AND closure_date = ANY(v_removed);
    INSERT INTO public.store_closures(closure_group_id, closure_date, affected_count)
    SELECT p_id, d, (SELECT count(*) FROM public.bookings WHERE appointment_date = d) FROM unnest(v_added) d;

    WITH cancelled AS (
        UPDATE public.bookings SET status = 'cancelled', updated_at = now()
        WHERE appointment_date = ANY(v_added) AND status = 'confirmed'
        RETURNING id, appointment_date
    )
    INSERT INTO public.store_closure_cancellations(booking_id, closure_id, cancellation_reason, cancelled_by)
    SELECT b.id, d.id, 'Store Closed – ' || btrim(p_reason), p_actor
    FROM cancelled b JOIN public.store_closures d ON d.closure_group_id = p_id
        AND d.closure_date = b.appointment_date AND d.is_active;

    INSERT INTO public.store_closure_changes(request_id, closure_group_id, action, actor, snapshot)
    SELECT p_request, p_id, p_action, p_actor, jsonb_build_object(
        'reason', reason, 'customer_notice', customer_notice, 'selection_type', selection_type,
        'added', v_added, 'reopened', v_removed, 'previous_dates', v_current)
    FROM public.store_closure_groups WHERE id = p_id;
    RETURN jsonb_build_object('id', p_id);
END;
$$;

CREATE FUNCTION public.get_store_closure_groups(p_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('dates', (
        SELECT jsonb_agg(to_jsonb(d) || jsonb_build_object('cancelled_count', (
            SELECT count(*) FROM public.store_closure_cancellations c WHERE c.closure_id = d.id
        )) ORDER BY d.closure_date, d.created_at)
        FROM public.store_closures d WHERE d.closure_group_id = g.id
    )) ORDER BY g.created_at DESC), '[]'::jsonb)
    FROM public.store_closure_groups g WHERE p_id IS NULL OR g.id = p_id;
$$;

CREATE FUNCTION public.get_public_store_closures(p_from date) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object('date', d.closure_date, 'notice', g.customer_notice)
        ORDER BY d.closure_date), '[]'::jsonb)
    FROM public.store_closures d JOIN public.store_closure_groups g ON g.id = d.closure_group_id
    WHERE d.is_active AND d.closure_date >= p_from;
$$;

CREATE FUNCTION public.get_total_booking_income() RETURNS numeric
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT coalesce(sum(paid_amount), 0) FROM public.bookings WHERE status = 'completed';
$$;

REVOKE EXECUTE ON FUNCTION public.assert_salon_date_open(date), public.guard_salon_booking_date(),
    public.guard_salon_slot_date(), public.preview_store_closure(date[]),
    public.save_store_closure(uuid, uuid, uuid, text, timestamptz, date[], text, text, text, text),
    public.get_store_closure_groups(uuid), public.get_public_store_closures(date),
    public.get_total_booking_income() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_salon_date_open(date), public.guard_salon_booking_date(),
    public.guard_salon_slot_date(), public.preview_store_closure(date[]),
    public.save_store_closure(uuid, uuid, uuid, text, timestamptz, date[], text, text, text, text),
    public.get_store_closure_groups(uuid), public.get_public_store_closures(date),
    public.get_total_booking_income() TO service_role;

COMMIT;
