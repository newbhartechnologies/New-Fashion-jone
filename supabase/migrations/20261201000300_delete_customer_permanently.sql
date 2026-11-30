BEGIN;

CREATE FUNCTION public.delete_customer_permanently(p_customer_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    PERFORM 1 FROM public.customers WHERE id = p_customer_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    DELETE FROM public.bookings WHERE customer_id = p_customer_id;
    DELETE FROM public.customers WHERE id = p_customer_id;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_customer_permanently(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_customer_permanently(uuid) TO service_role;

COMMIT;
