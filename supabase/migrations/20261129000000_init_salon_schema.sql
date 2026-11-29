-- ============================================================================
-- New Fashion jone SALON BOOKING AUTOMATION SYSTEM
-- Supabase PostgreSQL Schema & Migrations
-- Timezone: Asia/Kolkata
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Set timezone default
SET timezone = 'Asia/Kolkata';

-- 1. CUSTOMERS TABLE
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    phone VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers(full_name);

-- 2. SERVICES TABLE
CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
    price NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed default services if not present
INSERT INTO public.services (name, description, duration_minutes, price, is_active)
SELECT 'Hair Cut', 'Professional modern styling, precision cut, and wash', 30, 250.00, true
WHERE NOT EXISTS (SELECT 1 FROM public.services WHERE name = 'Hair Cut');

INSERT INTO public.services (name, description, duration_minutes, price, is_active)
SELECT 'Beard', 'Luxury beard trim, shaping, hot towel, and oil treatment', 20, 150.00, true
WHERE NOT EXISTS (SELECT 1 FROM public.services WHERE name = 'Beard');

INSERT INTO public.services (name, description, duration_minutes, price, is_active)
SELECT 'Facial', 'Revitalizing deep cleanse, scrub, face massage, and mask', 45, 600.00, true
WHERE NOT EXISTS (SELECT 1 FROM public.services WHERE name = 'Facial');

-- 3. AVAILABILITY SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.availability_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    opening_time TIME NOT NULL DEFAULT '10:00:00',
    closing_time TIME NOT NULL DEFAULT '21:00:00',
    slot_interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK (slot_interval_minutes > 0),
    appointment_duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (appointment_duration_minutes > 0),
    default_capacity INTEGER NOT NULL DEFAULT 1 CHECK (default_capacity > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.availability_settings (opening_time, closing_time, slot_interval_minutes, appointment_duration_minutes, default_capacity)
SELECT '10:00:00', '21:00:00', 60, 30, 1
WHERE NOT EXISTS (SELECT 1 FROM public.availability_settings);

-- 4. BREAK TIMES TABLE
CREATE TABLE IF NOT EXISTS public.break_times (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_date DATE, -- NULL means recurring everyday, or specific date
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    reason TEXT NOT NULL DEFAULT 'Lunch Break',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Default lunch break: 02:00 PM to 03:00 PM
INSERT INTO public.break_times (start_time, end_time, reason, is_active)
SELECT '14:00:00', '15:00:00', 'Lunch Break', true
WHERE NOT EXISTS (SELECT 1 FROM public.break_times WHERE reason = 'Lunch Break');

-- 5. TIME SLOTS TABLE
CREATE TABLE IF NOT EXISTS public.time_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity >= 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_slot_date_start UNIQUE (slot_date, start_time)
);

CREATE INDEX IF NOT EXISTS idx_time_slots_date ON public.time_slots(slot_date);

-- 6. BLOCKED SLOTS TABLE
CREATE TABLE IF NOT EXISTS public.blocked_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_blocked_slot UNIQUE (slot_date, start_time)
);

CREATE INDEX IF NOT EXISTS idx_blocked_slots_date ON public.blocked_slots(slot_date);

-- 7. BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_reference VARCHAR(32) UNIQUE NOT NULL,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    appointment_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'completed', 'cancelled', 'no_show')),
    cancellation_token_hash VARCHAR(128) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_date ON public.bookings(appointment_date);
CREATE INDEX IF NOT EXISTS idx_bookings_reference ON public.bookings(booking_reference);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);

-- 8. SLOT BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.slot_bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    time_slot_id UUID NOT NULL REFERENCES public.time_slots(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_slot_booking UNIQUE (booking_id, time_slot_id)
);

CREATE INDEX IF NOT EXISTS idx_slot_bookings_slot ON public.slot_bookings(time_slot_id);

-- 9. ADMIN PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.admin_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE,
    email TEXT,
    full_name TEXT NOT NULL DEFAULT 'Salon Administrator',
    role VARCHAR(20) NOT NULL DEFAULT 'admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- ATOMIC CONCURRENCY FUNCTION: BOOK APPOINTMENT
-- Prevents race conditions and guarantees that bookings cannot exceed capacity.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.book_appointment_atomic(
    p_full_name TEXT,
    p_phone TEXT,
    p_service_id UUID,
    p_appointment_date DATE,
    p_start_time TIME,
    p_end_time TIME,
    p_booking_ref TEXT,
    p_token_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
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
    v_service_name TEXT;
    v_service_price NUMERIC;
BEGIN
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
    SELECT is_active, name, price INTO v_service_exists, v_service_name, v_service_price
    FROM public.services
    WHERE id = p_service_id;

    IF v_service_exists IS NULL OR v_service_exists = false THEN
        RAISE EXCEPTION 'INVALID_SERVICE: Selected service is unavailable or inactive.';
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
        AND (p_start_time < end_time AND p_end_time > start_time)
    ) INTO v_is_break;

    IF v_is_break THEN
        RAISE EXCEPTION 'SLOT_IN_BREAK: This time slot falls within salon break hours.';
    END IF;

    -- 6. Lock or create time_slot row with concurrency lock
    SELECT id, capacity INTO v_slot_id, v_slot_capacity
    FROM public.time_slots
    WHERE slot_date = p_appointment_date AND start_time = p_start_time
    FOR UPDATE;

    IF v_slot_id IS NULL THEN
        -- Get default capacity from settings
        SELECT COALESCE(default_capacity, 1) INTO v_slot_capacity
        FROM public.availability_settings
        LIMIT 1;

        IF v_slot_capacity IS NULL THEN
            v_slot_capacity := 1;
        END IF;

        INSERT INTO public.time_slots (slot_date, start_time, end_time, capacity, is_active)
        VALUES (p_appointment_date, p_start_time, p_end_time, v_slot_capacity, true)
        ON CONFLICT (slot_date, start_time) DO UPDATE
            SET is_active = true
        RETURNING id, capacity INTO v_slot_id, v_slot_capacity;
    END IF;

    -- 7. Count active bookings for this slot
    SELECT COUNT(*) INTO v_active_bookings_count
    FROM public.bookings b
    JOIN public.slot_bookings sb ON sb.booking_id = b.id
    WHERE sb.time_slot_id = v_slot_id
    AND b.status IN ('confirmed');

    IF v_active_bookings_count >= v_slot_capacity THEN
        RAISE EXCEPTION 'SLOT_FULL: This slot is fully booked. Please choose another slot.';
    END IF;

    -- 8. Customer record lookup or creation
    SELECT id INTO v_customer_id
    FROM public.customers
    WHERE phone = p_phone
    LIMIT 1;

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
        cancellation_token_hash
    ) VALUES (
        p_booking_ref,
        v_customer_id,
        p_service_id,
        p_appointment_date,
        p_start_time,
        p_end_time,
        'confirmed',
        p_token_hash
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
        'end_time', p_end_time,
        'status', 'confirmed'
    );
END;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slot_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.break_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;

-- Services are readable by everyone
CREATE POLICY "Public services read" ON public.services
    FOR SELECT USING (true);

-- Time slots are readable by everyone
CREATE POLICY "Public time slots read" ON public.time_slots
    FOR SELECT USING (true);

-- Blocked slots are readable by everyone (to compute availability)
CREATE POLICY "Public blocked slots read" ON public.blocked_slots
    FOR SELECT USING (true);

-- Break times are readable by everyone
CREATE POLICY "Public break times read" ON public.break_times
    FOR SELECT USING (true);

-- Availability settings are readable by everyone
CREATE POLICY "Public availability settings read" ON public.availability_settings
    FOR SELECT USING (true);

-- Bookings can be read by reference or admin
CREATE POLICY "Read booking by reference" ON public.bookings
    FOR SELECT USING (true);

-- Service role has full access to all tables
-- Admin policies for authenticated users:
CREATE POLICY "Admin full access services" ON public.services
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access time_slots" ON public.time_slots
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access blocked_slots" ON public.blocked_slots
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access break_times" ON public.break_times
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access settings" ON public.availability_settings
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access customers" ON public.customers
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access bookings" ON public.bookings
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin full access slot_bookings" ON public.slot_bookings
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
