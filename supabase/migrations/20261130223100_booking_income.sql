BEGIN;

ALTER TABLE public.bookings
    ADD COLUMN paid_at timestamptz,
    ADD COLUMN paid_amount numeric,
    ADD CONSTRAINT bookings_payment_pair_check CHECK (
        (paid_at IS NULL AND paid_amount IS NULL)
        OR (paid_at IS NOT NULL AND paid_amount IS NOT NULL AND paid_amount >= 0)
    );

CREATE INDEX bookings_completed_paid_at_idx ON public.bookings (paid_at)
    WHERE status = 'completed' AND paid_at IS NOT NULL;

CREATE FUNCTION public.complete_paid_booking(p_booking_id uuid)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    UPDATE public.bookings AS b
    SET status = 'completed',
        paid_at = COALESCE(b.paid_at, statement_timestamp()),
        paid_amount = COALESCE(b.paid_amount, (
            SELECT SUM((service ->> 'price')::numeric)
            FROM jsonb_array_elements(b.selected_services) AS services(service)
        ), s.price),
        updated_at = CASE WHEN b.status = 'completed' AND b.paid_at IS NOT NULL
                          THEN b.updated_at ELSE statement_timestamp() END
    FROM public.services AS s
    WHERE b.id = p_booking_id
      AND b.service_id = s.id
      AND b.status IN ('confirmed', 'completed')
    RETURNING b.id;
$$;

CREATE FUNCTION public.get_booking_income(p_day date)
RETURNS numeric
LANGUAGE sql STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT COALESCE(SUM(paid_amount), 0)
    FROM public.bookings
    WHERE status = 'completed'
      AND paid_at >= (p_day::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND paid_at < ((p_day + 1)::timestamp AT TIME ZONE 'Asia/Kolkata');
$$;

REVOKE ALL ON FUNCTION public.complete_paid_booking(uuid), public.get_booking_income(date)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paid_booking(uuid), public.get_booking_income(date)
    TO service_role;

COMMIT;
