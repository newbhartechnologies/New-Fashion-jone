BEGIN;

ALTER TABLE public.bookings ADD COLUMN deleted_at timestamptz;

CREATE FUNCTION public.archive_booking(p_booking_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.bookings
    SET deleted_at = statement_timestamp(),
        updated_at = statement_timestamp(),
        status = CASE WHEN status = 'confirmed' THEN 'cancelled' ELSE status END
    WHERE id = p_booking_id AND deleted_at IS NULL;
    RETURN FOUND OR EXISTS (SELECT 1 FROM public.bookings WHERE id = p_booking_id AND deleted_at IS NOT NULL);
END;
$$;

CREATE FUNCTION public.prevent_archived_booking_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF OLD.deleted_at IS NOT NULL THEN
        RETURN NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_archived_booking_update
    BEFORE UPDATE ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.prevent_archived_booking_update();

REVOKE ALL ON FUNCTION public.archive_booking(uuid), public.prevent_archived_booking_update()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_booking(uuid) TO service_role;

COMMIT;
