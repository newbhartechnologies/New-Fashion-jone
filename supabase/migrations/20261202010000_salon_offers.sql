BEGIN;

CREATE TABLE public.salon_offer_settings (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    options jsonb NOT NULL DEFAULT '{}'
);
INSERT INTO public.salon_offer_settings DEFAULT VALUES;

CREATE TABLE public.salon_offers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    description text NOT NULL DEFAULT '',
    details text NOT NULL DEFAULT '',
    image_url text NOT NULL DEFAULT '',
    label text NOT NULL DEFAULT '',
    theme text NOT NULL DEFAULT 'standard' CHECK (theme IN ('standard','festival','weekday','flash','first')),
    kind text NOT NULL CHECK (kind IN ('percentage','fixed','package','combo_percentage')),
    value integer NOT NULL CHECK (value BETWEEN 1 AND 100000000),
    coupon text CHECK (coupon ~ '^[A-Z0-9_-]{1,32}$'),
    starts_at timestamptz NOT NULL DEFAULT now(),
    ends_at timestamptz,
    basis text NOT NULL DEFAULT 'appointment' CHECK (basis IN ('appointment','booking')),
    weekdays integer[] NOT NULL DEFAULT '{}' CHECK (weekdays <@ ARRAY[0,1,2,3,4,5,6]),
    hour_start time,
    hour_end time,
    state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','disabled','archived')),
    priority integer NOT NULL DEFAULT 0,
    max_uses integer CHECK (max_uses > 0),
    max_per_customer integer CHECK (max_per_customer > 0),
    first_only boolean NOT NULL DEFAULT false,
    minimum integer NOT NULL DEFAULT 0 CHECK (minimum >= 0),
    cap integer CHECK (cap > 0),
    stack boolean NOT NULL DEFAULT false,
    display jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (kind NOT IN ('percentage','combo_percentage') OR value <= 10000),
    CHECK (kind <> 'package' OR cap IS NULL),
    CHECK (ends_at IS NULL OR ends_at > starts_at),
    CHECK ((hour_start IS NULL AND hour_end IS NULL) OR
           (hour_start IS NOT NULL AND hour_end IS NOT NULL AND hour_start < hour_end))
);
CREATE INDEX salon_offers_public_window_idx ON public.salon_offers(ends_at, starts_at)
    WHERE state = 'published';

CREATE TABLE public.salon_offer_services (
    offer_id uuid REFERENCES public.salon_offers(id) ON DELETE CASCADE,
    service_id uuid REFERENCES public.services(id),
    PRIMARY KEY (offer_id, service_id)
);
CREATE INDEX salon_offer_services_service_idx ON public.salon_offer_services(service_id);

ALTER TABLE public.bookings ADD COLUMN offer_pricing jsonb;

CREATE TABLE public.salon_offer_redemptions (
    offer_id uuid REFERENCES public.salon_offers(id),
    booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
    booking_reference text NOT NULL,
    customer_reference text NOT NULL,
    original_amount bigint NOT NULL CHECK (original_amount > 0),
    discount_amount bigint NOT NULL CHECK (discount_amount > 0 AND discount_amount <= original_amount),
    final_amount bigint GENERATED ALWAYS AS (original_amount - discount_amount) STORED,
    redeemed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (offer_id, booking_reference)
);
CREATE INDEX salon_redemptions_customer_idx ON public.salon_offer_redemptions(offer_id, customer_reference);
CREATE INDEX salon_redemptions_booking_idx ON public.salon_offer_redemptions(booking_id);

ALTER TABLE public.salon_offer_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salon_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salon_offer_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salon_offer_redemptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.salon_offer_settings, public.salon_offers, public.salon_offer_services,
    public.salon_offer_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salon_offer_settings, public.salon_offers,
    public.salon_offer_services, public.salon_offer_redemptions TO service_role;

CREATE FUNCTION public.save_salon_offer(p_offer jsonb, p_ids uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    v public.salon_offers;
    v_id uuid;
    v_total bigint;
    v_lowest bigint;
    v_count integer;
BEGIN
    v := jsonb_populate_record(NULL::public.salon_offers, p_offer);
    PERFORM pg_advisory_xact_lock(81723, 1);
    SELECT count(*), sum(round(price * 100)), min(round(price * 100))
    INTO v_count, v_total, v_lowest FROM public.services
    WHERE id = ANY(p_ids) AND is_active AND deleted_at IS NULL;
    IF v_count = 0 OR v_count <> cardinality(p_ids)
       OR (v.kind IN ('package','combo_percentage') AND v_count < 2)
       OR (v.kind = 'package' AND v.value >= v_total)
       OR (v.kind = 'fixed' AND v.value > v_lowest) THEN
        RAISE EXCEPTION 'INVALID_OFFER: Check the selected services and discount amount.';
    END IF;

    INSERT INTO public.salon_offers AS o (id,title,description,details,image_url,label,theme,kind,value,coupon,
        starts_at,ends_at,basis,weekdays,hour_start,hour_end,state,priority,max_uses,max_per_customer,
        first_only,minimum,cap,stack,display)
    VALUES (coalesce(v.id,gen_random_uuid()),v.title,v.description,v.details,v.image_url,v.label,v.theme,v.kind,v.value,
        v.coupon,v.starts_at,v.ends_at,v.basis,v.weekdays,v.hour_start,v.hour_end,v.state,v.priority,v.max_uses,
        v.max_per_customer,v.first_only,v.minimum,v.cap,v.stack,v.display)
    ON CONFLICT (id) DO UPDATE SET
        title=excluded.title,description=excluded.description,details=excluded.details,image_url=excluded.image_url,
        label=excluded.label,theme=excluded.theme,kind=excluded.kind,value=excluded.value,coupon=excluded.coupon,
        starts_at=excluded.starts_at,ends_at=excluded.ends_at,basis=excluded.basis,weekdays=excluded.weekdays,
        hour_start=excluded.hour_start,hour_end=excluded.hour_end,state=excluded.state,priority=excluded.priority,
        max_uses=excluded.max_uses,max_per_customer=excluded.max_per_customer,first_only=excluded.first_only,
        minimum=excluded.minimum,cap=excluded.cap,stack=excluded.stack,display=excluded.display,updated_at=now()
    WHERE o.state <> 'archived'
    RETURNING o.id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'INVALID_OFFER: Archived offers cannot be edited.'; END IF;

    DELETE FROM public.salon_offer_services WHERE offer_id = v_id;
    INSERT INTO public.salon_offer_services SELECT v_id, unnest(p_ids);
    RETURN v_id;
END;
$$;

CREATE FUNCTION public.salon_offer_quote(p_ids uuid[], p_date date, p_time time, p_phone text, p_coupon text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    v_now timestamptz := clock_timestamp();
    v_appointment timestamptz := (p_date + p_time) AT TIME ZONE 'Asia/Kolkata';
    v_original bigint;
    v_discount bigint := 0;
    v_count integer;
    v_coupon_eligible boolean := false;
    v_can_stack boolean := true;
    v_used uuid[] := '{}';
    v_applied jsonb := '[]';
    v_customer text := encode(sha256(convert_to(p_phone, 'UTF8')), 'hex');
    candidate record;
BEGIN
    SELECT count(*), coalesce(sum(round(price * 100)), 0) INTO v_count, v_original
    FROM public.services WHERE id = ANY(p_ids) AND is_active AND deleted_at IS NULL;
    IF v_count = 0 OR v_count <> cardinality(p_ids) THEN
        RAISE EXCEPTION 'INVALID_SERVICE: Selected salon service is unavailable.';
    END IF;

    IF (SELECT options->>'enabled' FROM public.salon_offer_settings WHERE id) IS DISTINCT FROM 'false' THEN
        FOR candidate IN
            WITH eligible AS (
                SELECT o.*, m.ids, m.amount
                FROM public.salon_offers o
                CROSS JOIN LATERAL (
                    SELECT array_agg(s.id ORDER BY s.id) AS ids, sum(round(s.price * 100))::bigint AS amount,
                        count(*) AS required_count, count(*) FILTER (WHERE s.id = ANY(p_ids) AND
                            s.is_active AND s.deleted_at IS NULL) AS selected_count
                    FROM public.salon_offer_services os JOIN public.services s ON s.id = os.service_id
                    WHERE os.offer_id = o.id AND (o.kind IN ('package','combo_percentage') OR s.id = ANY(p_ids))
                ) m
                WHERE o.state = 'published' AND v_now >= o.starts_at
                    AND (o.ends_at IS NULL OR v_now < o.ends_at)
                    AND (o.basis = 'booking' OR (v_appointment >= o.starts_at AND
                        (o.ends_at IS NULL OR v_appointment < o.ends_at)))
                    AND (cardinality(o.weekdays) = 0 OR extract(dow FROM p_date)::integer = ANY(o.weekdays))
                    AND (o.hour_start IS NULL OR p_time >= o.hour_start AND p_time < o.hour_end)
                    AND m.selected_count > 0 AND m.selected_count = m.required_count
                    AND v_original >= o.minimum
                    AND (o.coupon IS NULL OR o.coupon = p_coupon)
                    AND (NOT (o.first_only OR o.theme = 'first') OR p_phone IS NOT NULL AND NOT EXISTS (
                        SELECT 1 FROM public.bookings b JOIN public.customers c ON c.id = b.customer_id
                        WHERE c.phone = p_phone AND b.status IN ('confirmed','completed','no_show')
                    ))
                    AND (o.max_uses IS NULL OR o.max_uses > (
                        SELECT count(*) FROM public.salon_offer_redemptions r WHERE r.offer_id = o.id
                    ))
                    AND (o.max_per_customer IS NULL OR p_phone IS NOT NULL AND o.max_per_customer > (
                        SELECT count(*) FROM public.salon_offer_redemptions r
                        WHERE r.offer_id = o.id AND r.customer_reference = v_customer
                    ))
            ), priced AS (
                SELECT *, least(amount, coalesce(cap, amount), CASE kind
                    WHEN 'package' THEN amount - value
                    WHEN 'fixed' THEN value
                    ELSE round(amount::numeric * value / 10000)::bigint END) AS savings
                FROM eligible
            )
            SELECT * FROM priced WHERE savings > 0
            ORDER BY savings DESC, (coupon IS NOT NULL) DESC, priority DESC, id
        LOOP
            v_coupon_eligible := v_coupon_eligible OR candidate.coupon IS NOT NULL;
            IF candidate.ids && v_used THEN CONTINUE; END IF;
            IF cardinality(v_used) > 0 AND NOT (v_can_stack AND candidate.stack) THEN CONTINUE; END IF;
            v_discount := v_discount + candidate.savings;
            v_used := v_used || candidate.ids;
            v_applied := v_applied || jsonb_build_array(jsonb_build_object(
                'id',candidate.id,'title',candidate.title,'kind',candidate.kind,'value',candidate.value,
                'service_ids',candidate.ids,'original',candidate.amount,'discount',candidate.savings,
                'coupon_applied',candidate.coupon IS NOT NULL,'notify',coalesce(candidate.display->'notify','true'::jsonb)));
            v_can_stack := candidate.stack;
        END LOOP;
    END IF;
    RETURN jsonb_build_object('original',v_original,'discount',v_discount,'final',v_original-v_discount,
        'applied',v_applied,'coupon_eligible',v_coupon_eligible);
END;
$$;

CREATE FUNCTION public.book_salon_with_quote(
    p_full_name text, p_phone text, p_service_ids uuid[], p_appointment_date date, p_start_time time,
    p_booking_ref text, p_token_hash text, p_notes text, p_coupon text, p_expected jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
    v_quote jsonb;
    v_booking jsonb;
    v_services jsonb;
    v_id uuid;
BEGIN
    -- Every offer-aware booking takes this lock before checking redemption counts.
    PERFORM pg_advisory_xact_lock(81723, 1);
    PERFORM 1 FROM public.salon_offer_settings WHERE id FOR SHARE;
    PERFORM 1 FROM public.salon_offers WHERE state = 'published' FOR SHARE;
    PERFORM 1 FROM public.services WHERE id = ANY(p_service_ids) ORDER BY id FOR SHARE;
    v_quote := public.salon_offer_quote(p_service_ids,p_appointment_date,p_start_time,p_phone,p_coupon);
    IF p_expected IS DISTINCT FROM v_quote AND (p_expected IS NOT NULL OR (v_quote->>'discount')::bigint > 0) THEN
        RETURN jsonb_build_object('quote',v_quote);
    END IF;
    IF nullif(p_coupon, '') IS NOT NULL AND (v_quote->>'coupon_eligible')::boolean IS NOT TRUE THEN
        RAISE EXCEPTION 'INVALID_COUPON: This coupon is invalid or unavailable for this booking.';
    END IF;
    v_booking := public.book_appointment_atomic(p_full_name,p_phone,p_service_ids,p_appointment_date,
        p_start_time,p_booking_ref,p_token_hash,p_notes);
    -- After any wait inside the booking engine, check the published window again.
    IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_quote->'applied') a
        JOIN public.salon_offers o ON o.id = (a->>'id')::uuid
        WHERE o.ends_at <= clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'OFFER_EXPIRED: This offer has just expired. Please review the updated booking price.';
    END IF;
    v_id := (v_booking->>'booking_id')::uuid;
    v_services := nullif(v_booking->'selected_services', 'null'::jsonb);
    IF v_services IS NULL THEN
        SELECT jsonb_agg(to_jsonb(s)) INTO v_services FROM public.services s WHERE s.id = p_service_ids[1];
    END IF;
    UPDATE public.bookings SET offer_pricing = v_quote, selected_services = v_services WHERE id = v_id;
    INSERT INTO public.salon_offer_redemptions
        (offer_id,booking_id,booking_reference,customer_reference,original_amount,discount_amount)
    SELECT (a->>'id')::uuid, v_id, p_booking_ref, encode(sha256(convert_to(p_phone,'UTF8')),'hex'),
        (a->>'original')::bigint, (a->>'discount')::bigint FROM jsonb_array_elements(v_quote->'applied') a;
    RETURN v_booking || jsonb_build_object('offer_pricing',v_quote,'selected_services',v_services);
END;
$$;

CREATE FUNCTION public.protect_salon_booking_price() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
    IF OLD.offer_pricing IS NOT NULL AND
       (NEW.offer_pricing, NEW.selected_services) IS DISTINCT FROM (OLD.offer_pricing, OLD.selected_services) THEN
        RAISE EXCEPTION 'Confirmed booking pricing is immutable.';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER protect_salon_booking_price BEFORE UPDATE OF offer_pricing, selected_services
ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.protect_salon_booking_price();

CREATE OR REPLACE FUNCTION public.complete_paid_booking(p_booking_id uuid)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
    UPDATE public.bookings AS b
    SET status = 'completed',
        paid_at = COALESCE(b.paid_at, statement_timestamp()),
        paid_amount = COALESCE(b.paid_amount, (b.offer_pricing->>'final')::numeric / 100, (
            SELECT SUM((service ->> 'price')::numeric)
            FROM jsonb_array_elements(b.selected_services) AS services(service)
        ), s.price),
        updated_at = CASE WHEN b.status = 'completed' AND b.paid_at IS NOT NULL
                          THEN b.updated_at ELSE statement_timestamp() END
    FROM public.services AS s
    WHERE b.id = p_booking_id AND b.service_id = s.id AND b.status IN ('confirmed', 'completed')
    RETURNING b.id;
$$;

CREATE OR REPLACE FUNCTION public.preview_store_closure(p_dates date[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    WITH appointments AS (
        SELECT b.id, b.appointment_date AS date, b.start_time AS time, b.status,
            c.full_name AS customer,
            COALESCE((SELECT string_agg(s->>'name', ', ' ORDER BY ord)
                      FROM jsonb_array_elements(b.selected_services) WITH ORDINALITY AS items(s, ord)), svc.name) AS service,
            COALESCE(b.paid_amount, (b.offer_pricing->>'final')::numeric / 100, (SELECT sum((s->>'price')::numeric)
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

CREATE FUNCTION public.salon_offer_report(p_from date, p_through date, p_offer uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
    WITH filtered AS (
      SELECT r.offer_id, r.booking_reference, r.redeemed_at, r.discount_amount, r.final_amount,
             b.status, b.paid_amount, o.kind, o.title
      FROM public.salon_offer_redemptions r
      JOIN public.salon_offers o ON o.id = r.offer_id
      LEFT JOIN public.bookings b ON b.id = r.booking_id
      WHERE (p_from IS NULL OR r.redeemed_at >= (p_from::timestamp AT TIME ZONE 'Asia/Kolkata'))
        AND (p_through IS NULL OR r.redeemed_at < ((p_through + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'))
    ), per_offer AS (
      SELECT offer_id, title, kind, count(*) AS uses FROM filtered GROUP BY offer_id, title, kind
    )
    SELECT jsonb_build_object(
      'bookings', count(DISTINCT booking_reference),
      'completed', count(DISTINCT booking_reference) FILTER (WHERE status = 'completed'),
      'discount', coalesce(sum(discount_amount) FILTER (WHERE status = 'completed'), 0),
      'revenue', coalesce((SELECT sum(paid_amount) * 100 FROM (
        SELECT DISTINCT booking_reference, paid_amount FROM filtered WHERE status = 'completed'
      ) paid), 0),
      'counts', coalesce((SELECT jsonb_object_agg(offer_id, uses) FROM per_offer), '{}'),
      'top', (SELECT title FROM per_offer ORDER BY uses DESC, offer_id LIMIT 1),
      'combo', (SELECT title FROM per_offer WHERE kind IN ('package','combo_percentage') ORDER BY uses DESC, offer_id LIMIT 1),
      'records', coalesce((SELECT jsonb_agg(record ORDER BY redeemed_at DESC) FROM (
        SELECT booking_reference, redeemed_at, status, discount_amount FROM filtered
        WHERE offer_id = p_offer ORDER BY redeemed_at DESC LIMIT 250
      ) record), '[]')
    ) FROM filtered;
$$;

REVOKE ALL ON FUNCTION public.save_salon_offer(jsonb,uuid[]), public.salon_offer_quote(uuid[],date,time,text,text),
    public.book_salon_with_quote(text,text,uuid[],date,time,text,text,text,text,jsonb),
    public.protect_salon_booking_price(), public.salon_offer_report(date,date,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_salon_offer(jsonb,uuid[]), public.salon_offer_quote(uuid[],date,time,text,text),
    public.book_salon_with_quote(text,text,uuid[],date,time,text,text,text,text,jsonb),
    public.salon_offer_report(date,date,uuid) TO service_role;

COMMIT;
