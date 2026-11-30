BEGIN;

CREATE TABLE public.daily_income_resets (
    income_day date PRIMARY KEY,
    cleared_at timestamptz NOT NULL
);

ALTER TABLE public.daily_income_resets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_income_resets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.daily_income_resets TO service_role;

CREATE FUNCTION public.clear_today_income()
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    INSERT INTO public.daily_income_resets AS resets (income_day, cleared_at)
    VALUES ((statement_timestamp() AT TIME ZONE 'Asia/Kolkata')::date, statement_timestamp())
    ON CONFLICT (income_day) DO UPDATE
    SET cleared_at = GREATEST(resets.cleared_at, EXCLUDED.cleared_at);
$$;

CREATE OR REPLACE FUNCTION public.get_booking_income(p_day date)
RETURNS numeric
LANGUAGE sql STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT COALESCE(SUM(paid_amount), 0)
    FROM public.bookings
    WHERE status = 'completed'
      AND paid_at >= (p_day::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND paid_at < ((p_day + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND paid_at > COALESCE(
          (SELECT cleared_at FROM public.daily_income_resets WHERE income_day = p_day),
          '-infinity'::timestamptz
      );
$$;

REVOKE ALL ON FUNCTION public.clear_today_income(), public.get_booking_income(date)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_today_income(), public.get_booking_income(date)
    TO service_role;

COMMIT;
